import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model, Types } from 'mongoose';
import { CustomerDocument } from '../customer/infrastructure/persistence/customer.schema';
import { ProductKind } from '../catalog/domain/catalog.enums';
import { ProductRecord } from '../catalog/infrastructure/persistence/catalog.schema';
import { OrderBuyerType, OrderChannel, OrderCreationStatus, OrderItemStatus, OrderMetaRecordType, OrderStatus } from '../orders/domain/order.enums';
import { OrderItemRecord, OrderMetaRecord, OrderRecord } from '../orders/infrastructure/persistence/order.schema';
import { ProductReviewRecord, ProductReviewSellerType, ProductReviewStatus } from './infrastructure/persistence/product-review.schema';
import { CreateProductReviewDto, EditProductReviewDto } from './presentation/http/dto/product-review.dto';

type ReviewableLine = Pick<OrderItemRecord, 'quantityMilli' | 'returnedQuantityMilli' | 'deliveredQuantityMilli' | 'lineStatus'>;
type SellerSnapshot = { sellerType: ProductReviewSellerType; sellerId: string; sellerName: string; sellerCode?: string };

export function isReviewableOrderLine(orderStatus: string, line: ReviewableLine): boolean {
  const quantity = Number(line.quantityMilli ?? 0);
  const returned = Number(line.returnedQuantityMilli ?? 0);
  const delivered = Number(line.deliveredQuantityMilli ?? 0);
  if (!Number.isFinite(quantity) || quantity <= 0 || returned >= quantity) return false;
  if (line.lineStatus === OrderItemStatus.CANCELLED || line.lineStatus === OrderItemStatus.RETURNED) return false;
  if (orderStatus === OrderStatus.DELIVERED || orderStatus === OrderStatus.CLOSED) return true;
  return orderStatus === OrderStatus.PARTIALLY_DELIVERED && delivered > returned;
}

export function resolveReviewSellerSnapshot(
  snapshot: Record<string, unknown> | null | undefined,
  fallbackId?: string | Types.ObjectId | null,
  fallbackType?: ProductReviewSellerType,
): SellerSnapshot | null {
  const value = snapshot ?? {};
  const rawType = String(value.type ?? fallbackType ?? '').trim().toLowerCase();
  if (rawType !== 'producer' && rawType !== 'business') return null;
  const sellerId = String(value.id ?? fallbackId ?? '').trim();
  if (!Types.ObjectId.isValid(sellerId)) return null;
  const sellerName = String(value.name ?? '').trim().slice(0, 160) || 'فروشنده دهات';
  const sellerCode = String(value.code ?? '').trim().slice(0, 80);
  return { sellerType: rawType, sellerId, sellerName, ...(sellerCode ? { sellerCode } : {}) };
}

function cleanList(values?: string[]): string[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(value => String(value ?? '').trim()).filter(Boolean))].slice(0, 5);
}

function duplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error &&
    (error as { code?: number }).code === 11000;
}

@Injectable()
export class ProductReviewService {
  constructor(
    @InjectModel(ProductReviewRecord.name) private readonly reviews: Model<ProductReviewRecord>,
    @InjectModel(OrderRecord.name) private readonly orders: Model<OrderRecord>,
    @InjectModel(OrderItemRecord.name) private readonly orderItems: Model<OrderItemRecord>,
    @InjectModel(OrderMetaRecord.name) private readonly orderMeta: Model<OrderMetaRecord>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
  ) {}

  private objectId(value: string | Types.ObjectId, label = 'شناسه معتبر نیست.'): Types.ObjectId {
    const raw = String(value);
    if (!Types.ObjectId.isValid(raw)) throw new BadRequestException(label);
    return new Types.ObjectId(raw);
  }

  private async reviewProduct(productId: Types.ObjectId) {
    const product = await this.products.findById(productId).select('_id kind masterProductId slug name').lean().exec();
    if (product?.kind === ProductKind.VARIANT && product.masterProductId) {
      const master = await this.products.findById(product.masterProductId).select('_id slug name').lean().exec();
      return {
        productId: master?._id ?? product.masterProductId,
        productSlug: master?.slug ?? product.slug,
        productName: master?.name ?? product.name,
      };
    }
    return { productId: product?._id ?? productId, productSlug: product?.slug, productName: product?.name };
  }

  async listCustomerPurchases(customer: CustomerDocument) {
    const customerId = this.objectId(String(customer._id));
    const orders = await this.orders.find({
      buyerId: customerId,
      buyerType: OrderBuyerType.CUSTOMER,
      creationStatus: OrderCreationStatus.READY,
    }).sort({ placedAt: -1, _id: -1 }).limit(100)
      .select('_id orderCode placedAt sellerSnapshot sellerOrganizationId channel').lean().exec();
    if (!orders.length) return { items: [] };

    const orderCodes = orders.map(order => order.orderCode);
    const [states, lines] = await Promise.all([
      this.orderMeta.find({ orderCode: { $in: orderCodes }, recordType: OrderMetaRecordType.STATE })
        .select('orderCode orderStatus').lean().exec(),
      this.orderItems.find({ orderCode: { $in: orderCodes } }).sort({ createdAt: -1, lineNo: 1 }).lean().exec(),
    ]);
    const orderByCode = new Map<string, (typeof orders)[number]>(orders.map(order => [order.orderCode, order] as const));
    const statusByCode = new Map<string, string>(states.map(state => [state.orderCode, String(state.orderStatus ?? '')] as const));
    const candidateLines = lines.filter(line => {
      const order = orderByCode.get(line.orderCode);
      if (!order || !line.productId) return false;
      const seller = resolveReviewSellerSnapshot(
        order.sellerSnapshot,
        line.sellerOrganizationId ?? order.sellerOrganizationId,
        order.channel === OrderChannel.BUSINESS ? 'business' : undefined,
      );
      const sellerOrganizationId = line.sellerOrganizationId ?? order.sellerOrganizationId;
      return Boolean(seller && sellerOrganizationId);
    });
    if (!candidateLines.length) return { items: [] };

    const lineIds = candidateLines.map(line => line._id);
    const productIds = candidateLines.map(line => line.productId).filter((id): id is Types.ObjectId => Boolean(id));
    const [existingReviews, catalogProducts] = await Promise.all([
      this.reviews.find({ customerId, orderItemId: { $in: lineIds } })
        .select('_id orderItemId status rating title moderationNote createdAt').lean().exec(),
      this.products.find({ _id: { $in: productIds } }).select('_id kind masterProductId slug name').lean().exec(),
    ]);
    const productById = new Map<string, (typeof catalogProducts)[number]>(catalogProducts.map(product => [String(product._id), product] as const));
    const masterIds = catalogProducts
      .filter(product => product.kind === ProductKind.VARIANT && product.masterProductId)
      .map(product => product.masterProductId as Types.ObjectId);
    const masterProducts = masterIds.length
      ? await this.products.find({ _id: { $in: masterIds } }).select('_id slug name').lean().exec()
      : [];
    for (const master of masterProducts) productById.set(String(master._id), master as typeof catalogProducts[number]);
    const reviewsByLine = new Map<string, (typeof existingReviews)[number]>(existingReviews.map(review => [String(review.orderItemId), review] as const));
    const displayLines = candidateLines.filter(line =>
      reviewsByLine.has(String(line._id)) ||
      isReviewableOrderLine(statusByCode.get(line.orderCode) ?? '', line),
    );
    if (!displayLines.length) return { items: [] };
    return {
      items: displayLines.map(line => {
        const order = orderByCode.get(line.orderCode)!;
        const seller = resolveReviewSellerSnapshot(
          order.sellerSnapshot,
          line.sellerOrganizationId ?? order.sellerOrganizationId,
          order.channel === OrderChannel.BUSINESS ? 'business' : undefined,
        )!;
        const purchasedProduct = productById.get(String(line.productId));
        const catalogProduct = purchasedProduct?.kind === ProductKind.VARIANT && purchasedProduct.masterProductId
          ? productById.get(String(purchasedProduct.masterProductId)) ?? purchasedProduct
          : purchasedProduct;
        const review = reviewsByLine.get(String(line._id));
        return {
          orderCode: line.orderCode,
          lineNo: line.lineNo,
          orderPlacedAt: order.placedAt,
          productId: catalogProduct?._id ? String(catalogProduct._id) : String(line.productId),
          productSlug: catalogProduct?.slug ?? String((line.productSnapshot as Record<string, unknown> | null)?.slug ?? ''),
          productName: line.productName,
          productSku: line.productSku ?? null,
          imageUrl: line.imageUrl ?? null,
          qualityLabel: line.qualityLabel,
          quantityMilli: line.quantityMilli,
          unitName: line.unitName,
          sellerType: seller.sellerType,
          sellerId: seller.sellerId,
          sellerName: seller.sellerName,
          review: review ? {
            id: String(review._id),
            status: review.status,
            rating: review.rating,
            title: review.title,
            moderationNote: review.moderationNote ?? null,
            createdAt: review.createdAt,
          } : null,
        };
      }),
    };
  }

  async createCustomerReview(customer: CustomerDocument, input: CreateProductReviewDto) {
    const customerId = this.objectId(String(customer._id));
    const order = await this.orders.findOne({
      orderCode: input.orderCode,
      buyerId: customerId,
      buyerType: OrderBuyerType.CUSTOMER,
      creationStatus: OrderCreationStatus.READY,
    }).lean().exec();
    if (!order) throw new NotFoundException('سفارش معتبر و متعلق به حساب شما پیدا نشد.');

    const [state, line] = await Promise.all([
      this.orderMeta.findOne({ orderCode: input.orderCode, recordType: OrderMetaRecordType.STATE })
        .select('orderStatus').lean().exec(),
      this.orderItems.findOne({ orderCode: input.orderCode, lineNo: input.lineNo }).lean().exec(),
    ]);
    if (!line || !line.productId) throw new NotFoundException('قلم خریداری‌شده در سفارش پیدا نشد.');
    if (!state || !isReviewableOrderLine(String(state.orderStatus ?? ''), line)) {
      throw new ConflictException('ثبت نظر پس از تحویل محصول و تا زمانی که به‌طور کامل مرجوع نشده باشد امکان‌پذیر است.');
    }

    const sellerOrganizationId = line.sellerOrganizationId ?? order.sellerOrganizationId;
    const seller = resolveReviewSellerSnapshot(
      order.sellerSnapshot,
      sellerOrganizationId,
      order.channel === OrderChannel.BUSINESS ? 'business' : undefined,
    );
    if (!seller || !sellerOrganizationId) {
      throw new ConflictException('اطلاعات فروشنده در سابقه این سفارش برای ثبت نظر کافی نیست.');
    }
    const purchasedProductId = this.objectId(String(line.productId), 'شناسه محصول سفارش معتبر نیست.');
    const catalogProduct = await this.reviewProduct(purchasedProductId);
    const anonymous = input.anonymous === true;
    const reviewerName = [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim();
    try {
      const created = await this.reviews.create({
        customerId,
        orderId: order._id,
        orderCode: order.orderCode,
        orderItemId: line._id,
        lineNo: line.lineNo,
        productId: catalogProduct.productId,
        purchasedProductId,
        productName: line.productName || catalogProduct.productName || 'محصول خریداری‌شده',
        productSlug: catalogProduct.productSlug ?? String((line.productSnapshot as Record<string, unknown> | null)?.slug ?? ''),
        productSku: line.productSku ?? null,
        productImageUrl: line.imageUrl ?? null,
        sellerType: seller.sellerType,
        sellerId: this.objectId(seller.sellerId, 'شناسه فروشنده معتبر نیست.'),
        sellerOrganizationId: this.objectId(String(sellerOrganizationId), 'شناسه سازمان فروشنده معتبر نیست.'),
        sellerTenantId: line.sellerTenantId ?? order.sellerTenantId ?? null,
        sellerName: seller.sellerName,
        sellerCode: seller.sellerCode ?? null,
        rating: input.rating,
        title: input.title.trim(),
        body: input.body.trim(),
        pros: cleanList(input.pros),
        cons: cleanList(input.cons),
        recommended: input.recommended ?? true,
        anonymous,
        reviewerNameSnapshot: anonymous ? null : (reviewerName || null),
        status: 'pending_review',
        moderationNote: null,
        moderationHistory: [],
        editHistory: [],
      });
      return { id: String(created._id), status: created.status, rating: created.rating, title: created.title, createdAt: created.createdAt };
    } catch (error) {
      if (duplicateKey(error)) throw new ConflictException('برای این قلم سفارش قبلاً نظر ثبت کرده‌اید.');
      throw error;
    }
  }

  private async listPublic(match: QueryFilter<ProductReviewRecord>, pageInput = 1, limitInput = 10) {
    const page = Math.max(1, Math.floor(Number(pageInput) || 1));
    const limit = Math.min(50, Math.max(1, Math.floor(Number(limitInput) || 10)));
    const [summaryRows, distributionRows, total, reviews] = await Promise.all([
      this.reviews.aggregate([
        { $match: match },
        { $group: { _id: null, count: { $sum: 1 }, averageRating: { $avg: '$rating' }, recommendedCount: { $sum: { $cond: ['$recommended', 1, 0] } } } },
      ]).exec(),
      this.reviews.aggregate([
        { $match: match },
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ]).exec(),
      this.reviews.countDocuments(match).exec(),
      this.reviews.find(match).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
    ]);
    const summary = summaryRows[0] ?? { count: 0, averageRating: 0, recommendedCount: 0 };
    const distribution: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    for (const row of distributionRows) distribution[String(row._id)] = Number(row.count ?? 0);
    return {
      summary: {
        count: Number(summary.count ?? 0),
        averageRating: Number(Number(summary.averageRating ?? 0).toFixed(1)),
        recommendedCount: Number(summary.recommendedCount ?? 0),
        distribution,
      },
      items: reviews.map(review => ({
        id: String(review._id),
        rating: review.rating,
        title: review.title,
        body: review.body,
        pros: review.pros ?? [],
        cons: review.cons ?? [],
        recommended: review.recommended ?? null,
        anonymous: review.anonymous,
        reviewerName: review.anonymous ? 'خریدار ناشناس' : (review.reviewerNameSnapshot || 'مشتری دهات'),
        productName: review.productName,
        productSlug: review.productSlug ?? null,
        sellerType: review.sellerType,
        sellerId: String(review.sellerId),
        sellerName: review.sellerName,
        sellerCode: review.sellerCode ?? null,
        createdAt: review.createdAt,
      })),
      total,
      page,
      limit,
    };
  }

  async listPublicProductReviews(productId: string, page = 1, limit = 10) {
    const id = this.objectId(productId, 'شناسه محصول معتبر نیست.');
    const catalogProduct = await this.reviewProduct(id);
    return this.listPublic({ productId: catalogProduct.productId, status: 'approved' }, page, limit);
  }

  async listPublicSellerReviews(sellerType: string, sellerId: string, page = 1, limit = 10) {
    if (sellerType !== 'producer' && sellerType !== 'business') throw new BadRequestException('نوع فروشنده معتبر نیست.');
    const id = this.objectId(sellerId, 'شناسه فروشنده معتبر نیست.');
    return this.listPublic({ sellerType, sellerId: id, status: 'approved' }, page, limit);
  }

  async listForAdmin(input: { status?: string; search?: string; page?: number; limit?: number }) {
    const filter: QueryFilter<ProductReviewRecord> = {};
    if (input.status && input.status !== 'all') {
      if (!['pending_review', 'approved', 'rejected', 'hidden'].includes(input.status)) {
        throw new BadRequestException('وضعیت فیلتر نظرات معتبر نیست.');
      }
      filter.status = input.status as ProductReviewStatus;
    }
    const search = input.search?.trim();
    if (search) {
      const escaped = search.split('').map(character => '.^$*+?()[]{}|\\'.includes(character) ? '\\' + character : character).join('');
      const expression = new RegExp(escaped, 'i');
      filter.$or = [
        { productName: expression },
        { sellerName: expression },
        { title: expression },
        { body: expression },
        { orderCode: expression },
      ];
    }
    const page = Math.max(1, Math.floor(Number(input.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(input.limit) || 30)));
    const [items, total] = await Promise.all([
      this.reviews.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.reviews.countDocuments(filter).exec(),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async editByAdmin(reviewId: string, input: EditProductReviewDto, actorId: string) {
    const id = this.objectId(reviewId, 'شناسه نظر معتبر نیست.');
    const current = await this.reviews.findById(id).lean().exec();
    if (!current) throw new NotFoundException('نظر موردنظر پیدا نشد.');
    const fields: Partial<Pick<ProductReviewRecord, 'rating' | 'title' | 'body' | 'pros' | 'cons' | 'recommended' | 'anonymous'>> = {};
    if (input.rating !== undefined) fields.rating = input.rating;
    if (input.title !== undefined) fields.title = input.title.trim();
    if (input.body !== undefined) fields.body = input.body.trim();
    if (input.pros !== undefined) fields.pros = cleanList(input.pros);
    if (input.cons !== undefined) fields.cons = cleanList(input.cons);
    if (input.recommended !== undefined) fields.recommended = input.recommended;
    if (input.anonymous !== undefined) fields.anonymous = input.anonymous;
    if (!Object.keys(fields).length) return current;
    const editedAt = new Date();
    const before = {
      rating: current.rating, title: current.title, body: current.body,
      pros: current.pros ?? [], cons: current.cons ?? [],
      recommended: current.recommended ?? null, anonymous: current.anonymous,
    };
    const after = { ...before, ...fields };
    const update = {
      $set: { ...fields, adminEditedBy: actorId, adminEditedAt: editedAt, adminEditNote: input.note.trim() },
      $push: {
        editHistory: {
          $each: [{ editedBy: actorId, editedAt, note: input.note.trim(), before, after }],
          $slice: -20,
        },
      },
    };
    const updated = await this.reviews.findOneAndUpdate({ _id: id }, update, { returnDocument: 'after', runValidators: true }).lean().exec();
    if (!updated) throw new NotFoundException('نظر موردنظر پیدا نشد.');
    return updated;
  }

  async moderateByAdmin(reviewId: string, status: ProductReviewStatus, note: string | undefined, actorId: string) {
    const id = this.objectId(reviewId, 'شناسه نظر معتبر نیست.');
    if ((status === 'rejected' || status === 'hidden') && !note?.trim()) {
      throw new BadRequestException('برای رد یا مخفی کردن نظر، درج توضیح الزامی است.');
    }
    const now = new Date();
    const updated = await this.reviews.findOneAndUpdate(
      { _id: id },
      {
        $set: { status, moderationNote: note?.trim() || null, moderatedBy: actorId, moderatedAt: now },
        $push: {
          moderationHistory: {
            $each: [{ status, note: note?.trim() || '', moderatedBy: actorId, moderatedAt: now }],
            $slice: -20,
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    ).lean().exec();
    if (!updated) throw new NotFoundException('نظر موردنظر پیدا نشد.');
    return updated;
  }
}

