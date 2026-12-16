
import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get,
  NotFoundException, OnModuleInit, Param, Patch, Post, Query, Req, UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags,
} from '@nestjs/swagger';
import { Model, Types } from 'mongoose';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { ProductAttributeType, ProductKind, UnitDimension } from '../../domain/catalog.enums';
import {
  CategoryRecord, ProductRecord, BrandRecord, CategoryAttributeDefinitionRecord, UnitRecord,
} from '../../infrastructure/persistence/catalog.schema';
import {
  CreateCategoryDto, UpdateCategoryDto, CreateBrandDto, UpdateBrandDto,
  CreateProductDto, UpdateProductDto, CreateProductVariantDto,
  CreateAttributeDefinitionDto, UpdateAttributeDefinitionDto,
  CreateUnitDto, UpdateUnitDto,
} from './dto/catalog-admin.dto';

type ProductAttributeInput = {
  key: string; label: string; value: string; valueType?: ProductAttributeType; unitCode?: string;
};
type FilterValue = string | number | boolean | string[] | { min?: number; max?: number };

@ApiTags('Panel / Catalog')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
@Controller('panel/catalog')
export class CatalogAdminController implements OnModuleInit {
  constructor(
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
    @InjectModel(BrandRecord.name) private readonly brands: Model<BrandRecord>,
    @InjectModel(CategoryAttributeDefinitionRecord.name) private readonly definitions: Model<CategoryAttributeDefinitionRecord>,
    @InjectModel(UnitRecord.name) private readonly units: Model<UnitRecord>,
  ) {}

  async onModuleInit() {
    await this.migrateLegacyCategoryHierarchy();
  }

  private async migrateLegacyCategoryHierarchy() {
    // Normalize the complete parent chain, not only records whose stored level is > 2.
    // This also repairs legacy rows whose level says "2" while their parent is itself a child.
    const allCategories = await this.categories.find({})
      .select('_id parentId level ancestorIds slug qualityLevels')
      .lean().exec();
    const byId = new Map(allCategories.map((item: any) => [String(item._id), item]));

    for (const item of allCategories as any[]) {
      if (!item.parentId) {
        if (Number(item.level) !== 1 || (item.ancestorIds ?? []).length) {
          await this.categories.updateOne({ _id: item._id }, {
            $set: { level: 1, parentId: null, ancestorIds: [] },
          }).exec();
        }
        continue;
      }

      let root: any = null;
      const visited = new Set<string>([String(item._id)]);
      let parent = byId.get(String(item.parentId));
      while (parent) {
        const parentId = String(parent._id);
        if (visited.has(parentId)) break;
        visited.add(parentId);
        if (!parent.parentId) {
          root = parent;
          break;
        }
        parent = byId.get(String(parent.parentId));
      }
      // Use the stored ancestor path only as a fallback for incomplete parent links.
      if (!root && item.ancestorIds?.[0]) {
        const legacyRoot = byId.get(String(item.ancestorIds[0]));
        if (legacyRoot && !legacyRoot.parentId) root = legacyRoot;
      }
      // Leave irrecoverable orphan/cyclic records untouched for explicit data repair.
      if (!root) continue;

      const rootId = root._id;
      const duplicate = await this.categories.exists({
        _id: { $ne: item._id }, parentId: rootId, slug: item.slug, archivedAt: null,
      });
      const slug = duplicate ? String(item.slug) + '-' + String(item._id).slice(-4) : item.slug;
      const ancestors = item.ancestorIds ?? [];
      const needsUpdate = Number(item.level) !== 2 ||
        String(item.parentId) !== String(rootId) ||
        ancestors.length !== 1 || String(ancestors[0]) !== String(rootId) ||
        (item.qualityLevels ?? []).length > 0 || slug !== item.slug;
      if (needsUpdate) {
        await this.categories.updateOne({ _id: item._id }, {
          $set: { parentId: rootId, level: 2, ancestorIds: [rootId], qualityLevels: [], slug },
        }).exec();
      }
    }

    const children = await this.categories.find({ level: 2, parentId: { $ne: null }, archivedAt: null })
      .select('_id parentId ancestorIds').lean().exec();
    for (const child of children) {
      const rootId = child.parentId ?? child.ancestorIds?.[0];
      if (!rootId) continue;
      const root = await this.categories.findById(rootId).select('_id level parentId').lean().exec();
      if (!root || Number(root.level) !== 1 || root.parentId) continue;

      // Legacy child-owned definitions are moved to the root. Duplicate keys are
      // deactivated rather than deleted, preserving their historical product values.
      const definitions = await this.definitions.find({ categoryId: child._id }).lean().exec();
      for (const definition of definitions) {
        const duplicate = await this.definitions.exists({ categoryId: rootId, key: definition.key });
        if (duplicate) {
          await this.definitions.updateOne({ _id: definition._id, categoryId: child._id }, { $set: { isActive: false } }).exec();
        } else {
          try {
            await this.definitions.updateOne({ _id: definition._id, categoryId: child._id }, { $set: { categoryId: rootId } }).exec();
          } catch (error: any) {
            if (error?.code !== 11000) throw error;
            await this.definitions.updateOne({ _id: definition._id, categoryId: child._id }, { $set: { isActive: false } }).exec();
          }
        }
      }
    }
  }

  @Get('categories')
  @RequireAccess('catalog.category.read')
  @ApiOperation({ summary: 'List active categories as a flat tree-ready collection.' })
  @ApiOkResponse({ description: 'Categories include parentId, level and ancestorIds for tree rendering.' })
  categoriesList() {
    return this.categories.find({ archivedAt: null, isActive: true })
      .sort({ level: 1, sortOrder: 1, name: 1 }).lean().exec();
  }

  @Post('categories')
  @RequireAccess('catalog.category.create')
  @ApiOperation({ summary: 'Create a category; level and ancestor chain are derived from parent.' })
  @ApiCreatedResponse({ description: 'Created category.' })
  async createCategory(@Body() body: CreateCategoryDto, @Req() request: PanelRequest) {
    let parent: any = null;
    let level = 1;
    let ancestorIds: Types.ObjectId[] = [];
    if (body.parentId) {
      parent = await this.categories.findOne({ _id: body.parentId, archivedAt: null, isActive: true }).exec();
      if (!parent || Number(parent.level) !== 1) {
        throw new BadRequestException('والد دسته‌بندی فقط می‌تواند از دسته‌بندی‌های ریشه انتخاب شود.');
      }
      level = 2;
      ancestorIds = [...parent.ancestorIds, parent._id];
    }
    const qualityLevels = this.normalizeQualityLevels(body.qualityLevels ?? []);
    if (parent && qualityLevels.length) throw new BadRequestException('کیفیت فقط در دسته‌بندی ریشه تعریف می‌شود.');
    const actorId = new Types.ObjectId(request.user.userId);
    return this.categories.create({
      ...body,
      qualityLevels: parent ? [] : qualityLevels,
      code: body.code.toUpperCase(),
      slug: body.slug.toLowerCase(),
      parentId: parent?._id ?? null,
      level,
      ancestorIds,
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  @Patch('categories/:id')
  @RequireAccess('catalog.category.update')
  @ApiOperation({ summary: 'Update category metadata and safely move categories within the two-level hierarchy.' })
  async updateCategory(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: UpdateCategoryDto,
    @Req() request: PanelRequest,
  ) {
    const current = await this.findCategory(id);
    let nextLevel = Number(current.level);
    const changes: Record<string, unknown> = { ...body, updatedBy: new Types.ObjectId(request.user.userId) };

    // Parent changes are explicit (parentId may be null) so ordinary edits never
    // accidentally alter the hierarchy. Every move recomputes the canonical path.
    if (Object.prototype.hasOwnProperty.call(body, 'parentId')) {
      const requestedParentId = body.parentId ? String(body.parentId) : null;
      if (![1, 2].includes(nextLevel)) {
        throw new ConflictException('ساختار دسته‌بندی فقط دو سطح را پشتیبانی می‌کند؛ ابتدا ساختار فعلی را اصلاح کنید.');
      }

      if (requestedParentId) {
        if (requestedParentId === String(current._id)) {
          throw new BadRequestException('یک دسته‌بندی نمی‌تواند والد خودش باشد.');
        }
        const parent = await this.findCategory(requestedParentId);
        if (Number(parent.level) !== 1) {
          throw new BadRequestException('والد دسته‌بندی فقط می‌تواند از دسته‌بندی‌های ریشه انتخاب شود.');
        }

        const parentChanged = nextLevel !== 2 || String(current.parentId ?? '') !== String(parent._id);
        if (parentChanged) {
          const [hasChildren, hasProducts, hasDefinitions] = await Promise.all([
            this.categories.exists({ parentId: current._id }),
            this.products.exists({ categoryId: current._id }),
            this.definitions.exists({ categoryId: current._id }),
          ]);
          if (hasChildren || hasProducts || hasDefinitions || (nextLevel === 1 && (current.qualityLevels ?? []).length > 0)) {
            throw new ConflictException('تغییر والد ممکن نیست؛ این دسته‌بندی دارای محصول، زیر‌دسته، مشخصات یا سطوح کیفیت وابسته است.');
          }
        }

        changes.parentId = parent._id;
        changes.level = 2;
        changes.ancestorIds = [parent._id];
        nextLevel = 2;
      } else if (nextLevel === 2) {
        const [hasChildren, hasProducts] = await Promise.all([
          this.categories.exists({ parentId: current._id }),
          this.products.exists({ categoryId: current._id }),
        ]);
        if (hasChildren || hasProducts) {
          throw new ConflictException('تبدیل به دسته اصلی ممکن نیست؛ ابتدا زیر‌دسته‌ها و محصولات وابسته را منتقل کنید.');
        }
        changes.parentId = null;
        changes.level = 1;
        changes.ancestorIds = [];
        nextLevel = 1;
      }
    }

    if (body.qualityLevels !== undefined && nextLevel !== 1) {
      throw new BadRequestException('تنظیم کیفیت فقط در دسته‌بندی ریشه امکان‌پذیر است.');
    }
    if (body.qualityLevels !== undefined) {
      const nextQualityLevels = this.normalizeQualityLevels(body.qualityLevels);
      const nextCodes = new Set(nextQualityLevels.map(item => item.code));
      const removedCodes = (current.qualityLevels ?? []).map(item => item.code).filter(code => !nextCodes.has(code));
      if (removedCodes.length) throw new BadRequestException('کدهای کیفیت ثبت‌شده قابل حذف نیستند؛ برای توقف استفاده، آن‌ها را غیرفعال کنید.');
      changes.qualityLevels = nextQualityLevels;
    }
    if (body.slug) changes.slug = body.slug.toLowerCase();
    const document = await this.categories.findOneAndUpdate(
      { _id: id, archivedAt: null },
      { $set: changes },
      { new: true, runValidators: true },
    ).exec();
    if (!document) throw new NotFoundException('Category not found.');
    return document;
  }

  @Delete('categories/:id')
  @RequireAccess('catalog.category.archive')
  @ApiOperation({ summary: 'Archive a category only when it has no active child categories or active products.' })
  async archiveCategory(@Param('id', ParseObjectIdPipe) id: string) {
    if (await this.categories.exists({ parentId: id, archivedAt: null })) {
      throw new ConflictException('Category has child categories.');
    }
    if (await this.products.exists({ categoryId: id, isActive: true, archivedAt: null })) {
      throw new ConflictException('Category contains active products.');
    }
    const document = await this.categories.findByIdAndUpdate(
      id, { $set: { isActive: false, archivedAt: new Date() } }, { new: true },
    ).exec();
    if (!document) throw new NotFoundException('Category not found.');
    return { success: true, id };
  }

  @Get('brands')
  @RequireAccess('catalog.brand.read')
  @ApiOperation({ summary: 'List active brands.' })
  brandsList() {
    return this.brands.find({ isActive: true }).sort({ name: 1 }).lean().exec();
  }

  @Post('brands')
  @RequireAccess('catalog.brand.create')
  @ApiOperation({ summary: 'Create a brand.' })
  async createBrand(@Body() body: CreateBrandDto, @Req() request: PanelRequest) {
    const actorId = new Types.ObjectId(request.user.userId);
    return this.brands.create({ ...body, code: body.code.toUpperCase(), slug: body.slug.toLowerCase(), createdBy: actorId, updatedBy: actorId });
  }

  @Patch('brands/:id')
  @RequireAccess('catalog.brand.update')
  @ApiOperation({ summary: 'Update brand metadata.' })
  async updateBrand(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: UpdateBrandDto,
    @Req() request: PanelRequest,
  ) {
    const changes: Record<string, unknown> = { ...body, updatedBy: new Types.ObjectId(request.user.userId) };
    if (body.slug) changes.slug = body.slug.toLowerCase();
    if (body.code) changes.code = body.code.toUpperCase();
    const document = await this.brands.findByIdAndUpdate(id, { $set: changes }, { new: true, runValidators: true }).exec();
    if (!document) throw new NotFoundException('Brand not found.');
    return document;
  }

  @Get('products')
  @RequireAccess('catalog.product.read')
  @ApiOperation({ summary: 'Search and filter product masters and variants with pagination.' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'isPublished', required: false, type: Boolean })
  @ApiQuery({ name: 'filters', required: false, description: 'JSON object of category attribute filters.' })
  async productsList(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('isPublished') published?: string,
    @Query('kind') kind?: string,
    @Query('brandId') brandId?: string,
    @Query('masterProductId') masterProductId?: string,
    @Query('filters') filtersJson?: string,
  ) {
    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 20));
    const query: Record<string, any> = { archivedAt: null, isActive: true };

    if (categoryId) {
      if (!Types.ObjectId.isValid(categoryId)) throw new BadRequestException('Invalid categoryId.');
      const selectedCategory = await this.findCategory(categoryId);
      if (Number(selectedCategory.level) === 1) {
        const children = await this.categories.find({ parentId: selectedCategory._id, isActive: true, archivedAt: null }).select('_id').lean().exec();
        query.categoryId = { $in: children.map(child => child._id) };
      } else {
        query.categoryId = selectedCategory._id;
      }
    }
    if (brandId) {
      if (!Types.ObjectId.isValid(brandId)) throw new BadRequestException('Invalid brandId.');
      query.brandId = new Types.ObjectId(brandId);
    }
    if (masterProductId) {
      if (!Types.ObjectId.isValid(masterProductId)) throw new BadRequestException('Invalid masterProductId.');
      query.masterProductId = new Types.ObjectId(masterProductId);
    }
    if (published !== undefined) query.isPublished = published === 'true';
    if (kind) {
      if (!Object.values(ProductKind).includes(kind as ProductKind)) throw new BadRequestException('Invalid product kind.');
      query.kind = kind;
    }
    if (search?.trim()) {
      const exactCode = search.trim().toUpperCase();
      query.$or = [
        { $text: { $search: search.trim() } },
        { sku: exactCode },
        { barcode: exactCode },
      ];
    }

    if (filtersJson) {
      if (!categoryId) throw new BadRequestException('Category must be selected before applying category filters.');
      let filters: Record<string, FilterValue>;
      try { filters = JSON.parse(filtersJson); } catch { throw new BadRequestException('Filters must be valid JSON.'); }
      if (!filters || typeof filters !== 'object' || Array.isArray(filters)) throw new BadRequestException('Filters must be a JSON object.');
      const selectedCategory = await this.findCategory(categoryId);
      const rootCategoryId = Number(selectedCategory.level) === 1 ? selectedCategory._id : selectedCategory.ancestorIds?.[0];
      if (!rootCategoryId) throw new BadRequestException('دسته‌بندی ریشه برای فیلترها مشخص نیست.');
      const definitions = await this.definitions.find({ categoryId: rootCategoryId, isActive: true, isFilterable: true }).lean().exec();
      const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
      const clauses: Record<string, unknown>[] = [];
      for (const [key, value] of Object.entries(filters)) {
        const definition = byKey.get(key);
        if (!definition) throw new BadRequestException('Unknown or non-filterable category attribute: ' + key);
        if (value === '' || value === null || value === undefined) continue;
        if (definition.type === 'range') {
          if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Range filter requires min/max values.');
          const range = value as { min?: number; max?: number };
          if ((range.min !== undefined && !Number.isFinite(Number(range.min))) || (range.max !== undefined && !Number.isFinite(Number(range.max)))) {
            throw new BadRequestException('Invalid numeric range for ' + key);
          }
          if (range.min !== undefined && range.max !== undefined && Number(range.min) > Number(range.max)) {
            throw new BadRequestException('Minimum filter value cannot exceed maximum for ' + key);
          }
          const comparisons: Record<string, unknown>[] = [];
          if (range.min !== undefined) comparisons.push({ $gte: [null, Number(range.min)] });
          if (range.max !== undefined) comparisons.push({ $lte: [null, Number(range.max)] });
          if (comparisons.length) clauses.push({
            $expr: { $anyElementTrue: [{ $map: {
              input: { $filter: { input: { $ifNull: ['$attributes', []] }, as: 'attribute', cond: { $eq: ['$$attribute.key', key] } } },
              as: 'attribute', in: { $and: comparisons.map((comparison) => {
                const operator = Object.keys(comparison)[0];
                const pair = (comparison as any)[operator] as unknown[];
                return { [operator]: [{ $convert: { input: '$$attribute.value', to: 'double', onError: null, onNull: null } }, pair[1]] };
              }) },
            } }] },
          });
        } else if (definition.type === 'multiselect' && Array.isArray(value)) {
          if (value.some((item) => typeof item !== 'string' || (definition.options.length && !definition.options.includes(item)))) {
            throw new BadRequestException('Invalid filter option for ' + key);
          }
          clauses.push({ attributes: { $elemMatch: { key, value: JSON.stringify(value) } } });
        } else {
          if (typeof value === 'object' || Array.isArray(value)) throw new BadRequestException('Invalid filter value for ' + key);
          const normalized = String(value);
          if (definition.type === 'select' && !definition.options.includes(normalized)) throw new BadRequestException('Invalid filter option for ' + key);
          if (definition.type === 'boolean' && !['true', 'false'].includes(normalized)) throw new BadRequestException('Invalid boolean filter for ' + key);
          if (definition.type === 'number' && !Number.isFinite(Number(normalized))) throw new BadRequestException('Invalid numeric filter for ' + key);
          clauses.push({ attributes: { $elemMatch: { key, value: normalized } } });
        }
      }
      if (clauses.length) query.$and = clauses;
    }

    const [items, total] = await Promise.all([
      this.products.find(query).sort({ updatedAt: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize).lean().exec(),
      this.products.countDocuments(query),
    ]);
    return { items, total, page: currentPage, limit: pageSize, pages: Math.ceil(total / pageSize) };
  }

  @Get('products/sku-preview')
  @RequireAccess('catalog.product.read')
  @ApiOperation({ summary: 'Preview the next server-generated SKU for a selected category.' })
  @ApiQuery({ name: 'categoryId', required: true })
  async productSkuPreview(@Query('categoryId') categoryId?: string) {
    const category = await this.findCategory(categoryId ?? '');
    return { sku: await this.previewMasterProductSku(category) };
  }

  @Post('products')
  @RequireAccess('catalog.product.create')
  @ApiOperation({ summary: 'Create a master product. Prices and inventory belong to producer/business offers.' })
  @ApiCreatedResponse({ description: 'Created product master.' })
  async createProduct(@Body() body: CreateProductDto, @Req() request: PanelRequest) {
    const category = await this.findCategory(body.categoryId);
    if (Number(category.level) !== 2) throw new BadRequestException('محصول باید به دسته‌بندی سطح دوم متصل شود؛ انتخاب دسته‌بندی ریشه مجاز نیست.');
    if (body.brandId && !await this.brands.exists({ _id: body.brandId, isActive: true })) throw new NotFoundException('Brand not found.');
    const unitCodes = await this.validateUnitSelection(body.baseUnitCode, body.alternativeUnitCodes ?? []);
    const attributes = await this.validateProductAttributes(body.categoryId, body.attributes ?? [], true, false, true);
    const actorId = new Types.ObjectId(request.user.userId);
    const sku = await this.generateMasterProductSku(category);
    return this.products.create({
      ...body,
      sku,
      kind: ProductKind.MASTER,
      masterProductId: null,
      categoryId: category._id,
      brandId: body.brandId ? new Types.ObjectId(body.brandId) : null,
      baseUnitCode: unitCodes.baseUnitCode,
      alternativeUnitCodes: unitCodes.alternativeUnitCodes,
      attributes,
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  @Get('products/:id/variants')
  @RequireAccess('catalog.product.read')
  @ApiOperation({ summary: 'List variants of a master product.' })
  async variants(@Param('id', ParseObjectIdPipe) id: string) {
    const master = await this.products.findOne({ _id: id, kind: ProductKind.MASTER, archivedAt: null }).select('_id').lean().exec();
    if (!master) throw new NotFoundException('Master product not found.');
    return this.products.find({ masterProductId: id, kind: ProductKind.VARIANT, archivedAt: null, isActive: true })
      .sort({ updatedAt: -1 }).lean().exec();
  }

  @Post('products/:id/variants')
  @RequireAccess('catalog.product.create')
  @ApiOperation({ summary: 'Create a product variant such as quality, pack size or sale unit.' })
  @ApiCreatedResponse({ description: 'Created product variant.' })
  async createVariant(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: CreateProductVariantDto,
    @Req() request: PanelRequest,
  ) {
    const master = await this.products.findOne({ _id: id, kind: ProductKind.MASTER, archivedAt: null, isActive: true }).exec();
    if (!master) throw new NotFoundException('Active master product not found.');
    const unitCodes = await this.validateUnitSelection(body.baseUnitCode, body.alternativeUnitCodes ?? []);
    const variantAttributes = await this.validateProductAttributes(master.categoryId.toString(), body.attributes ?? [], true, true);
    const masterCategory = await this.findCategory(String(master.categoryId));
    const rootCategoryId = Number(masterCategory.level) === 1 ? masterCategory._id : masterCategory.ancestorIds?.[0];
    if (!rootCategoryId) throw new BadRequestException('دسته‌بندی ریشه برای مشخصات گونه محصول مشخص نیست.');
    const definitions = await this.definitions.find({ categoryId: rootCategoryId, isActive: true }).lean().exec();
    const variantKeys = new Set(definitions.filter((definition) => definition.isVariantAxis).map((definition) => definition.key));
    const inheritedAttributes = (master.attributes ?? []).filter((attribute) => !variantKeys.has(attribute.key));
    const attributes = [...inheritedAttributes, ...variantAttributes];
    const actorId = new Types.ObjectId(request.user.userId);
    return this.products.create({
      ...body,
      title: body.title ?? master.title,
      shortDescription: body.shortDescription ?? master.shortDescription,
      description: body.description ?? master.description,
      imageUrl: body.imageUrl ?? master.imageUrl,
      thumbnailUrl: body.thumbnailUrl ?? master.thumbnailUrl,
      imageAlt: body.imageAlt ?? master.imageAlt,
      gallery: body.gallery ?? master.gallery,
      physical: body.physical ?? master.physical,
      originCountryCode: body.originCountryCode ?? master.originCountryCode,
      tagIds: body.tagIds ?? master.tagIds,
      kind: ProductKind.VARIANT,
      masterProductId: master._id,
      categoryId: master.categoryId,
      brandId: master.brandId ?? null,
      baseUnitCode: unitCodes.baseUnitCode,
      alternativeUnitCodes: unitCodes.alternativeUnitCodes,
      attributes,
      isPublished: false,
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  @Get('products/:id')
  @RequireAccess('catalog.product.read')
  @ApiOperation({ summary: 'Get one product or variant by identifier.' })
  async getProduct(@Param('id', ParseObjectIdPipe) id: string) {
    const document = await this.products.findOne({ _id: id, archivedAt: null }).lean().exec();
    if (!document) throw new NotFoundException('Product not found.');
    return document;
  }

  @Patch('products/:id')
  @RequireAccess('catalog.product.update')
  @ApiOperation({ summary: 'Update product master or variant metadata; never alters producer prices or inventory.' })
  async updateProduct(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: UpdateProductDto,
    @Req() request: PanelRequest,
  ) {
    const old = await this.products.findOne({ _id: id, archivedAt: null }).exec();
    if (!old) throw new NotFoundException('Product not found.');
    if (old.kind === ProductKind.VARIANT && body.categoryId && body.categoryId !== old.categoryId.toString()) throw new BadRequestException('A variant must remain in its master product category.');
    const categoryId = body.categoryId ?? old.categoryId.toString();
    const selectedCategory = await this.findCategory(categoryId);
    if (old.kind === ProductKind.MASTER && Number(selectedCategory.level) !== 2) {
      throw new BadRequestException('محصول باید به دسته‌بندی سطح دوم متصل باشد.');
    }
    if (body.brandId && !await this.brands.exists({ _id: body.brandId, isActive: true })) throw new NotFoundException('Brand not found.');
    const unitCodes = body.baseUnitCode || body.alternativeUnitCodes
      ? await this.validateUnitSelection(body.baseUnitCode ?? old.baseUnitCode, body.alternativeUnitCodes ?? old.alternativeUnitCodes)
      : { baseUnitCode: old.baseUnitCode, alternativeUnitCodes: old.alternativeUnitCodes };
    let attributes = old.attributes as unknown as ProductAttributeInput[];
    if (body.attributes) {
      if (old.kind === ProductKind.VARIANT) {
        const master = old.masterProductId ? await this.products.findById(old.masterProductId).lean().exec() : null;
        if (!master) throw new NotFoundException('Master product not found for variant.');
        const variantAttributes = await this.validateProductAttributes(categoryId, body.attributes, true, true);
        const selectedCategory = await this.findCategory(categoryId);
        const rootCategoryId = Number(selectedCategory.level) === 1 ? selectedCategory._id : selectedCategory.ancestorIds?.[0];
        if (!rootCategoryId) throw new BadRequestException('دسته‌بندی ریشه برای مشخصات گونه محصول مشخص نیست.');
        const definitions = await this.definitions.find({ categoryId: rootCategoryId, isActive: true }).lean().exec();
        const variantKeys = new Set(definitions.filter((definition) => definition.isVariantAxis).map((definition) => definition.key));
        const inherited = (master.attributes ?? []).filter((attribute) => !variantKeys.has(attribute.key));
        attributes = [...inherited, ...variantAttributes] as unknown as ProductAttributeInput[];
      } else {
        attributes = await this.validateProductAttributes(categoryId, body.attributes, true, false, true);
      }
    } else if (body.categoryId && body.categoryId !== old.categoryId.toString()) {
      attributes = await this.validateProductAttributes(categoryId, [], true, old.kind === ProductKind.VARIANT, old.kind === ProductKind.MASTER);
    }
    const changes: Record<string, unknown> = {
      ...body,
      sku: old.sku,
      categoryId: new Types.ObjectId(categoryId),
      baseUnitCode: unitCodes.baseUnitCode,
      alternativeUnitCodes: unitCodes.alternativeUnitCodes,
      attributes,
      updatedBy: new Types.ObjectId(request.user.userId),
    };
    if (body.brandId) changes.brandId = new Types.ObjectId(body.brandId);
    if (body.slug) changes.slug = body.slug.toLowerCase();
    const document = await this.products.findByIdAndUpdate(id, { $set: changes }, { new: true, runValidators: true }).exec();
    if (old.kind === ProductKind.MASTER && body.attributes) {
      const selectedCategory = await this.findCategory(categoryId);
      const rootCategoryId = Number(selectedCategory.level) === 1 ? selectedCategory._id : selectedCategory.ancestorIds?.[0];
      if (!rootCategoryId) throw new BadRequestException('دسته‌بندی ریشه برای مشخصات گونه محصول مشخص نیست.');
      const definitions = await this.definitions.find({ categoryId: rootCategoryId, isActive: true }).lean().exec();
      const variantKeys = new Set(definitions.filter((definition) => definition.isVariantAxis).map((definition) => definition.key));
      const childVariants = await this.products.find({ masterProductId: old._id, kind: ProductKind.VARIANT, archivedAt: null }).exec();
      for (const variant of childVariants) {
        const axisAttributes = (variant.attributes ?? []).filter((attribute) => variantKeys.has(attribute.key));
        variant.attributes = [...attributes, ...axisAttributes] as any;
        await variant.save();
      }
    }
    return document;
  }

  @Post('products/:id/publish')
  @RequireAccess('catalog.product.publish')
  @ApiOperation({ summary: 'Publish a product or variant in the master catalog.' })
  async publishProduct(@Param('id', ParseObjectIdPipe) id: string) {
    const document = await this.products.findByIdAndUpdate(
      id, { $set: { isPublished: true, publishedAt: new Date(), isActive: true, archivedAt: null } }, { new: true, runValidators: true },
    ).exec();
    if (!document) throw new NotFoundException('Product not found.');
    return document;
  }

  @Post('products/:id/unpublish')
  @RequireAccess('catalog.product.publish')
  @ApiOperation({ summary: 'Unpublish a product without deleting its master record.' })
  async unpublishProduct(@Param('id', ParseObjectIdPipe) id: string) {
    const document = await this.products.findByIdAndUpdate(id, { $set: { isPublished: false, publishedAt: null } }, { new: true }).exec();
    if (!document) throw new NotFoundException('Product not found.');
    return document;
  }

  @Delete('products/:id')
  @RequireAccess('catalog.product.archive')
  @ApiOperation({ summary: 'Archive product master and its variants without touching offers or inventory.' })
  async archiveProduct(@Param('id', ParseObjectIdPipe) id: string) {
    const product = await this.products.findOne({ _id: id, archivedAt: null }).exec();
    if (!product) throw new NotFoundException('Product not found.');
    const archivedAt = new Date();
    if (product.kind === ProductKind.MASTER) {
      await this.products.updateMany(
        { masterProductId: product._id, archivedAt: null },
        { $set: { isActive: false, isPublished: false, archivedAt } },
      ).exec();
    }
    await this.products.updateOne(
      { _id: product._id },
      { $set: { isActive: false, isPublished: false, archivedAt } },
    ).exec();
    return { success: true, id };
  }

  @Get('categories/:categoryId/attributes')
  @RequireAccess('catalog.attribute.read')
  @ApiOperation({ summary: 'List all category-specific attribute definitions.' })
  async attributes(@Param('categoryId', ParseObjectIdPipe) id: string) {
    const category = await this.findCategory(id);
    const rootCategoryId = Number(category.level) === 1 ? category._id : category.ancestorIds?.[0];
    if (!rootCategoryId) throw new BadRequestException('دسته‌بندی ریشه مشخص نیست.');
    return this.definitions.find({ categoryId: rootCategoryId, isActive: true }).sort({ sortOrder: 1, label: 1 }).lean().exec();
  }

  @Get('categories/:categoryId/filters')
  @RequireAccess('catalog.attribute.read')
  @ApiOperation({ summary: 'List active, filterable attributes for a category storefront filter panel.' })
  async filters(@Param('categoryId', ParseObjectIdPipe) id: string) {
    const category = await this.findCategory(id);
    const rootCategoryId = Number(category.level) === 1 ? category._id : category.ancestorIds?.[0];
    if (!rootCategoryId) throw new BadRequestException('دسته‌بندی ریشه مشخص نیست.');
    return this.definitions.find({ categoryId: rootCategoryId, isActive: true, isFilterable: true })
      .sort({ sortOrder: 1, label: 1 }).lean().exec();
  }

  @Post('categories/:categoryId/attributes')
  @RequireAccess('catalog.attribute.create')
  @ApiOperation({ summary: 'Define a technical attribute, filter or product variant axis for one category.' })
  async createAttribute(
    @Param('categoryId', ParseObjectIdPipe) id: string,
    @Body() body: CreateAttributeDefinitionDto,
  ) {
    const category = await this.findCategory(id);
    if (Number(category.level) !== 1) throw new BadRequestException('مشخصات و فیلترها فقط در دسته‌بندی ریشه تعریف می‌شوند.');
    this.validateAttributeDefinition(body);
    if (body.unitCode && !await this.units.exists({ code: body.unitCode, isActive: true })) throw new BadRequestException('Attribute unit not found.');
    return this.definitions.create({ ...body, categoryId: category._id });
  }

  @Patch('category-attributes/:id')
  @RequireAccess('catalog.attribute.update')
  @ApiOperation({ summary: 'Update a category attribute or filter definition.' })
  async updateAttribute(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: UpdateAttributeDefinitionDto,
  ) {
    const existingDefinition = await this.definitions.findById(id).lean().exec();
    if (!existingDefinition) throw new NotFoundException('Attribute definition not found.');
    const ownerCategory = await this.findCategory(String(existingDefinition.categoryId));
    if (Number(ownerCategory.level) !== 1) throw new ConflictException('مشخصات دسته‌بندی باید به دسته‌بندی ریشه منتقل شوند.');
    this.validateAttributeDefinition(body);
    if (body.unitCode && !await this.units.exists({ code: body.unitCode, isActive: true })) throw new BadRequestException('Attribute unit not found.');
    const document = await this.definitions.findByIdAndUpdate(id, { $set: body }, { new: true, runValidators: true }).exec();
    if (!document) throw new NotFoundException('Attribute definition not found.');
    return document;
  }

  @Delete('category-attributes/:id')
  @RequireAccess('catalog.attribute.update')
  @ApiOperation({ summary: 'Deactivate an attribute definition without deleting historical product data.' })
  async archiveAttribute(@Param('id', ParseObjectIdPipe) id: string) {
    const existingDefinition = await this.definitions.findById(id).lean().exec();
    if (!existingDefinition) throw new NotFoundException('Attribute definition not found.');
    const ownerCategory = await this.findCategory(String(existingDefinition.categoryId));
    if (Number(ownerCategory.level) !== 1) throw new ConflictException('مشخصات دسته‌بندی باید به دسته‌بندی ریشه منتقل شوند.');
    const document = await this.definitions.findByIdAndUpdate(id, { $set: { isActive: false } }, { new: true }).exec();
    if (!document) throw new NotFoundException('Attribute definition not found.');
    return document;
  }

  @Get('units')
  @RequireAccess('catalog.unit.read')
  @ApiOperation({ summary: 'List active standard measurement units.' })
  async unitsList() {
    const packageUnits = [
      { code: 'basket', symbol: 'سبد', nameFa: 'سبد', nameEn: 'Basket', dimension: UnitDimension.PACKAGE, baseUnitCode: 'basket', factorToBase: 1, isBase: true, decimalPlaces: 0 },
      { code: 'box', symbol: 'جعبه', nameFa: 'جعبه', nameEn: 'Box', dimension: UnitDimension.PACKAGE, baseUnitCode: 'box', factorToBase: 1, isBase: true, decimalPlaces: 0 },
      { code: 'carton', symbol: 'کارتن', nameFa: 'کارتن', nameEn: 'Carton', dimension: UnitDimension.PACKAGE, baseUnitCode: 'carton', factorToBase: 1, isBase: true, decimalPlaces: 0 },
    ];
    await this.units.bulkWrite(packageUnits.map((unit) => ({
      updateOne: {
        filter: { code: unit.code },
        // UnitSchema uses timestamps; Mongoose adds createdAt/updatedAt during bulkWrite.
        // Keep them out of $setOnInsert to avoid a conflict with its generated $set.updatedAt.
        update: { $setOnInsert: { ...unit, isActive: true } },
        upsert: true,
      },
    })), { ordered: false });
    return this.units.find({ isActive: true }).sort({ dimension: 1, nameFa: 1 }).lean().exec();
  }

  @Post('units')
  @RequireAccess('catalog.unit.create')
  @ApiOperation({ summary: 'Create a measurement unit with a conversion factor to its dimension base unit.' })
  async createUnit(@Body() body: CreateUnitDto) {
    const isBase = body.isBase ?? false;
    const baseCode = body.baseUnitCode.toLowerCase();
    if (isBase) {
      if (baseCode !== body.code || (body.factorToBase ?? 1) !== 1) throw new BadRequestException('A base unit must reference itself with factor 1.');
    } else {
      const base = await this.units.findOne({ code: baseCode, isActive: true, isBase: true }).lean().exec();
      if (!base || base.dimension !== body.dimension) throw new BadRequestException('The selected base unit must be active and have the same dimension.');
    }
    return this.units.create({ ...body, code: body.code.toLowerCase(), baseUnitCode: baseCode, factorToBase: body.factorToBase ?? 1, isBase });
  }

  @Patch('units/:code')
  @RequireAccess('catalog.unit.update')
  @ApiOperation({ summary: 'Update unit labels, precision, conversion factor or active status.' })
  async updateUnit(@Param('code') code: string, @Body() body: UpdateUnitDto) {
    const unit = await this.units.findOne({ code: code.toLowerCase() }).exec();
    if (!unit) throw new NotFoundException('Unit not found.');
    if (unit.isBase && body.factorToBase !== undefined && body.factorToBase !== 1) throw new BadRequestException('A base unit factor must remain 1.');
    const changesConversion = body.factorToBase !== undefined && body.factorToBase !== unit.factorToBase;
    if (body.isActive === false || changesConversion) {
      const [productUse, attributeUse, dependentUnits] = await Promise.all([
        this.products.exists({ archivedAt: null, $or: [{ baseUnitCode: unit.code }, { alternativeUnitCodes: unit.code }] }),
        this.definitions.exists({ unitCode: unit.code, isActive: true }),
        unit.isBase ? this.units.exists({ code: { $ne: unit.code }, baseUnitCode: unit.code, isActive: true }) : Promise.resolve(false),
      ]);
      if (productUse || attributeUse || (body.isActive === false && dependentUnits)) {
        throw new ConflictException('This unit is referenced by products, category attributes or derived units. Remove those references before deactivating it or changing its conversion factor.');
      }
    }
    const document = await this.units.findOneAndUpdate({ code: unit.code }, { $set: body }, { new: true, runValidators: true }).exec();
    return document;
  }

  private async previewMasterProductSku(category: CategoryRecord & { _id: Types.ObjectId }): Promise<string> {
    const prefix = String(category.code ?? '').trim().toUpperCase();
    if (!/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{3}$/.test(prefix)) {
      throw new BadRequestException('کد دسته‌بندی باید سه‌کاراکتری و ترکیبی از حرف و عدد باشد تا شناسه محصول تولید شود.');
    }
    const pattern = new RegExp('^' + prefix + '\\d{3}$');
    const [lastProduct, sequence] = await Promise.all([
      this.products.findOne({ sku: pattern }).select('sku').sort({ sku: -1 }).lean().exec(),
      this.products.db.collection<{ _id: string; value: number }>('catalog_sequences')
        .findOne({ _id: 'master-product-sku:' + String(category._id) }),
    ]);
    const lastCounter = Number(String(lastProduct?.sku ?? '').slice(3)) || 0;
    const next = Math.max(lastCounter, Number(sequence?.value ?? 0)) + 1;
    if (next > 999) throw new BadRequestException('ظرفیت شناسه محصولات این دسته‌بندی تکمیل شده است.');
    return prefix + String(next).padStart(3, '0');
  }

  private async generateMasterProductSku(category: CategoryRecord & { _id: Types.ObjectId }): Promise<string> {
    const prefix = String(category.code ?? '').trim().toUpperCase();
    if (!/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{3}$/.test(prefix)) {
      throw new BadRequestException('کد دسته‌بندی باید سه‌کاراکتری و ترکیبی از حرف و عدد باشد تا شناسه محصول تولید شود.');
    }

    const pattern = new RegExp('^' + prefix + '\\d{3}$');
    const lastProduct = await this.products.findOne({ sku: pattern })
      .select('sku').sort({ sku: -1 }).lean().exec();
    const lastCounter = Number(String(lastProduct?.sku ?? '').slice(3)) || 0;
    const sequenceId = 'master-product-sku:' + String(category._id);
    const sequences = this.products.db.collection<{ _id: string; value: number }>('catalog_sequences');

    // Seed from existing SKUs so deployment is safe for catalogs that already contain products.
    await sequences.updateOne(
      { _id: sequenceId },
      { $max: { value: lastCounter } },
      { upsert: true },
    );

    for (let attempt = 0; attempt < 999; attempt += 1) {
      const allocation = await sequences.findOneAndUpdate(
        { _id: sequenceId },
        { $inc: { value: 1 } },
        { upsert: true, returnDocument: 'after' },
      ) as any;
      const sequenceDocument = allocation?.value && typeof allocation.value === 'object'
        ? allocation.value
        : allocation;
      const counter = Number(sequenceDocument?.value);
      if (!Number.isInteger(counter) || counter < 1) {
        throw new ConflictException('تخصیص شمارنده شناسه محصول ناموفق بود؛ دوباره تلاش کنید.');
      }
      if (counter > 999) {
        throw new BadRequestException('ظرفیت شناسه محصولات این دسته‌بندی تکمیل شده است.');
      }
      const sku = prefix + String(counter).padStart(3, '0');
      if (!await this.products.exists({ sku })) return sku;
    }

    throw new ConflictException('تولید شناسه یکتای محصول ناموفق بود؛ دوباره تلاش کنید.');
  }

  private normalizeQualityLevels(values: any[]) {
    if (!Array.isArray(values) || values.length > 9) throw new BadRequestException('حداکثر ۹ سطح کیفیت برای هر دسته‌بندی ریشه مجاز است.');
    const seen = new Set<string>();
    return values.map((value, index) => {
      const code = String(value?.code ?? '').trim().toUpperCase();
      const label = String(value?.label ?? '').trim();
      if (!/^[A-Z1-9]$/.test(code) || !label || label.length > 40 || seen.has(code)) {
        throw new BadRequestException('کد کیفیت باید یک کاراکتر یکتا از A-Z یا 1-9 و عنوان آن حداکثر ۴۰ کاراکتر باشد؛ کد صفر رزرو شده است.');
      }
      seen.add(code);
      return { code, label, sortOrder: Number.isInteger(Number(value.sortOrder)) ? Number(value.sortOrder) : index, isActive: value.isActive !== false };
    }).sort((left, right) => left.sortOrder - right.sortOrder || left.code.localeCompare(right.code));
  }

  private async findCategory(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('A valid categoryId is required.');
    const category = await this.categories.findOne({ _id: id, archivedAt: null, isActive: true }).exec();
    if (!category) throw new NotFoundException('Category not found or inactive.');
    return category;
  }

  private async validateUnitSelection(baseUnitCode: string, alternativeUnitCodes: string[]) {
    const base = await this.units.findOne({ code: baseUnitCode.toLowerCase(), isActive: true, isBase: true }).lean().exec();
    if (!base) throw new BadRequestException('Select an active base measurement unit.');
    const alternatives = [...new Set(alternativeUnitCodes.map((code) => code.toLowerCase()))];
    if (alternatives.includes(base.code)) throw new BadRequestException('The base unit cannot also be listed as an alternative unit.');
    if (alternatives.length) {
      const units = await this.units.find({ code: { $in: alternatives }, isActive: true }).lean().exec();
      if (units.length !== alternatives.length || units.some((unit) => unit.baseUnitCode !== base.code || unit.dimension !== base.dimension)) {
        throw new BadRequestException('Alternative units must be active and convertible to the selected base unit.');
      }
    }
    return { baseUnitCode: base.code, alternativeUnitCodes: alternatives };
  }

  private validateAttributeDefinition(body: Partial<CreateAttributeDefinitionDto>) {
    if (body.type && ['select', 'multiselect'].includes(body.type) && (!body.options || body.options.length === 0)) {
      throw new BadRequestException('Select and multiselect attributes require at least one option.');
    }
    if (body.validation?.min !== undefined && body.validation?.max !== undefined && body.validation.min > body.validation.max) {
      throw new BadRequestException('Attribute minimum cannot exceed maximum.');
    }
    if (body.options && new Set(body.options).size !== body.options.length) {
      throw new BadRequestException('Attribute options must be unique.');
    }
  }

  private async validateProductAttributes(
    categoryId: string,
    attributes: ProductAttributeInput[],
    enforceRequired = true,
    variantOnly = false,
    masterOnly = false,
  ) {
    if (!Types.ObjectId.isValid(categoryId)) throw new BadRequestException('A valid categoryId is required.');
    const selectedCategory = await this.findCategory(categoryId);
    const rootCategoryId = Number(selectedCategory.level) === 1 ? selectedCategory._id : selectedCategory.ancestorIds?.[0];
    if (!rootCategoryId) throw new BadRequestException('دسته‌بندی ریشه برای مشخصات محصول مشخص نیست.');
    const definitions = await this.definitions.find({ categoryId: rootCategoryId, isActive: true }).lean().exec();
    const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
    const seen = new Set<string>();
    const normalized: ProductAttributeInput[] = [];
    for (const attribute of attributes) {
      const definition = byKey.get(attribute.key);
      if (!definition || seen.has(attribute.key)) throw new BadRequestException('Unknown or duplicate category attribute: ' + attribute.key);
      if (variantOnly && !definition.isVariantAxis) throw new BadRequestException('Attribute is not configured as a product variant axis: ' + attribute.key);
      if (masterOnly && definition.isVariantAxis) throw new BadRequestException('Variant-axis attributes must be assigned to a product variant: ' + attribute.key);
      seen.add(attribute.key);
      const value = String(attribute.value);
      if (!value.trim()) throw new BadRequestException('Empty product attribute value: ' + attribute.key);
      if (definition.type === 'select' && !definition.options.includes(value)) throw new BadRequestException('Invalid option for ' + attribute.key);
      if (definition.type === 'multiselect') {
        let values: unknown;
        try { values = JSON.parse(value); } catch { throw new BadRequestException('Multiselect value must be a JSON string array.'); }
        if (!Array.isArray(values) || values.length === 0 || values.some((item) => typeof item !== 'string' || (definition.options.length && !definition.options.includes(item)))) {
          throw new BadRequestException('Invalid multiselect values for ' + attribute.key);
        }
      }
      if (definition.type === 'number' || definition.type === 'range') {
        const number = Number(value);
        if (!Number.isFinite(number)) throw new BadRequestException('Numeric value required for ' + attribute.key);
        const validation = definition.validation as { min?: number; max?: number } | undefined;
        if (validation?.min !== undefined && number < validation.min) throw new BadRequestException('Value is below minimum for ' + attribute.key);
        if (validation?.max !== undefined && number > validation.max) throw new BadRequestException('Value exceeds maximum for ' + attribute.key);
      }
      if (definition.type === 'boolean' && !['true', 'false'].includes(value)) throw new BadRequestException('Boolean value required for ' + attribute.key);
      if (definition.unitCode && attribute.unitCode && definition.unitCode !== attribute.unitCode) throw new BadRequestException('Invalid unit for ' + attribute.key);
      normalized.push({
        key: definition.key,
        label: definition.label,
        value,
        valueType: definition.type as ProductAttributeType,
        ...(definition.unitCode ? { unitCode: definition.unitCode } : {}),
      });
    }
    if (enforceRequired) {
      for (const definition of definitions) {
        if (definition.required && (!variantOnly || definition.isVariantAxis) && (!masterOnly || !definition.isVariantAxis) && !seen.has(definition.key)) throw new BadRequestException('Required product attribute missing: ' + definition.key);
      }
    }
    return normalized;
  }
}
