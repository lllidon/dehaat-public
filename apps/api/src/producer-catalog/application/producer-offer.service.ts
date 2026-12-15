import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CoreIdentityClient } from '../../core-identity/core-identity.client';
import { ProducerProductOfferRecord } from '../infrastructure/producer-offer.schema';
import { SaveProducerOfferDto } from '../presentation/producer-offer.dto';

type CatalogItem = Record<string, any>;

@Injectable()
export class ProducerOfferService {
  constructor(
    private readonly identity: CoreIdentityClient,
    @InjectModel(ProducerProductOfferRecord.name)
    private readonly offers: Model<ProducerProductOfferRecord>,
  ) {}

  private async assertProducer(subjectId: string, organizationId: string) {
    if (!Types.ObjectId.isValid(organizationId)) throw new BadRequestException('شناسه سازمان تولیدکننده معتبر نیست.');
    // Producer workspace entitlement is granted globally. Organization membership,
    // organization type/status and approved product categories are validated separately
    // by Core's producer-authorization endpoint below.
    await this.identity.assertCapability(subjectId, 'service.producer.access');
    const authorization = await this.identity.getProducerAuthorization(subjectId, organizationId);
    if (!authorization.isProducer || !authorization.approved || !authorization.productCategoryCodes.length) {
      throw new ForbiddenException('مجوز تولیدکنندگی یا دسته‌بندی مجاز برای این سازمان فعال نیست.');
    }
    return authorization;
  }

  private async allCatalogItems(collection: 'categories' | 'products', query: Record<string, string> = {}) {
    const items: CatalogItem[] = [];
    let page = 1;
    let pages = 1;
    while (page <= pages && page <= 50) {
      const result = await this.identity.getCatalogCollection(collection, {
        ...query,
        page: String(page),
        limit: '100',
      });
      items.push(...result.items);
      pages = Math.max(1, Number(result.pages) || 1);
      page += 1;
    }
    return items;
  }

  private async getScopedCategories(productCategoryCodes: string[]) {
    const allowedCodes = new Set(productCategoryCodes.map(code => String(code).toUpperCase()));
    const allCategories = await this.allCatalogItems('categories');
    const approvedCategories = allCategories.filter(item => allowedCodes.has(String(item.code ?? '').toUpperCase()));
    const approvedCategoryIds = new Set(approvedCategories.map(item => String(item._id)));
    // An approved parent category also grants its descendant categories.
    const categories = allCategories.filter(item =>
      approvedCategoryIds.has(String(item._id)) ||
      (Array.isArray(item.ancestorIds) && item.ancestorIds.some((id: unknown) => approvedCategoryIds.has(String(id)))),
    );
    return { allowedCodes, categories };
  }

  async getCatalog(subjectId: string, organizationId: string) {
    const authorization = await this.assertProducer(subjectId, organizationId);
    const { allowedCodes, categories } = await this.getScopedCategories(authorization.productCategoryCodes);
    const categoryIds = categories.map(item => String(item._id));
    const products = categoryIds.length
      ? await this.allCatalogItems('products', { publishedOnly: 'true', categoryIds: categoryIds.join(',') })
      : [];
    return {
      organizationId,
      productCategoryCodes: authorization.productCategoryCodes,
      categories: categories.map(item => ({
        id: String(item._id),
        code: String(item.code),
        name: String(item.name),
        level: Number(item.level) || 1,
        parentId: item.parentId ? String(item.parentId) : null,
        ancestorIds: Array.isArray(item.ancestorIds) ? item.ancestorIds.map((id: unknown) => String(id)) : [],
        approved: allowedCodes.has(String(item.code ?? '').toUpperCase()),
      })),
      products: products.map(item => {
        const categoryId = String(item.categoryId?._id ?? item.categoryId ?? '');
        const category = categories.find(candidate => String(candidate._id) === categoryId);
        return {
          id: String(item._id),
          sku: String(item.sku ?? ''),
          name: String(item.name ?? item.title ?? ''),
          title: String(item.title ?? item.name ?? ''),
          imageUrl: item.imageUrl ?? item.thumbnailUrl ?? null,
          baseUnitCode: String(item.baseUnitCode ?? ''),
          categoryId,
          categoryCode: String(item.categoryId?.code ?? category?.code ?? ''),
          categoryName: String(item.categoryId?.name ?? category?.name ?? ''),
        };
      }),
    };
  }

  async list(subjectId: string, organizationId: string) {
    const authorization = await this.assertProducer(subjectId, organizationId);
    const { categories } = await this.getScopedCategories(authorization.productCategoryCodes);
    const allowedCategoryCodes = categories.map(item => String(item.code).toUpperCase());
    const records = await this.offers.find({
      subjectId,
      organizationId,
      categoryCode: { $in: allowedCategoryCodes },
      isActive: true,
    }).sort({ updatedAt: -1, productName: 1 }).lean().exec();
    return records.map(item => ({
      ...item,
      availableQuantity: Math.max(0, Number(item.physicalQuantity) - Number(item.reservedQuantity)),
    }));
  }

  async save(subjectId: string, input: SaveProducerOfferDto) {
    const catalog = await this.getCatalog(subjectId, input.organizationId);
    const product = catalog.products.find(item => item.id === input.coreProductId);
    if (!product) {
      throw new ForbiddenException('این محصول در دسته‌بندی‌های تأییدشده تولیدکننده قرار ندارد یا در کاتالوگ مرکزی منتشر نشده است.');
    }
    if (!product.baseUnitCode) throw new BadRequestException('واحد پایه محصول در کاتالوگ مرکزی تعریف نشده است.');

    const filter = {
      subjectId,
      organizationId: input.organizationId,
      coreProductId: input.coreProductId,
    };
    const existing = await this.offers.findOne(filter).lean().exec();
    if (existing && input.physicalQuantity < Number(existing.reservedQuantity ?? 0)) {
      throw new BadRequestException('موجودی فیزیکی نمی‌تواند از موجودی رزروشده کمتر باشد.');
    }

    const record = await this.offers.findOneAndUpdate(
      filter,
      {
        $set: {
          productSku: product.sku,
          productName: product.name,
          categoryCode: product.categoryCode,
          categoryName: product.categoryName,
          unitCode: product.baseUnitCode,
          priceAmount: input.priceAmount,
          currencyCode: 'IRR',
          physicalQuantity: input.physicalQuantity,
          isActive: true,
        },
        $setOnInsert: { reservedQuantity: 0 },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean().exec();

    if (!record) throw new BadRequestException('ذخیره عرضه محصول ناموفق بود.');
    return {
      ...record,
      availableQuantity: Math.max(0, Number(record.physicalQuantity) - Number(record.reservedQuantity)),
    };
  }
  async listPublicOffers(coreProductId: string) {
    if (!Types.ObjectId.isValid(coreProductId)) {
      throw new BadRequestException('شناسه محصول مرجع برای جستجوی عرضه معتبر نیست.');
    }
    const records = await this.offers.find({
      coreProductId,
      isActive: true,
    }).sort({ priceAmount: 1, updatedAt: -1 }).limit(2000).lean().exec();
    const eligible = records.filter(item =>
      Number(item.priceAmount) > 0 &&
      Number(item.physicalQuantity) - Number(item.reservedQuantity) > 0 &&
      /^[a-f\\d]{24}$/i.test(String(item.organizationId ?? '')),
    );
    const organizationIds = [...new Set(eligible.map(item => String(item.organizationId)))];
    const organizationSummaries = new Map<string, NonNullable<Awaited<ReturnType<CoreIdentityClient['getOrganizationSummary']>>>>();
    for (let index = 0; index < organizationIds.length; index += 10) {
      const batch = organizationIds.slice(index, index + 10);
      const summaries = await Promise.all(batch.map(async id => ({
        id,
        summary: await this.identity.getOrganizationSummary(id),
      })));
      for (const result of summaries) {
        if (result.summary?.type === 'producer') organizationSummaries.set(result.id, result.summary);
      }
    }

    const items = eligible.flatMap(item => {
      const organizationId = String(item.organizationId);
      const seller = organizationSummaries.get(organizationId);
      if (!seller) return [];
      const physicalQuantity = Math.max(0, Number(item.physicalQuantity ?? 0));
      const reservedQuantity = Math.max(0, Number(item.reservedQuantity ?? 0));
      const availableQuantity = Math.max(0, physicalQuantity - reservedQuantity);
      return [{
        id: 'producer:' + organizationId + ':' + String(item._id),
        offerId: String(item._id),
        sellerType: 'producer' as const,
        sellerId: organizationId,
        sellerName: seller.name,
        sellerCode: seller.code,
        organizationType: seller.type,
        productId: coreProductId,
        productName: String(item.productName ?? ''),
        productSku: String(item.productSku ?? ''),
        priceAmount: Number(item.priceAmount),
        currencyCode: String(item.currencyCode ?? 'IRR'),
        unitCode: String(item.unitCode ?? ''),
        physicalQuantity,
        reservedQuantity,
        availableQuantity,
        ...(seller.location ? { location: seller.location } : {}),
      }];
    });
    items.sort((left, right) =>
      left.priceAmount - right.priceAmount ||
      right.availableQuantity - left.availableQuantity ||
      left.sellerName.localeCompare(right.sellerName, 'fa'),
    );
    return { items, total: items.length };
  }

}
