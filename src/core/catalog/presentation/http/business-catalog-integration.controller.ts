import { BadRequestException, Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { isObjectIdOrHexString, Model } from 'mongoose';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { BrandRecord, CategoryRecord, ProductRecord } from '../../infrastructure/persistence/catalog.schema';

type BusinessCatalogCollection = 'products' | 'categories' | 'brands';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@ApiTags('Integration / Business Catalog')
@Controller('internal/business-catalog')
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
  ) {
    const model = this.resolveModel(collection);
    const page = Math.max(1, Number(pageValue) || 1);
    const limit = Math.min(100, Math.max(1, Number(limitValue) || 25));
    const filter: Record<string, unknown> = { isActive: true };
    if (collection !== 'brands') filter.archivedAt = null;

    if (search?.trim()) {
      const pattern = new RegExp(escapeRegex(search.trim()), 'iu');
      filter.$or = collection === 'products'
        ? [{ name: pattern }, { title: pattern }, { sku: pattern }, { barcode: pattern }]
        : collection === 'categories'
          ? [{ name: pattern }, { code: pattern }, { slug: pattern }]
          : [{ name: pattern }, { code: pattern }, { slug: pattern }];
    }

    let query = model.find(filter);
    if (collection === 'products') {
      query = query.populate('categoryId', 'name slug code').populate('brandId', 'name slug code');
    }
    const [items, total] = await Promise.all([
      query.sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      model.countDocuments(filter).exec(),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  @Get(':collection/:id')
  async getOne(@Param('collection') collection: string, @Param('id') id: string) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('شناسه رکورد کاتالوگ معتبر نیست.');
    const model = this.resolveModel(collection);
    const filter: Record<string, unknown> = { _id: id, isActive: true };
    if (collection !== 'brands') filter.archivedAt = null;
    let query = model.findOne(filter);
    if (collection === 'products') {
      query = query.populate('categoryId', 'name slug code').populate('brandId', 'name slug code');
    }
    const item = await query.lean().exec();
    if (!item) throw new NotFoundException('رکورد کاتالوگ دهات پیدا نشد یا غیرفعال است.');
    return item;
  }

  private resolveModel(collection: string): Model<any> {
    if (collection === 'products') return this.products as Model<any>;
    if (collection === 'categories') return this.categories as Model<any>;
    if (collection === 'brands') return this.brands as Model<any>;
    throw new BadRequestException('نوع کاتالوگ معتبر نیست.');
  }
}
