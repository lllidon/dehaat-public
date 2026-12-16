import { BadRequestException, Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { isObjectIdOrHexString, Model } from 'mongoose';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { PRODUCT_QUALITY_OPTIONS, ProductKind } from '../../domain/catalog.enums';
import { BrandRecord, CategoryRecord, ProductRecord } from '../../infrastructure/persistence/catalog.schema';

type BusinessCatalogCollection = 'products' | 'categories' | 'brands';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@ApiTags('Integration / Catalog')
@Controller(['internal/catalog', 'internal/business-catalog'])
@UseGuards(CoreIntegrationGuard)
export class BusinessCatalogIntegrationController {
  constructor(
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel(BrandRecord.name) private readonly brands: Model<BrandRecord>,
  ) {}

  @Get(':collection')
  async list(
    @Param('collection') collection: string,
    @Query('page') pageValue = '1',
    @Query('limit') limitValue = '25',
    @Query('search') search?: string,
    @Query('publishedOnly') publishedOnlyValue = 'false',
    @Query('categoryId') categoryId?: string,
    @Query('categoryIds') categoryIdsValue?: string,
    @Query('brandId') brandId?: string,
    @Query('unitCode') unitCode?: string,
    @Query('sort') sortValue = 'name',
  ) {
    const model = this.resolveModel(collection);
    const page = Math.max(1, Number(pageValue) || 1);
    const limit = Math.min(100, Math.max(1, Number(limitValue) || 25));
    const filter: Record<string, any> = { isActive: true };
    if (collection !== 'brands') filter.archivedAt = null;

    if (collection === 'products' && publishedOnlyValue === 'true') {
      filter.isPublished = true;
      filter.kind = ProductKind.MASTER;
    }
    if (collection === 'products' && categoryId) {
      if (!isObjectIdOrHexString(categoryId)) throw new BadRequestException('شناسه دسته‌بندی معتبر نیست.');
      const selectedCategory = await this.categories.findOne({ _id: categoryId, isActive: true, archivedAt: null }).lean().exec();
      if (!selectedCategory) throw new NotFoundException('دسته‌بندی پیدا نشد.');
      if (Number(selectedCategory.level) === 1) {
        const children = await this.categories.find({ parentId: selectedCategory._id, isActive: true, archivedAt: null }).select('_id').lean().exec();
        filter.categoryId = { $in: children.map(child => child._id) };
      } else {
        filter.categoryId = selectedCategory._id;
      }
    }
    if (collection === 'products' && categoryIdsValue?.trim()) {
      const ids = [...new Set(categoryIdsValue.split(',').map((value) => value.trim()).filter(Boolean))];
      if (ids.some((id) => !isObjectIdOrHexString(id))) throw new BadRequestException('شناسه یکی از دسته‌بندی‌ها معتبر نیست.');
      if (ids.length) {
        const selectedCategories = await this.categories.find({ _id: { $in: ids }, isActive: true, archivedAt: null }).select('_id level').lean().exec();
        const roots = selectedCategories.filter(category => Number(category.level) === 1).map(category => category._id);
        const children = roots.length
          ? await this.categories.find({ parentId: { $in: roots }, isActive: true, archivedAt: null }).select('_id').lean().exec()
          : [];
        const childIds = selectedCategories.filter(category => Number(category.level) === 2).map(category => category._id);
        filter.categoryId = { $in: [...childIds, ...children.map(child => child._id)] };
      }
    }
    if (collection === 'products' && brandId) {
      if (!isObjectIdOrHexString(brandId)) throw new BadRequestException('شناسه برند معتبر نیست.');
      filter.brandId = brandId;
    }

    const clauses: Record<string, unknown>[] = [];
    if (search?.trim()) {
      const pattern = new RegExp(escapeRegex(search.trim()), 'iu');
      clauses.push({ $or: collection === 'products'
        ? [{ name: pattern }, { title: pattern }, { sku: pattern }, { barcode: pattern }]
        : [{ name: pattern }, { code: pattern }, { slug: pattern }] });
    }
    if (collection === 'products' && unitCode?.trim()) {
      clauses.push({ $or: [{ baseUnitCode: unitCode.trim() }, { alternativeUnitCodes: unitCode.trim() }] });
    }
    if (clauses.length) filter.$and = clauses;

    let query = model.find(filter);
    if (collection === 'categories') query = query.select('-qualityLevels');
    if (collection === 'products') {
      query = query.populate({ path: 'categoryId', select: 'name slug code parentId level ancestorIds', populate: { path: 'parentId', select: 'name slug code' } }).populate('brandId', 'name slug code');
    }
    const sort: Record<string, 1 | -1> = sortValue === 'newest' ? { updatedAt: -1, _id: 1 } : { sortOrder: 1, name: 1, _id: 1 };
    const [items, total] = await Promise.all([
      query.sort(sort).skip((page - 1) * limit).limit(limit).lean().exec(),
      model.countDocuments(filter).exec(),
    ]);
    const serializedItems = collection === 'products'
      ? items.map((item: any) => ({ ...item, qualityOptions: PRODUCT_QUALITY_OPTIONS }))
      : items;
    return { items: serializedItems, total, page, limit, pages: Math.ceil(total / limit) };
  }

  @Get(':collection/slug/:slug')
  async getPublishedBySlug(@Param('collection') collection: string, @Param('slug') slug: string) {
    if (collection !== 'products') throw new BadRequestException('فقط جزئیات محصول از این مسیر قابل دریافت است.');
    const product = await this.products.findOne({
      $or: [{ slug: slug.toLowerCase() }, { sku: slug.toUpperCase() }],
      isActive: true,
      isPublished: true,
      kind: ProductKind.MASTER,
      archivedAt: null,
    }).populate({ path: 'categoryId', select: 'name slug code parentId level ancestorIds', populate: { path: 'parentId', select: 'name slug code' } }).populate('brandId', 'name slug code').lean().exec();
    if (!product) throw new NotFoundException('محصول منتشرشده‌ای با این شناسه پیدا نشد.');
    const variants = await this.products.find({
      masterProductId: product._id,
      isActive: true,
      archivedAt: null,
    }).sort({ sortOrder: 1, name: 1 }).lean().exec();
    return {
      ...product,
      qualityOptions: PRODUCT_QUALITY_OPTIONS,
      variants: variants.map((variant: any) => ({ ...variant, qualityOptions: PRODUCT_QUALITY_OPTIONS })),
    };
  }

  @Get(':collection/:id')
  async getOne(@Param('collection') collection: string, @Param('id') id: string) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('شناسه رکورد کاتالوگ معتبر نیست.');
    const model = this.resolveModel(collection);
    const filter: Record<string, unknown> = { _id: id, isActive: true };
    if (collection !== 'brands') filter.archivedAt = null;
    let query = model.findOne(filter);
    if (collection === 'products') {
      query = query.populate({ path: 'categoryId', select: 'name slug code parentId level ancestorIds', populate: { path: 'parentId', select: 'name slug code' } }).populate('brandId', 'name slug code');
    }
    const item = await query.lean().exec();
    if (!item) throw new NotFoundException('رکورد کاتالوگ دهات پیدا نشد یا غیرفعال است.');
    return collection === 'products' ? { ...item, qualityOptions: PRODUCT_QUALITY_OPTIONS } : item;
  }

  private resolveModel(collection: string): Model<any> {
    if (collection === 'products') return this.products as Model<any>;
    if (collection === 'categories') return this.categories as Model<any>;
    if (collection === 'brands') return this.brands as Model<any>;
    throw new BadRequestException('نوع کاتالوگ معتبر نیست.');
  }
}
