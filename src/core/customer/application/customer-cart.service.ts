import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model, Types } from 'mongoose';
import { ProductRecord } from '../../catalog/infrastructure/persistence/catalog.schema';
import { PRODUCT_QUALITY_OPTIONS } from '../../catalog/domain/catalog.enums';
import { CustomerCartDto, CustomerCartItemDto, MergeCustomerCartDto } from '../presentation/http/dto/customer-cart.dto';
import { CustomerCartRecord } from '../infrastructure/persistence/customer-cart.schema';

type CartDocument = HydratedDocument<CustomerCartRecord>;
type NormalizedItem = {
  productId: Types.ObjectId;
  unitCode: string;
  quantity: number;
  qualityCode: string;
  sellerType?: 'producer' | 'business';
  sellerId?: Types.ObjectId;
  offerId?: string;
  sellerName?: string;
  sellerCode?: string;
};
const UNCLASSIFIED_QUALITY = { code: '0', label: 'طبقه‌بندی‌نشده' };

@Injectable()
export class CustomerCartService {
  constructor(
    @InjectModel(CustomerCartRecord.name) private readonly carts: Model<CustomerCartRecord>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
  ) {}

  private async mutate(customerId: string, operation: (cart: CartDocument) => Promise<boolean> | boolean): Promise<CartDocument> {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      let cart = await this.carts.findOne({ customerId: new Types.ObjectId(customerId) }).exec();
      const isNew = !cart;
      if (!cart) {
        cart = new this.carts({
          customerId: new Types.ObjectId(customerId), items: [],
          deliveryMethod: 'unselected', paymentMethod: 'wallet',
          note: '', processedMergeIds: [],
        });
      }
      try {
        const changed = await operation(cart);
        if (!changed && !isNew) return cart;
        await cart.save();
        return cart;
      } catch (error) {
        const candidate = error as { name?: string; code?: number };
        if (candidate.name === 'VersionError' || candidate.code === 11000) continue;
        throw error;
      }
    }
    throw new ConflictException('سبد خرید هم‌زمان در دستگاه دیگری تغییر کرده است؛ دوباره تلاش کنید.');
  }

  private async normalizeItems(
    items: CustomerCartItemDto[],
    options: { skipUnavailable?: boolean } = {},
  ): Promise<{ items: NormalizedItem[]; skippedUnavailableCount: number }> {
    if (!Array.isArray(items) || items.length > 100) throw new BadRequestException('سبد خرید حداکثر می‌تواند ۱۰۰ قلم کالا داشته باشد.');
    if (!items.length) return { items: [], skippedUnavailableCount: 0 };
    for (const item of items) {
      if (!Types.ObjectId.isValid(item.productId)) throw new BadRequestException('شناسه یکی از محصولات معتبر نیست.');
      if (!/^[a-z0-9\u0600-\u06FF][a-z0-9\u0600-\u06FF-]{0,29}$/i.test(item.unitCode)) throw new BadRequestException('واحد یکی از محصولات معتبر نیست.');
      if (!Number.isFinite(item.quantity) || item.quantity < 0.001 || item.quantity > 9999 || Math.abs(item.quantity * 1000 - Math.round(item.quantity * 1000)) > 0.000001) throw new BadRequestException('تعداد هر کالا باید بین ۰٫۰۰۱ تا ۹۹۹۹ و حداکثر با سه رقم اعشار باشد.');
      if (item.qualityCode !== undefined && !/^[A-Z0-9]$/i.test(item.qualityCode)) throw new BadRequestException('کد کیفیت یکی از محصولات معتبر نیست.');
      const hasSellerReference = Boolean(item.sellerType || item.sellerId || item.offerId);
      if (hasSellerReference && (
        !['producer', 'business'].includes(String(item.sellerType ?? '')) ||
        !Types.ObjectId.isValid(String(item.sellerId ?? '')) ||
        !String(item.offerId ?? '').trim()
      )) {
        throw new BadRequestException('انتخاب فروشنده باید شامل نوع فروشنده، شناسه سازمان و شناسه عرضه معتبر باشد.');
      }
      if (!hasSellerReference && (item.sellerName || item.sellerCode)) {
        throw new BadRequestException('اطلاعات نمایشی فروشنده بدون شناسه عرضه معتبر پذیرفته نیست.');
      }
    }
    const ids = [...new Set(items.map(item => item.productId))];
    const products = await this.products.find({
      _id: { $in: ids.map(id => new Types.ObjectId(id)) },
      isActive: true, isPublished: true, archivedAt: null,
    }).lean().exec();
    const byId = new Map(products.map(product => [String(product._id), product]));
    const skippedUnavailableCount = items.filter(item => !byId.has(item.productId)).length;
    if (skippedUnavailableCount > 0 && !options.skipUnavailable) {
      throw new BadRequestException('یکی از محصولات سبد دیگر فعال یا قابل عرضه نیست؛ سبد را به‌روزرسانی کنید.');
    }

    const combined = new Map<string, NormalizedItem>();
    for (const item of items) {
      const product = byId.get(item.productId);
      if (!product) {
        // A guest cart may outlive its catalog entries. Drop only the unavailable
        // line during sign-in; explicit cart edits remain strict and report the issue.
        if (options.skipUnavailable) continue;
        throw new NotFoundException('محصول سبد خرید پیدا نشد.');
      }
      const validUnits = [product.baseUnitCode, ...(product.alternativeUnitCodes ?? [])];
      const isProducerDefinedUnit = item.sellerType === 'producer' &&
        Boolean(item.sellerId && String(item.offerId ?? '').trim());
      if (!validUnits.includes(item.unitCode) && !isProducerDefinedUnit) {
        throw new BadRequestException('واحد انتخاب‌شده برای یکی از محصولات معتبر نیست.');
      }
      const qualityCode = String(item.qualityCode ?? PRODUCT_QUALITY_OPTIONS[0].code).trim().toUpperCase();
      if (!/^[A-Z0-9]$/i.test(qualityCode)) throw new BadRequestException('کد کیفیت یکی از محصولات معتبر نیست.');
      // Inactive qualities remain valid snapshots for existing cart lines. New
      // product selections expose active qualities only; the cart must not silently
      // rewrite an older quality code to a different SKU suffix.
      const sellerType = item.sellerType;
      const sellerId = item.sellerId ? new Types.ObjectId(item.sellerId) : undefined;
      const offerId = item.offerId?.trim() || undefined;
      const sellerName = item.sellerName?.trim() || undefined;
      const sellerCode = item.sellerCode?.trim() || undefined;
      const key = [
        item.productId, item.unitCode, qualityCode, sellerType ?? '',
        sellerId ? String(sellerId) : '', offerId ?? '',
      ].join('::');
      const previous = combined.get(key);
      combined.set(key, {
        productId: new Types.ObjectId(item.productId),
        unitCode: item.unitCode,
        quantity: Math.min(9999, Math.round(((previous?.quantity ?? 0) + item.quantity) * 1000) / 1000),
        qualityCode,
        ...(sellerType ? { sellerType } : {}),
        ...(sellerId ? { sellerId } : {}),
        ...(offerId ? { offerId } : {}),
        ...(sellerName ? { sellerName } : {}),
        ...(sellerCode ? { sellerCode } : {}),
      });
    }
    return { items: [...combined.values()], skippedUnavailableCount };
  }
  private async serialize(cart: CartDocument) {
    const productIds = cart.items.map(item => item.productId);
    const products = productIds.length
      ? await this.products.find({ _id: { $in: productIds } }).populate('categoryId', 'name').lean().exec()
      : [];
    const productById = new Map(products.map(product => [String(product._id), product]));
    return {
      id: String(cart._id), customerId: String(cart.customerId),
      items: cart.items.map(line => {
        const product = productById.get(String(line.productId));
        const available = Boolean(product && product.isActive && product.isPublished && product.archivedAt == null);
        const unitCodes = product ? [...new Set([product.baseUnitCode, ...(product.alternativeUnitCodes ?? []), line.unitCode])] : [line.unitCode];
        const category = product?.categoryId && typeof product.categoryId === 'object' ? product.categoryId as any : undefined;
        const storedCode = String(line.qualityCode ?? PRODUCT_QUALITY_OPTIONS[0].code).toUpperCase();
        const standardQuality = PRODUCT_QUALITY_OPTIONS.find((option) => option.code === storedCode);
        const qualityCode = standardQuality?.code ?? storedCode;
        const legacyQuality = !standardQuality;
        const qualityOptions = [
          ...PRODUCT_QUALITY_OPTIONS,
          ...(legacyQuality ? [{ code: qualityCode, label: qualityCode === '0' ? 'طبقه‌بندی‌نشده (قدیمی)' : 'کیفیت قدیمی ' + qualityCode, isActive: false }] : []),
        ];
        const qualityLabel = standardQuality?.label ?? (qualityCode === '0' ? UNCLASSIFIED_QUALITY.label : 'کیفیت قدیمی ' + qualityCode);
        const sellerType = line.sellerType ?? undefined;
        const sellerId = line.sellerId ? String(line.sellerId) : undefined;
        const offerId = line.offerId ?? undefined;
        return {
          id: [
            String(line.productId), line.unitCode, qualityCode, sellerType ?? '',
            sellerId ?? '', offerId ?? '',
          ].join('::'),
          productId: String(line.productId),
          ...(sellerType ? { sellerType } : {}),
          ...(sellerId ? { sellerId } : {}),
          ...(offerId ? { offerId } : {}),
          ...(line.sellerName ? { sellerName: line.sellerName } : {}),
          ...(line.sellerCode ? { sellerCode: line.sellerCode } : {}),
          slug: product?.slug ?? '',
          name: product?.name ?? 'محصول ناموجود',
          title: product?.title || product?.name || 'محصول ناموجود',
          sku: product ? product.sku + qualityCode : '',
          productSku: product?.sku ?? '',
          qualityCode,
          qualityLabel,
          qualityOptions,
          imageUrl: product?.thumbnailUrl || product?.imageUrl || product?.gallery?.[0] || '',
          imageAlt: product?.imageAlt || product?.name || '',
          categoryName: category?.name ?? '',
          unitCode: line.unitCode,
          unitName: line.unitCode,
          unitOptions: unitCodes.map(code => ({ code, name: code })),
          quantity: line.quantity,
          isAvailable: available,
        };
      }),
      deliveryMethod: String(cart.deliveryMethod) === 'seller_delivery' ? 'unselected' : cart.deliveryMethod, paymentMethod: cart.paymentMethod,
      note: cart.note, updatedAt: cart.updatedAt,
    };
  }

  async get(customerId: string) {
    const cart = await this.mutate(customerId, () => false);
    return this.serialize(cart);
  }

  async replace(customerId: string, input: CustomerCartDto) {
    const normalized = await this.normalizeItems(input.items);
    const cart = await this.mutate(customerId, document => {
      document.items = normalized.items as any;
      if (input.deliveryMethod) document.deliveryMethod = input.deliveryMethod;
      if (input.paymentMethod) document.paymentMethod = input.paymentMethod;
      if (input.note !== undefined) document.note = input.note.slice(0, 1000);
      return true;
    });
    return this.serialize(cart);
  }

  async merge(customerId: string, input: MergeCustomerCartDto) {
    let skippedUnavailableCount = 0;
    const cart = await this.mutate(customerId, async document => {
      if ((document.processedMergeIds ?? []).includes(input.mergeId)) return false;
      const hadExistingItems = document.items.length > 0;
      const merged = new Map<string, CustomerCartItemDto>();
      for (const line of document.items) {
        const qualityCode = line.qualityCode ?? '0';
        const sellerType = line.sellerType ?? undefined;
        const sellerId = line.sellerId ? String(line.sellerId) : undefined;
        const offerId = line.offerId ?? undefined;
        const key = [String(line.productId), line.unitCode, qualityCode, sellerType ?? '', sellerId ?? '', offerId ?? ''].join('::');
        merged.set(key, {
          productId: String(line.productId), unitCode: line.unitCode, quantity: line.quantity, qualityCode,
          ...(sellerType ? { sellerType } : {}),
          ...(sellerId ? { sellerId } : {}),
          ...(offerId ? { offerId } : {}),
          ...(line.sellerName ? { sellerName: line.sellerName } : {}),
          ...(line.sellerCode ? { sellerCode: line.sellerCode } : {}),
        });
      }
      for (const line of input.items) {
        const qualityCode = line.qualityCode ?? '0';
        const sellerType = line.sellerType ?? undefined;
        const sellerId = line.sellerId ?? undefined;
        const offerId = line.offerId ?? undefined;
        const key = [line.productId, line.unitCode, qualityCode, sellerType ?? '', sellerId ?? '', offerId ?? ''].join('::');
        const previous = merged.get(key);
        merged.set(key, {
          productId: line.productId, unitCode: line.unitCode,
          quantity: Math.min(9999, Math.round(((previous?.quantity ?? 0) + line.quantity) * 1000) / 1000), qualityCode,
          ...(sellerType ? { sellerType } : {}),
          ...(sellerId ? { sellerId } : {}),
          ...(offerId ? { offerId } : {}),
          ...(line.sellerName ? { sellerName: line.sellerName } : {}),
          ...(line.sellerCode ? { sellerCode: line.sellerCode } : {}),
        });
      }
      const normalized = await this.normalizeItems([...merged.values()], { skipUnavailable: true });
      skippedUnavailableCount = normalized.skippedUnavailableCount;
      document.items = normalized.items as any;
      if (!hadExistingItems) {
        if (input.deliveryMethod) document.deliveryMethod = input.deliveryMethod;
        if (input.paymentMethod) document.paymentMethod = input.paymentMethod;
        if (input.note && !document.note) document.note = input.note.slice(0, 1000);
      }
      document.processedMergeIds = [...(document.processedMergeIds ?? []).filter(id => id !== input.mergeId), input.mergeId].slice(-25);
      return true;
    });
    return {
      ...await this.serialize(cart),
      skippedUnavailableCount,
    };
  }

  async clear(customerId: string) {
    const cart = await this.mutate(customerId, document => {
      document.items = [];
      return true;
    });
    return this.serialize(cart);
  }
}
