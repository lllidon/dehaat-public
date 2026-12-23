import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { isObjectIdOrHexString, Types } from 'mongoose';
import { tenantModel } from '../../common/tenant-model';
import type { TenantBusinessSettings } from '../../common/tenant-settings';
import { TenantRequest } from '../../common/tenant-request';
import { CoreIntegrationService, CoreCatalogCollection } from '../core-integration/core-integration.service';
import { BusinessBrandSchema, BusinessCategorySchema, BusinessProductAttributeSchema, BusinessProductSchema } from './catalog.schemas';
import { BrandDto, CategoryDto, ProductAttributeDefinitionDto, ProductDto } from './catalog.dto';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tiers = ['retail', 'wholesale', 'contract'];
const packageConvertibleDimensions = ['count', 'mass', 'volume', 'length', 'area'];
const areUnitDimensionsCompatible = (baseDimension: string, secondaryDimension: string) =>
  baseDimension === secondaryDimension ||
  (baseDimension === 'package' && packageConvertibleDimensions.includes(secondaryDimension)) ||
  (secondaryDimension === 'package' && packageConvertibleDimensions.includes(baseDimension));

@Injectable()
export class CatalogService {
  private readonly categoryMigrations = new Map<string, Promise<void>>();

  constructor(
    private readonly core: CoreIntegrationService,
    private readonly config: ConfigService,
  ) {}

  async setCatalogActive(request: TenantRequest, type: 'products'|'categories', id: string, active: boolean) {
    if (!isObjectIdOrHexString(id) || typeof active !== 'boolean') throw new BadRequestException('درخواست معتبر نیست.');
    const model = type === 'products'
      ? tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products')
      : tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const item = await model.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: { isActive: active, updatedAt: new Date() } }, { new: true }).exec();
    if (!item) throw new NotFoundException('رکورد پیدا نشد.');
    return { success: true, isActive: item.isActive };
  }

  async listCore(collection: string, page = 1, limit = 25, search?: string) {
    if (!['products', 'categories', 'brands'].includes(collection)) throw new BadRequestException('نوع کاتالوگ معتبر نیست.');
    return this.core.listCoreCatalog(collection as CoreCatalogCollection, Math.max(1, page), Math.min(100, Math.max(1, limit)), search);
  }

  async listCategories(request: TenantRequest, page = 1, limit = 100, search?: string) {
    await this.ensureCategoryHierarchy(request);
    await this.syncImportedRootQualities(request);
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const safeLimit = Math.min(100, Math.max(1, limit));
    const pattern = search?.trim() ? new RegExp(escapeRegex(search.trim()), 'iu') : undefined;
    const producerScope = await this.getProducerCategoryScope(request);
    if (producerScope) {
      // Import only the central categories explicitly approved for this producer,
      // including their parent chain, so the tenant category picker is ready on first entry.
      for (const coreCategoryId of producerScope.allowedCoreCategoryIds) {
        await this.importCoreCategory(request, coreCategoryId);
      }
    }
    const filter: any = {
      archivedAt: null,
      ...(producerScope ? { source: 'core', coreId: { $in: [...producerScope.allowedCoreCategoryIds] } } : {}),
      ...(pattern && { name: pattern }),
    };
    const [items, total] = await Promise.all([
      categories.find(filter).sort({ level: 1, name: 1 }).skip((Math.max(1, page) - 1) * safeLimit).limit(safeLimit).lean().exec(),
      categories.countDocuments(filter).exec(),
    ]);
    const codedItems = await Promise.all(items.map((item: any) => this.ensureCategoryCode(request, item)));
    return { items: codedItems, total, page: Math.max(1, page), limit: safeLimit };
  }

  private async syncImportedRootQualities(request: TenantRequest) {
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    try {
      const result = await this.core.listCoreCatalog('categories', 1, 100) as any;
      for (const item of result?.items ?? []) {
        if (Number(item.level) !== 1 || !Array.isArray(item.qualityLevels)) continue;
        await categories.updateOne(
          { coreId: String(item._id), source: 'core' },
          { $set: { qualityLevels: this.normalizeQualityLevels(item.qualityLevels) } },
        ).exec();
      }
    } catch {
      // Local category browsing must remain available when the central catalog is temporarily offline.
    }
  }

  private async ensureCategoryHierarchy(request: TenantRequest) {
    const key = String(request.tenant.businessId);
    const existing = this.categoryMigrations.get(key);
    if (existing) return existing;
    const migration = (async () => {
      const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
      // Resolve the actual root by walking the complete parent chain. This repairs
      // both legacy level > 2 records and malformed level-2 records parented to children.
      const allCategories = await categories.find({}).select('_id parentId level slug qualityLevels').lean().exec();
      const byId = new Map<string, any>(allCategories.map((item: any) => [String(item._id), item]));

      for (const item of allCategories as any[]) {
        if (!item.parentId) {
          if (Number(item.level) !== 1) {
            await categories.updateOne({ _id: item._id }, {
              $set: { parentId: null, level: 1 },
            }).exec();
          }
          continue;
        }

        const visited = new Set<string>([String(item._id)]);
        let parent = byId.get(String(item.parentId));
        let root: any = null;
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
        // Keep orphaned/cyclic rows untouched so they can be repaired explicitly.
        if (!root) continue;

        const rootId = root._id;
        const duplicate = await categories.exists({
          _id: { $ne: item._id }, parentId: rootId, slug: item.slug, archivedAt: null,
        });
        const slug = duplicate ? String(item.slug) + '-' + String(item._id).slice(-4) : item.slug;
        const needsUpdate = Number(item.level) !== 2 ||
          String(item.parentId) !== String(rootId) ||
          (item.qualityLevels ?? []).length > 0 ||
          slug !== item.slug;
        if (needsUpdate) {
          await categories.updateOne({ _id: item._id }, {
            $set: { parentId: rootId, level: 2, qualityLevels: [], slug },
          }).exec();
        }
      }
    })();
    this.categoryMigrations.set(key, migration);
    try { await migration; }
    catch (error) { this.categoryMigrations.delete(key); throw error; }
  }

  private normalizeQualityLevels(values: any[]) {
    if (!Array.isArray(values) || values.length > 9) throw new BadRequestException('حداکثر ۹ سطح کیفیت برای هر دسته‌بندی ریشه مجاز است.');
    const seen = new Set<string>();
    return values.map((value, index) => {
      const code = String(value?.code ?? '').trim().toUpperCase();
      const label = String(value?.label ?? '').trim();
      if (!/^[A-Z1-9]$/.test(code) || !label || label.length > 40 || seen.has(code)) {
        throw new BadRequestException('کد کیفیت باید یک کاراکتر یکتا از A-Z یا 1-9 باشد؛ کد صفر برای موجودی طبقه‌بندی‌نشده رزرو شده است.');
      }
      seen.add(code);
      return { code, label, sortOrder: Number.isInteger(Number(value.sortOrder)) ? Number(value.sortOrder) : index, isActive: value.isActive !== false };
    }).sort((left, right) => left.sortOrder - right.sortOrder || left.code.localeCompare(right.code));
  }

  async createCategory(request: TenantRequest, input: CategoryDto) {
    await this.ensureCategoryHierarchy(request);
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    let parent: any = null;
    if (input.parentId) {
      parent = await categories.findOne({ _id: input.parentId, archivedAt: null, isActive: true }).lean().exec();
      if (!parent || Number(parent.level) !== 1) throw new BadRequestException('والد دسته‌بندی فقط می‌تواند یک دسته‌بندی ریشه باشد.');
    }
    const level = parent ? 2 : 1;
    const qualityLevels = this.normalizeQualityLevels(input.qualityLevels ?? []);
    if (parent && qualityLevels.length) throw new BadRequestException('سطوح کیفیت فقط در دسته‌بندی ریشه تعریف می‌شوند.');
    try {
      const created = await categories.create({ ...input, qualityLevels: parent ? [] : qualityLevels, source: 'custom', parentId: parent?._id ?? null, level });
      return this.ensureCategoryCode(request, created.toObject());
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('نامک این دسته‌بندی قبلاً استفاده شده است.');
      throw error;
    }
  }

  async importCoreCategory(request: TenantRequest, id: string, depth = 0): Promise<any> {
    await this.ensureCategoryHierarchy(request);
    if (!isObjectIdOrHexString(id) || depth > 1) throw new BadRequestException('شناسه یا عمق دسته‌بندی معتبر نیست.');
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const item = await this.core.getCoreCatalogItem('categories', id) as any;
    const level = Number(item.level ?? (item.parentId ? 2 : 1));
    if (level < 1 || level > 2) throw new BadRequestException('کاتالوگ مرکزی باید حداکثر دو سطح دسته‌بندی داشته باشد.');
    let parentId: unknown = null;
    if (item.parentId) {
      const parent = await this.importCoreCategory(request, String(item.parentId), depth + 1);
      if (parent.parentId || Number(parent.level) !== 1) throw new BadRequestException('دسته‌بندی حداکثر دو سطح دارد.');
      parentId = parent._id;
    }
    const qualityLevels = level === 1 ? this.normalizeQualityLevels(item.qualityLevels ?? []) : [];
    const existing = await categories.findOne({ coreId: id }).lean().exec();
    if (existing) {
      await categories.updateOne({ _id: existing._id }, { $set: {
        name: item.name, slug: item.slug, parentId, level, qualityLevels,
        imageUrl: item.imageUrl, thumbnailUrl: item.thumbnailUrl,
        description: item.description, isActive: item.isActive !== false,
      } }).exec();
      const refreshed = await categories.findById(existing._id).lean().exec();
      return this.ensureCategoryCode(request, refreshed ?? existing);
    }
    try {
      const created = await categories.create({
        source: 'core',
        coreId: id,
        name: item.name,
        slug: item.slug,
        parentId,
        level: parentId ? 2 : 1,
        imageUrl: item.imageUrl,
        thumbnailUrl: item.thumbnailUrl,
        description: item.description,
        qualityLevels,
        isActive: true,
      });
      return this.ensureCategoryCode(request, created.toObject());
    } catch (error) {
      if (this.isDuplicateKey(error)) {
        const duplicate = await categories.findOne({ coreId: id }).lean().exec();
        if (duplicate) return this.ensureCategoryCode(request, duplicate);
        throw new ConflictException('نامک دسته‌بندی مرکزی با یک رکورد محلی تداخل دارد.');
      }
      throw error;
    }
  }

  async updateCategory(request: TenantRequest, id: string, input: Partial<CategoryDto>) {
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const category = await categories.findOne({ _id: id, archivedAt: null }).exec();
    if (!category) throw new NotFoundException('دسته‌بندی پیدا نشد.');
    if (category.source === 'core') throw new ConflictException('دسته‌بندی مرکزی دهات فقط از هسته به‌روزرسانی می‌شود.');
    if (input.parentId !== undefined) {
      const currentParent = category.parentId ? String(category.parentId) : '';
      const nextParent = input.parentId || '';
      if (currentParent !== nextParent) {
        if (nextParent) {
          if (!isObjectIdOrHexString(nextParent) || nextParent === String(category._id)) throw new BadRequestException('والد معتبر نیست.');
          const parent = await categories.findOne({ _id: nextParent, parentId: null, isActive: true, archivedAt: null }).lean().exec();
          if (!parent || Number(parent.level) !== 1) throw new BadRequestException('فقط دسته‌بندی ریشه می‌تواند والد باشد.');
          if (await categories.exists({ parentId: category._id, archivedAt: null })) throw new BadRequestException('دسته دارای زیرمجموعه نمی‌تواند فرزند شود.');
          category.parentId = parent._id;
          category.level = 2;
        } else {
          category.parentId = null;
          category.level = 1;
        }
      }
    }
    if (input.qualityLevels !== undefined && Number(category.level) !== 1) {
      throw new BadRequestException('سطوح کیفیت فقط در دسته‌بندی ریشه قابل تعریف هستند.');
    }
    const update = Object.fromEntries(Object.entries(input).filter(([key, value]) => key !== 'parentId' && value !== undefined));
    if (input.qualityLevels !== undefined) {
      const nextQualityLevels = this.normalizeQualityLevels(input.qualityLevels);
      const nextCodes = new Set(nextQualityLevels.map((item: any) => item.code));
      const removedCodes = (category.qualityLevels ?? []).map((item: any) => item.code).filter((code: string) => !nextCodes.has(code));
      if (removedCodes.length) throw new BadRequestException('کدهای کیفیت ثبت‌شده قابل حذف نیستند؛ برای توقف استفاده، آن‌ها را غیرفعال کنید.');
      update.qualityLevels = nextQualityLevels;
    }
    category.set(update);
    try {
      return await category.save();
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('نامک دسته‌بندی تکراری است.');
      throw error;
    }
  }

  async archiveCategory(request: TenantRequest, id: string) {
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const category = await categories.findOne({ _id: id, archivedAt: null }).exec();
    if (!category) throw new NotFoundException('دسته‌بندی پیدا نشد.');
    if (await categories.exists({ parentId: category._id, archivedAt: null })) throw new ConflictException('ابتدا زیر‌دسته‌ها را غیرفعال کنید.');
    if (await products.exists({ categoryId: category._id, archivedAt: null })) throw new ConflictException('این دسته‌بندی به محصول متصل است.');
    category.isActive = false;
    category.archivedAt = new Date();
    await category.save();
    return { success: true };
  }


  async listAttributes(request: TenantRequest) {
    const attributes = tenantModel<any>(request.tenantConnection, 'BusinessProductAttribute', BusinessProductAttributeSchema, 'product_attribute_definitions');
    return attributes.find({ archivedAt: null }).sort({ sort: 1, name: 1 }).lean().exec();
  }

  async createAttribute(request: TenantRequest, input: ProductAttributeDefinitionDto) {
    const attributes = tenantModel<any>(request.tenantConnection, 'BusinessProductAttribute', BusinessProductAttributeSchema, 'product_attribute_definitions');
    this.assertAttributeDefinition(input);
    const code = 'attr_' + randomUUID().replace(/-/g, '').slice(0, 12);
    return attributes.create({ ...input, code, options: input.options ?? [], isSystem: false, isActive: true });
  }

  async updateAttribute(request: TenantRequest, id: string, input: Partial<ProductAttributeDefinitionDto>) {
    const attributes = tenantModel<any>(request.tenantConnection, 'BusinessProductAttribute', BusinessProductAttributeSchema, 'product_attribute_definitions');
    const attribute = await attributes.findOne({ _id: id, archivedAt: null }).exec();
    if (!attribute) throw new NotFoundException('ویژگی محصول پیدا نشد.');
    const merged = { ...attribute.toObject(), ...input };
    this.assertAttributeDefinition(merged);
    attribute.set(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
    try {
      return await attribute.save();
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('کد ویژگی تکراری است.');
      throw error;
    }
  }

  async archiveAttribute(request: TenantRequest, id: string) {
    const attributes = tenantModel<any>(request.tenantConnection, 'BusinessProductAttribute', BusinessProductAttributeSchema, 'product_attribute_definitions');
    const attribute = await attributes.findOne({ _id: id, archivedAt: null }).exec();
    if (!attribute) throw new NotFoundException('ویژگی محصول پیدا نشد.');
    attribute.isActive = false;
    attribute.archivedAt = new Date();
    await attribute.save();
    return { success: true };
  }

  private assertAttributeDefinition(input: any) {
    if (input.type === 'select' && (!Array.isArray(input.options) || !input.options.length)) {
      throw new BadRequestException('برای ویژگی از نوع انتخابی حداقل یک گزینه تعریف کنید.');
    }
    if (input.type !== 'select' && Array.isArray(input.options) && input.options.length) {
      throw new BadRequestException('گزینه‌ها فقط برای ویژگی از نوع انتخابی قابل تعریف هستند.');
    }
    if (Array.isArray(input.options)) {
      const normalized = input.options.map((value: unknown) => String(value).trim()).filter(Boolean);
      if (normalized.length !== input.options.length || new Set(normalized).size !== normalized.length) {
        throw new BadRequestException('گزینه‌های ویژگی نباید خالی یا تکراری باشند.');
      }
      input.options = normalized;
    }
  }

  private async normalizeProductAttributes(request: TenantRequest, values: any[] | undefined) {
    if (values === undefined) return undefined;
    if (!Array.isArray(values) || values.length > 50) throw new BadRequestException('حداکثر ۵۰ ویژگی برای هر محصول مجاز است.');
    const attributes = tenantModel<any>(request.tenantConnection, 'BusinessProductAttribute', BusinessProductAttributeSchema, 'product_attribute_definitions');
    const definitions = await attributes.find({ isActive: true, archivedAt: null }).lean().exec();
    const byCode = new Map(definitions.map((item: any) => [item.code, item]));
    const seen = new Set<string>();
    const normalized: any[] = [];
    for (const entry of values) {
      const code = String(entry?.code ?? '');
      if (seen.has(code)) throw new BadRequestException('یک ویژگی در مشخصات محصول تکرار شده است.');
      seen.add(code);
      const definition: any = byCode.get(code);
      if (!definition) throw new BadRequestException('یکی از ویژگی‌های انتخاب‌شده معتبر یا فعال نیست.');
      const value = entry?.value;
      if (value === undefined || value === null || value === '') continue;
      if (definition.type === 'text' && (typeof value !== 'string' || value.length > 500)) {
        throw new BadRequestException('مقدار ویژگی «' + definition.name + '» باید متن حداکثر ۵۰۰ کاراکتری باشد.');
      }
      if (definition.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
        throw new BadRequestException('مقدار ویژگی «' + definition.name + '» باید عدد معتبر باشد.');
      }
      if (definition.type === 'select' && (typeof value !== 'string' || !(definition.options ?? []).includes(value))) {
        throw new BadRequestException('مقدار ویژگی «' + definition.name + '» باید از گزینه‌های تعریف‌شده انتخاب شود.');
      }
      if (definition.type === 'boolean' && typeof value !== 'boolean') {
        throw new BadRequestException('مقدار ویژگی «' + definition.name + '» باید روشن یا خاموش باشد.');
      }
      normalized.push({ code, name: definition.name, type: definition.type, value, unit: definition.unit });
    }
    for (const definition of definitions as any[]) {
      if (definition.isRequired && !normalized.some(item => item.code === definition.code)) {
        throw new BadRequestException('تکمیل ویژگی «' + definition.name + '» الزامی است.');
      }
    }
    return normalized;
  }

  async listBrands(request: TenantRequest, page = 1, limit = 100, search?: string) {
    const brands = tenantModel<any>(request.tenantConnection, 'BusinessBrand', BusinessBrandSchema, 'business_brands');
    const safeLimit = Math.min(100, Math.max(1, limit));
    const pattern = search?.trim() ? new RegExp(escapeRegex(search.trim()), 'iu') : undefined;
    const filter = { archivedAt: null, ...(pattern && { name: pattern }) };
    const [items, total] = await Promise.all([
      brands.find(filter).sort({ name: 1 }).skip((Math.max(1, page) - 1) * safeLimit).limit(safeLimit).lean().exec(),
      brands.countDocuments(filter).exec(),
    ]);
    return { items, total, page: Math.max(1, page), limit: safeLimit };
  }

  async createBrand(request: TenantRequest, input: BrandDto) {
    const brands = tenantModel<any>(request.tenantConnection, 'BusinessBrand', BusinessBrandSchema, 'business_brands');
    try {
      return await brands.create({ ...input, source: 'custom' });
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('نامک برند تکراری است.');
      throw error;
    }
  }

  async importCoreBrand(request: TenantRequest, id: string) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('شناسه برند معتبر نیست.');
    const brands = tenantModel<any>(request.tenantConnection, 'BusinessBrand', BusinessBrandSchema, 'business_brands');
    const existing = await brands.findOne({ coreId: id }).lean().exec();
    if (existing) return existing;
    const item = await this.core.getCoreCatalogItem('brands', id) as any;
    try {
      return await brands.create({
        source: 'core', coreId: id, name: item.name, slug: item.slug,
        imageUrl: item.imageUrl, thumbnailUrl: item.thumbnailUrl,
        description: item.description, isActive: true,
      });
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('نامک برند مرکزی با یک برند محلی تداخل دارد.');
      throw error;
    }
  }

  async updateBrand(request: TenantRequest, id: string, input: Partial<BrandDto>) {
    const brands = tenantModel<any>(request.tenantConnection, 'BusinessBrand', BusinessBrandSchema, 'business_brands');
    const brand = await brands.findOne({ _id: id, archivedAt: null }).exec();
    if (!brand) throw new NotFoundException('برند پیدا نشد.');
    if (brand.source === 'core') throw new ConflictException('برند مرکزی دهات فقط از هسته به‌روزرسانی می‌شود.');
    brand.set(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
    try {
      return await brand.save();
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('نامک برند تکراری است.');
      throw error;
    }
  }

  async archiveBrand(request: TenantRequest, id: string) {
    const brands = tenantModel<any>(request.tenantConnection, 'BusinessBrand', BusinessBrandSchema, 'business_brands');
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const brand = await brands.findOne({ _id: id, archivedAt: null }).exec();
    if (!brand) throw new NotFoundException('برند پیدا نشد.');
    if (await products.exists({ brandId: brand._id, archivedAt: null })) throw new ConflictException('این برند به محصول متصل است.');
    brand.isActive = false;
    brand.archivedAt = new Date();
    await brand.save();
    return { success: true };
  }

  async listProducts(request: TenantRequest, page = 1, limit = 25, search?: string, categoryId?: string, brandId?: string, includeInactive = false) {
    await this.ensureCategoryHierarchy(request);
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    tenantModel<any>(request.tenantConnection, 'BusinessBrand', BusinessBrandSchema, 'business_brands');
    await this.ensureKilogramUnit(request);
    await products.updateMany(
      { baseUnitCode: { $in: ['', null] } },
      { $set: { baseUnitCode: 'kg', updatedAt: new Date() } },
    ).exec();
    await this.ensureProductSkuMigration(request);
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const pattern = search?.trim() ? new RegExp(escapeRegex(search.trim()), 'iu') : undefined;
    const producerScope = await this.getProducerCategoryScope(request);
    const authorizedCategoryIds = producerScope
      ? await categories.find({ source: 'core', coreId: { $in: [...producerScope.allowedCoreCategoryIds] }, archivedAt: null }).distinct('_id')
      : null;
    let selectedCategoryIds: string[] | null = null;
    if (categoryId) {
      if (!isObjectIdOrHexString(categoryId)) throw new BadRequestException('شناسه دسته‌بندی معتبر نیست.');
      const selectedCategory = await categories.findById(categoryId).select('_id level').lean().exec();
      if (!selectedCategory) throw new NotFoundException('دسته‌بندی پیدا نشد.');
      if (Number(selectedCategory.level) === 1) {
        const children = await categories.find({ parentId: selectedCategory._id, isActive: true, archivedAt: null }).select('_id').lean().exec();
        selectedCategoryIds = children.map((item: any) => String(item._id));
      } else {
        selectedCategoryIds = [String(selectedCategory._id)];
      }
    }
    const authorizedIds = (authorizedCategoryIds ?? []).map((id: any) => String(id));
    const categoryFilter = producerScope
      ? { $in: authorizedIds.filter((id: string) => !selectedCategoryIds || selectedCategoryIds.includes(id)) }
      : selectedCategoryIds ? { $in: selectedCategoryIds } : undefined;
    const filter: any = {
      archivedAt: null,
      ...(includeInactive ? {} : { isActive: true }),
      ...(producerScope || categoryFilter ? { categoryId: categoryFilter } : {}),
      ...(brandId && { brandId }),
      ...(pattern && { $or: [{ name: pattern }, { sku: pattern }, { barcode: pattern }] }),
    };
    if (producerScope && categoryId && !selectedCategoryIds?.some(id => authorizedIds.includes(id))) {
      filter.categoryId = { $in: [] };
    }
    const [items, total] = await Promise.all([
      products.find(filter).populate('categoryId', 'name slug source code parentId level qualityLevels').populate('brandId', 'name slug source')
        .sort({ name: 1, _id: 1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
      products.countDocuments(filter).exec(),
    ]);
    return { items, total, page: safePage, limit: safeLimit };
  }

  private async syncImportedRootQualityOptions(request: TenantRequest, category: any, options: any[]) {
    if (!Array.isArray(options) || !options.length) return;
    const rootId = category?.parentId ?? category?._id;
    if (!rootId) return;
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const root = await categories.findOne({ _id: rootId, level: 1, archivedAt: null }).lean().exec();
    if (!root) return;
    const merged = new Map<string, any>();
    for (const item of root.qualityLevels ?? []) merged.set(String(item.code).toUpperCase(), item);
    for (const option of options) {
      const code = String(option?.code ?? option?.qualityCode ?? '').trim().toUpperCase();
      const label = String(option?.label ?? option?.name ?? option?.title ?? '').trim();
      if (/^[A-Z1-9]$/.test(code) && label) {
        merged.set(code, { code, label, sortOrder: Number.isInteger(Number(option?.sortOrder)) ? Number(option.sortOrder) : merged.size, isActive: option?.isActive !== false });
      }
    }
    if (merged.size) {
      await categories.updateOne({ _id: root._id }, { $set: { qualityLevels: this.normalizeQualityLevels([...merged.values()]) } }).exec();
    }
  }

  async createProduct(request: TenantRequest, input: ProductDto) {
    return this.saveProduct(request, input, 'custom');
  }

  async coreProductSalesUnits(id: string) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('شناسه محصول دهات معتبر نیست.');
    const product = await this.core.getCoreCatalogItem('products', id) as {
      baseUnitCode: string;
      baseSalesUnit?: { code: string; label: string; symbol: string; dimension: string } | null;
      salesUnits?: Array<{ code: string; label: string; symbol: string; dimension: string; conversionMode: string }>;
    };
    return {
      baseUnitCode: product.baseUnitCode,
      baseSalesUnit: product.baseSalesUnit ?? null,
      salesUnits: Array.isArray(product.salesUnits) ? product.salesUnits : [],
    };
  }

  private async applyCoreSalesUnits(request: TenantRequest, coreId: string, baseCode: string, secondaryCode?: string | null) {
    const policy = await this.coreProductSalesUnits(coreId);
    if (baseCode !== policy.baseUnitCode) throw new BadRequestException('واحد پایه این کالا باید مطابق کاتالوگ دهات باشد.');
    const secondary = secondaryCode ? policy.salesUnits.find(unit => unit.code === secondaryCode) : undefined;
    if (secondaryCode && !secondary) throw new BadRequestException('واحد فرعی در فهرست مجاز محصول دهات نیست.');
    const units = [policy.baseSalesUnit, secondary].filter(unit => unit != null);
    for (const unit of units) {
      const dimension = 'conversionMode' in unit && unit.conversionMode === 'seller' ? 'package' : unit.dimension;
      await request.tenantConnection.collection('units').updateOne({ code: unit.code }, {
        $setOnInsert: { code: unit.code, name: unit.label, symbol: unit.symbol, dimension, isSystem: true, isActive: true, createdAt: new Date() },
      }, { upsert: true });
    }
  }

  async matchCoreProduct(request: TenantRequest, id: string, coreId: string, qualityCode: string) {
    if (!isObjectIdOrHexString(id) || !isObjectIdOrHexString(coreId)) {
      throw new BadRequestException('شناسه محصول کسب‌وکار یا دهات معتبر نیست.');
    }
    if (!['1', '2', '3', '4'].includes(String(qualityCode))) {
      throw new BadRequestException('کیفیت محصول دهات باید عالی، خوب، متوسط یا مخصوص آبگیری باشد.');
    }
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const product = await products.findOne({ _id: id, archivedAt: null }).exec();
    if (!product) throw new NotFoundException('محصول کسب‌وکار پیدا نشد.');
    if (product.coreProductId && String(product.coreProductId) !== coreId) {
      throw new ConflictException('این محصول قبلاً با محصول دیگری در دهات تطابق داده شده است.');
    }
    const duplicate = await products.findOne({ coreProductId: coreId, coreQualityCode: qualityCode, _id: { $ne: product._id } }).lean().exec();
    if (duplicate) throw new ConflictException('این کیفیت محصول دهات قبلاً با محصول دیگری تطابق داده شده است.');
    const coreProduct = await this.core.getCoreCatalogItem('products', coreId) as any;
    if (!coreProduct) throw new NotFoundException('محصول دهات پیدا نشد.');
    await this.applyCoreSalesUnits(request, coreId, product.baseUnitCode, product.secondaryUnitCode);
    const indexes = await products.collection.indexes();
    if (indexes.some((index: any) => index.name === 'coreProductId_1')) {
      await products.collection.dropIndex('coreProductId_1');
    }
    await products.collection.createIndex(
      { coreProductId: 1, coreQualityCode: 1 },
      { name: 'coreProductId_1_coreQualityCode_1', unique: true,
        partialFilterExpression: { coreProductId: { $type: 'string' }, coreQualityCode: { $type: 'string' } } },
    );
    product.coreProductId = coreId;
    product.coreQualityCode = qualityCode;
    product.coreSku = String(coreProduct.sku ?? '');
    try {
      return await product.save();
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('این محصول دهات قبلاً تطابق داده شده است.');
      throw error;
    }
  }

  async importCoreProduct(request: TenantRequest, id: string, overrides: Partial<ProductDto> = {}) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('شناسه محصول دهات معتبر نیست.');
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const existing = await products.findOne({ coreProductId: id }).lean().exec();
    if (existing) {
      if (existing.source !== 'core') {
        throw new ConflictException('این شناسه مرکزی قبلاً به محصولی با منبع محلی متصل شده است؛ نگاشت را دستی اصلاح کنید.');
      }
      const coreItem = await this.core.getCoreCatalogItem('products', id) as any;
      const canonicalCoreSku = String(coreItem.sku ?? '').trim().toUpperCase();
      if (!canonicalCoreSku) throw new ConflictException('شناسه پایه محصول در کاتالوگ دهات معتبر نیست.');
      const coreCategoryId = this.referenceId(coreItem.categoryId) || this.referenceId(coreItem.category) || this.referenceId(coreItem.category_id);
      if (!isObjectIdOrHexString(coreCategoryId)) throw new ConflictException('دسته‌بندی مرجع محصول در کاتالوگ دهات معتبر نیست.');
      const importedCategory = await this.importCoreCategory(request, coreCategoryId);
      await this.syncImportedRootQualityOptions(request, importedCategory, coreItem.qualityOptions ?? []);
      // Re-import repairs only central references; preserve the business's local
      // category, SKU, prices, and inventory assignments.
      const updates: Record<string, unknown> = {};
      if (String(existing.coreSku ?? '').trim().toUpperCase() !== canonicalCoreSku) updates.coreSku = canonicalCoreSku;
      if (String(existing.coreCategoryId ?? '').trim() !== coreCategoryId) updates.coreCategoryId = coreCategoryId;
      if (!String(existing.baseUnitCode ?? '').trim()) {
        const coreBaseUnitCode = this.normalizeBaseUnitCode(coreItem.baseUnitCode ?? 'kg');
        if (coreBaseUnitCode === 'kg') await this.ensureKilogramUnit(request);
        updates.baseUnitCode = coreBaseUnitCode;
      }
      if (Object.keys(updates).length) {
        updates.updatedAt = new Date();
        await products.updateOne({ _id: existing._id, coreProductId: id, source: 'core' }, { $set: updates }).exec();
      }
      return { ...existing, ...updates };
    }
    const item = await this.core.getCoreCatalogItem('products', id) as any;
    const coreCategoryId = this.referenceId(item.categoryId) || this.referenceId(item.category) || this.referenceId(item.category_id);
    if (!isObjectIdOrHexString(coreCategoryId)) {
      throw new BadRequestException('محصول مرکزی دسته‌بندی مرجع معتبر ندارد.');
    }
    const importedCoreCategory = await this.importCoreCategory(request, coreCategoryId);
    await this.syncImportedRootQualityOptions(request, importedCoreCategory, item.qualityOptions ?? []);
    let category: any;
    if (overrides.categoryId) {
      if (!isObjectIdOrHexString(overrides.categoryId)) {
        throw new BadRequestException('شناسه دسته‌بندی انتخاب‌شده معتبر نیست.');
      }
      const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
      category = await categories.findOne({
        _id: overrides.categoryId,
        isActive: true,
        archivedAt: null,
      }).lean().exec();
      if (!category) throw new BadRequestException('دسته‌بندی انتخاب‌شده در کاتالوگ کسب‌وکار معتبر نیست.');
    } else {
      const categoryCoreId = this.referenceId(item.categoryId)
        || this.referenceId(item.category)
        || this.referenceId(item.category_id);
      if (!isObjectIdOrHexString(categoryCoreId)) {
        throw new BadRequestException('محصول مرکزی دسته‌بندی معتبر ندارد؛ یک دسته‌بندی کسب‌وکار انتخاب کنید.');
      }
      try {
        category = await this.importCoreCategory(request, categoryCoreId);
      } catch (error) {
        const status = typeof error === 'object' && error !== null && 'getStatus' in error &&
          typeof (error as { getStatus?: unknown }).getStatus === 'function'
          ? (error as { getStatus(): number }).getStatus()
          : undefined;
        if (status === 400 || status === 403 || status === 404) {
          throw new BadRequestException('دسته‌بندی مرکزی این محصول در دهات موجود نیست یا قابل استفاده نیست؛ یک دسته‌بندی کسب‌وکار انتخاب کنید.');
        }
        throw error;
      }
    }
    let brandId: string | undefined;
    const brandCoreId = this.referenceId(item.brandId) || this.referenceId(item.brand);
    if (brandCoreId && isObjectIdOrHexString(brandCoreId)) {
      const brand = await this.importCoreBrand(request, brandCoreId);
      brandId = String(brand._id);
    }
    const settings = await request.tenantConnection.collection<TenantBusinessSettings>('business_settings').findOne({ _id: 'default' });
    const data: ProductDto = {
      name: overrides.name ?? item.name,
      categoryId: String(category._id),
      brandId: overrides.brandId ?? brandId,
      baseUnitCode: overrides.baseUnitCode ?? item.baseUnitCode ?? 'kg',
      secondaryUnitCode: overrides.secondaryUnitCode,
      secondaryToBaseNumerator: overrides.secondaryToBaseNumerator,
      secondaryToBaseDenominator: overrides.secondaryToBaseDenominator,
      barcode: overrides.barcode,
      description: overrides.description ?? item.description ?? item.shortDescription,
      imageUrl: overrides.imageUrl ?? item.imageUrl ?? item.thumbnailUrl,
      gallery: overrides.gallery ?? item.gallery ?? [],
      purchasePriceMinor: overrides.purchasePriceMinor ?? 0,
      prices: overrides.prices ?? [],
    };
    const result = await this.saveProduct(request, data, 'core', id, String(item.sku ?? ''), coreCategoryId);

    return { ...result.toObject(), importedFrom: 'دهات', currencyCode: settings?.currencyCode ?? 'IRR' };
  }

  async updateProduct(request: TenantRequest, id: string, input: Partial<ProductDto>, initializePriceOnly = false) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException('محصول پیدا نشد.');
    await this.ensureProductSkuMigration(request);
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const product = await products.findOne({ _id: id, archivedAt: null }).exec();
    if (!product) throw new NotFoundException('محصول پیدا نشد.');
    if (initializePriceOnly && (product.prices ?? []).length) {
      const current = product.prices[0];
      if (product.prices.length === 1 && current.tierCode === 'retail' &&
          Number(current.amountMinor) === input.prices?.[0]?.amountMinor &&
          !current.customerId && !current.warehouseId && !current.effectiveFrom && !current.effectiveTo &&
          !current.maxQuantity && !current.minQuantity) return product;
      throw new ConflictException('قیمت محصول قبلاً تعریف شده است. فهرست را تازه‌سازی کنید.');
    }
    if (input.categoryId && String(input.categoryId) !== String(product.categoryId)) {
      throw new BadRequestException('دسته‌بندی محصول پس از ایجاد قابل تغییر نیست تا شناسه اختصاصی آن معتبر بماند.');
    }
    const normalizedInput: Partial<ProductDto> = {
      ...input,
      baseUnitCode: this.normalizeBaseUnitCode(input.baseUnitCode ?? product.baseUnitCode),
    };
    if (normalizedInput.baseUnitCode === 'kg') await this.ensureKilogramUnit(request);
    if (input.secondaryUnitCode === null) {
      Object.assign(normalizedInput, { secondaryToBaseNumerator: null, secondaryToBaseDenominator: null });
    }
    const merged = { ...product.toObject(), ...normalizedInput };
    if (product.coreProductId) {
      if (merged.baseUnitCode !== product.baseUnitCode) throw new BadRequestException('واحد پایه کالای دارای سابقه باید پیش از تغییر با موجودی و اسناد قبلی تطبیق داده شود.');
      await this.applyCoreSalesUnits(request, String(product.coreProductId), merged.baseUnitCode, merged.secondaryUnitCode);
    }
    await this.validateProductReferences(request, merged, Boolean(product.coreProductId));
    if (normalizedInput.prices) {
      if (normalizedInput.prices.length > 100) throw new BadRequestException('حداکثر ۱۰۰ قاعده قیمت برای هر محصول مجاز است.');
      const keys = normalizedInput.prices.map(price => [price.tierCode, price.minQuantity ?? 0, price.maxQuantity ?? '', price.customerId ?? '', price.warehouseId ?? '', price.effectiveFrom ?? '', price.effectiveTo ?? ''].join('|'));
      if (new Set(keys).size !== keys.length) throw new BadRequestException('قاعده قیمت تکراری است.');
      for (const price of normalizedInput.prices) {
        if (price.maxQuantity != null && price.minQuantity != null && price.minQuantity > price.maxQuantity) throw new BadRequestException('حداقل مقدار بازه قیمت نمی‌تواند از حداکثر آن بیشتر باشد.');
        if (price.effectiveFrom && price.effectiveTo && new Date(price.effectiveFrom) >= new Date(price.effectiveTo)) throw new BadRequestException('بازه اعتبار قیمت محصول معتبر نیست.');
      }
    }
    const normalizedAttributes = normalizedInput.attributes === undefined
      ? undefined
      : await this.normalizeProductAttributes(request, normalizedInput.attributes);
    const previousPrices = (product.prices ?? []).map((price: any) => price.toObject ? price.toObject() : price);
    const pricesChanged = normalizedInput.prices !== undefined && JSON.stringify(previousPrices) !== JSON.stringify(normalizedInput.prices);
    const historyId = pricesChanged ? new Types.ObjectId() : null;
    if (historyId) await request.tenantConnection.collection('product_price_history').insertOne({
      _id: historyId,
      productId: product._id,
      previousPrices,
      nextPrices: normalizedInput.prices,
      currencyCode: product.currencyCode,
      changedBy: request.actor.id,
      status: 'pending',
      createdAt: new Date(),
    });
    const updatePayload = {
      ...normalizedInput,
      ...(input.imageUrl !== undefined && input.imageUrl !== product.imageUrl ? { thumbnailUrl: input.imageUrl || null } : {}),
      ...(normalizedAttributes !== undefined ? { attributes: normalizedAttributes } : {}),
    };
    product.set(Object.fromEntries(Object.entries(updatePayload).filter(([, value]) => value !== undefined)));
    try {
      const updated = await product.save();
      if (historyId) await request.tenantConnection.collection('product_price_history').updateOne(
        { _id: historyId, status: 'pending' },
        { $set: { status: 'applied', appliedAt: new Date(), nextPrices: updated.prices?.map((price: any) => price.toObject ? price.toObject() : price) } },
      );
      return updated;
    } catch (error) {
      if (historyId) await request.tenantConnection.collection('product_price_history').updateOne(
        { _id: historyId, status: 'pending' },
        { $set: { status: 'failed', failedAt: new Date(), error: error instanceof Error ? error.message.slice(0, 500) : 'Unknown error' } },
      );
      if (this.isDuplicateKey(error)) throw new ConflictException('SKU یا بارکد تکراری است.');
      throw error;
    }
  }

  async listProductPriceHistory(request: TenantRequest, id: string, page = 1, limit = 50) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException('محصول پیدا نشد.');
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const product = await products.findOne({ _id: id, archivedAt: null }).lean().exec();
    if (!product) throw new NotFoundException('محصول پیدا نشد.');
    const productCategories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const productCategory = await productCategories.findById(product.categoryId).lean().exec();
    if (productCategory) await this.assertProducerCategoryAllowed(request, productCategory);
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const collection = request.tenantConnection.collection<any>('product_price_history');
    const filter = { productId: new Types.ObjectId(id) };
    const [items, total] = await Promise.all([
      collection.find(filter).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).toArray(),
      collection.countDocuments(filter),
    ]);
    return { items, total, page: safePage, limit: safeLimit };
  }

  async archiveProduct(request: TenantRequest, id: string) {
    await this.ensureProductSkuMigration(request);
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const product = await products.findOne({ _id: id, archivedAt: null }).exec();
    if (!product) throw new NotFoundException('محصول پیدا نشد.');
    const productCategories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const productCategory = await productCategories.findById(product.categoryId).lean().exec();
    if (productCategory) await this.assertProducerCategoryAllowed(request, productCategory);
    const carts = request.tenantConnection.collection('carts');
    const invoices = request.tenantConnection.collection('invoices');
    const usedInCart = await carts.countDocuments({ 'items.productId': product._id, status: 'open' });
    if (usedInCart) throw new ConflictException('محصول در سبد خرید باز استفاده شده است.');
    if (await invoices.countDocuments({ 'items.productId': product._id, status: { $in: ['issued', 'partially_paid', 'paid', 'issuing'] } })) {
      product.isActive = false;
      product.archivedAt = new Date();
      await product.save();

      return { success: true, archived: true };
    }
    product.isActive = false;
    product.archivedAt = new Date();
    await product.save();

    return { success: true, archived: true };
  }

  private async saveProduct(
    request: TenantRequest,
    input: ProductDto,
    source: 'core' | 'custom',
    coreProductId?: string,
    coreSku?: string,
    coreCategoryId?: string,
  ) {
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const settings = await request.tenantConnection.collection<TenantBusinessSettings>('business_settings').findOne({ _id: 'default' });
    const normalizedInput: ProductDto = {
      ...input,
      baseUnitCode: this.normalizeBaseUnitCode(input.baseUnitCode),
    };
    if (normalizedInput.baseUnitCode === 'kg') await this.ensureKilogramUnit(request);
    if (coreProductId) await this.applyCoreSalesUnits(request, coreProductId, this.normalizeBaseUnitCode(normalizedInput.baseUnitCode), normalizedInput.secondaryUnitCode);
    await this.validateProductReferences(request, normalizedInput, Boolean(coreProductId));
    if (normalizedInput.prices) {
      if (normalizedInput.prices.length > 100) throw new BadRequestException('حداکثر ۱۰۰ قاعده قیمت برای هر محصول مجاز است.');
      const keys = normalizedInput.prices.map(price => [price.tierCode, price.minQuantity ?? 0, price.maxQuantity ?? '', price.customerId ?? '', price.warehouseId ?? '', price.effectiveFrom ?? '', price.effectiveTo ?? ''].join('|'));
      if (new Set(keys).size !== keys.length) throw new BadRequestException('قاعده قیمت تکراری است.');
      for (const price of normalizedInput.prices) {
        if (price.maxQuantity != null && price.minQuantity != null && price.minQuantity > price.maxQuantity) throw new BadRequestException('حداقل مقدار بازه قیمت نمی‌تواند از حداکثر آن بیشتر باشد.');
        if (price.effectiveFrom && price.effectiveTo && new Date(price.effectiveFrom) >= new Date(price.effectiveTo)) throw new BadRequestException('بازه اعتبار قیمت محصول معتبر نیست.');
      }
    }
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    await this.ensureProductSkuMigration(request);
    const selectedCategory = await categories.findOne({ _id: normalizedInput.categoryId, isActive: true, archivedAt: null }).lean().exec();
    if (!selectedCategory) throw new BadRequestException('دسته‌بندی محصول معتبر نیست.');
    if (Number(selectedCategory.level) !== 2) throw new BadRequestException('محصول باید به دسته‌بندی سطح دوم متصل شود؛ انتخاب دسته‌بندی ریشه مجاز نیست.');
    await this.assertProducerCategoryAllowed(request, selectedCategory);
    const codedCategory = await this.ensureCategoryCode(request, selectedCategory);
    const sku = await this.generateProductSku(request, codedCategory);
    const attributes = await this.normalizeProductAttributes(request, normalizedInput.attributes ?? []);
    const payload: Record<string, unknown> = {
      ...normalizedInput,
      sku,
      attributes: attributes ?? [],
      source,
      currencyCode: settings?.currencyCode ?? this.config.get<string>('BUSINESS_DEFAULT_CURRENCY', 'IRR'),
      prices: normalizedInput.prices ?? [],
      purchasePriceMinor: normalizedInput.purchasePriceMinor ?? 0,
    };
    if (coreProductId) {
      if (!coreCategoryId || !isObjectIdOrHexString(coreCategoryId)) {
        throw new BadRequestException('نگاشت دسته‌بندی مرجع برای محصول واردشده از دهات معتبر نیست.');
      }
      payload.coreProductId = coreProductId;
      payload.coreCategoryId = coreCategoryId;
      payload.coreSku = coreSku;
    }
    try {
      return await products.create(payload);
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('SKU، بارکد یا محصول مرکزی قبلاً ثبت شده است.');
      throw error;
    }
  }

  private referenceId(value: unknown): string {
    if (typeof value === 'string') return value.trim();
    if (!value || typeof value !== 'object') return '';
    const reference = value as Record<string, unknown>;
    const candidate = reference._id ?? reference.id ?? reference.$oid;
    if (typeof candidate === 'string') return candidate.trim();
    if (candidate && typeof candidate === 'object' && 'toHexString' in candidate &&
        typeof (candidate as { toHexString?: unknown }).toHexString === 'function') {
      return (candidate as { toHexString(): string }).toHexString();
    }
    if (candidate && typeof candidate === 'object' && 'toString' in candidate &&
        typeof (candidate as { toString?: unknown }).toString === 'function') {
      const result = String(candidate);
      if (result !== '[object Object]') return result;
    }
    if ('toHexString' in reference && typeof reference.toHexString === 'function') {
      return (reference.toHexString as () => string)();
    }
    const result = String(value);
    return result !== '[object Object]' ? result : '';
  }

  private normalizeBaseUnitCode(value?: unknown): string {
    return String(value ?? '').trim().toLowerCase() || 'kg';
  }

  private async ensureKilogramUnit(request: TenantRequest) {
    await request.tenantConnection.collection('units').updateOne(
      { code: 'kg' },
      {
        $set: { name: 'کیلوگرم', dimension: 'mass', isSystem: true, isActive: true },
        $setOnInsert: { code: 'kg', createdAt: new Date() },
      },
      { upsert: true },
    );
  }

  private async validateProductReferences(request: TenantRequest, input: any, coreLinked = false) {
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const brands = tenantModel<any>(request.tenantConnection, 'BusinessBrand', BusinessBrandSchema, 'business_brands');
    const category = await categories.findOne({ _id: input.categoryId, isActive: true, archivedAt: null }).lean().exec();
    if (!category) throw new BadRequestException('دسته‌بندی محصول معتبر نیست.');
    if (input.brandId) {
      const brand = await brands.findOne({ _id: input.brandId, isActive: true, archivedAt: null }).lean().exec();
      if (!brand) throw new BadRequestException('برند محصول معتبر نیست.');
    }
    const unitCodes = [input.baseUnitCode, input.secondaryUnitCode].filter(Boolean);
    const units = await request.tenantConnection.collection('units').find({ code: { $in: unitCodes }, isActive: true }).toArray();
    if (units.length !== unitCodes.length) throw new BadRequestException('واحد کالا معتبر نیست.');
    if (input.secondaryUnitCode) {
      if (input.secondaryUnitCode === input.baseUnitCode) throw new BadRequestException('واحد اصلی و واحد دوم باید متفاوت باشند.');
      const base = units.find(unit => unit.code === input.baseUnitCode);
      const secondary = units.find(unit => unit.code === input.secondaryUnitCode);
      if (!base || !secondary || (!coreLinked && !areUnitDimensionsCompatible(base.dimension, secondary.dimension))) {
        throw new BadRequestException('واحدهای انتخاب‌شده قابل تبدیل به یکدیگر نیستند. واحدهای هم‌بُعد یا واحد بسته‌بندی با نسبت مخصوص همان محصول قابل استفاده‌اند.');
      }
      if (!Number.isSafeInteger(input.secondaryToBaseNumerator) || input.secondaryToBaseNumerator < 1 ||
          !Number.isSafeInteger(input.secondaryToBaseDenominator) || input.secondaryToBaseDenominator < 1) {
        throw new BadRequestException('نسبت تبدیل واحد دوم معتبر نیست.');
      }
    }
  }


  private async nextSequence(request: TenantRequest, key: string, initialValue = 0): Promise<number> {
    const db = request.tenantConnection.db;
    if (!db) throw new Error('Tenant database is not connected.');
    const collection = db.collection<{ _id: string; value: number; updatedAt?: Date }>('business_sequences');
    await collection.updateOne({ _id: key }, { $max: { value: initialValue } }, { upsert: true });
    const result: any = await collection.findOneAndUpdate(
      { _id: key },
      { $inc: { value: 1 }, $set: { updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    const document = result && typeof result === 'object' && result.value && typeof result.value === 'object'
      ? result.value
      : result;
    const value = Number(document?.value);
    if (!Number.isSafeInteger(value) || value < 1) throw new BadRequestException('تولید شمارنده یکتا ناموفق بود.');
    return value;
  }

  private async getProducerCategoryScope(request: TenantRequest): Promise<{ allowedCoreCategoryIds: Set<string> } | null> {
    const actor = request.actor;
    if (actor.authMethod !== 'sso' || !actor.coreMemberId || !actor.coreOrganizationId) return null;
    const authorization = await this.core.getProducerAuthorization(actor.coreMemberId, actor.coreOrganizationId);
    if (!authorization.isProducer) return null;
    if (!authorization.approved || !authorization.productCategoryCodes.length) {
      throw new ForbiddenException('مجوز تولیدکنندگی یا دسته‌بندی‌های مجاز این سازمان تأیید نشده است.');
    }

    const firstPage = await this.core.listCoreCatalog('categories', 1, 100) as any;
    const coreCategories = [...(Array.isArray(firstPage?.items) ? firstPage.items : [])];
    const total = Number(firstPage?.total ?? coreCategories.length);
    const pageCount = Math.ceil(total / 100);
    for (let page = 2; page <= pageCount; page++) {
      const result = await this.core.listCoreCatalog('categories', page, 100) as any;
      if (Array.isArray(result?.items)) coreCategories.push(...result.items);
    }

    const allowedCodes = new Set(authorization.productCategoryCodes.map(code => String(code).toUpperCase()));
    const allowedRoots = new Set(coreCategories
      .filter((category: any) => allowedCodes.has(String(category.code ?? '').toUpperCase()))
      .map((category: any) => String(category._id)));
    if (!allowedRoots.size) {
      throw new ForbiddenException('دسته‌بندی‌های تأییدشده تولیدکننده در کاتالوگ مرکزی پیدا نشدند.');
    }
    const allowedCoreCategoryIds = new Set(coreCategories
      .filter((category: any) => allowedRoots.has(String(category._id)) ||
        (category.ancestorIds ?? []).some((id: unknown) => allowedRoots.has(String(id))))
      .map((category: any) => String(category._id)));
    return { allowedCoreCategoryIds };
  }

  private async assertProducerCategoryAllowed(request: TenantRequest, category: any) {
    const scope = await this.getProducerCategoryScope(request);
    if (!scope) return;
    if (category?.source !== 'core' || !category.coreId || !scope.allowedCoreCategoryIds.has(String(category.coreId))) {
      throw new ForbiddenException('ثبت یا ویرایش محصول فقط در دسته‌بندی‌های تأییدشده تولیدکننده مجاز است.');
    }
  }

  private async ensureProductSkuMigration(request: TenantRequest) {
    const db = request.tenantConnection.db;
    if (!db) throw new Error('Tenant database is not connected.');
    const migrations = db.collection<any>('business_migrations');
    const migrationId = 'product-sku-category-code-v2';
    if (await migrations.findOne({ _id: migrationId, completedAt: { $exists: true } })) return;

    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const rows = await products.find({ categoryId: { $exists: true, $ne: null } })
      .sort({ categoryId: 1, createdAt: 1, _id: 1 }).lean().exec();
    const groups = new Map<string, { categoryId: any; items: any[] }>();
    for (const product of rows) {
      const categoryId = String(product.categoryId);
      if (!groups.has(categoryId)) groups.set(categoryId, { categoryId: product.categoryId, items: [] });
      groups.get(categoryId)!.items.push(product);
    }

    for (const group of groups.values()) {
      const category = await categories.findById(group.categoryId).lean().exec();
      if (!category) continue;
      const codedCategory = await this.ensureCategoryCode(request, category);
      const code = String(codedCategory.code ?? '');
      if (!/^[A-Z]\d{2}$/.test(code)) throw new BadRequestException('کد سه‌کاراکتری دسته‌بندی برای مهاجرت شناسه محصولات معتبر نیست.');
      if (group.items.length > 999) {
        throw new ConflictException('تعداد محصولات این دسته‌بندی از ظرفیت شناسه سه‌رقمی بیشتر است؛ پیش از مهاجرت باید ظرفیت شناسه تعیین تکلیف شود.');
      }

      const skuPattern = new RegExp('^' + code + '(\\d{3})$');
      const used = new Set<number>();
      for (const product of group.items) {
        const match = String(product.sku ?? '').match(skuPattern);
        if (match) used.add(Number(match[1]));
      }
      let maxCounter = used.size ? Math.max(...used) : 0;

      for (const product of group.items) {
        if (skuPattern.test(String(product.sku ?? ''))) continue;
        let counter = 1;
        while (counter <= 999 && used.has(counter)) counter += 1;
        while (counter <= 999) {
          const candidate = code + String(counter).padStart(3, '0');
          const conflict = await products.exists({ sku: candidate, _id: { $ne: product._id } });
          if (!conflict) break;
          used.add(counter);
          counter += 1;
          while (counter <= 999 && used.has(counter)) counter += 1;
        }
        if (counter > 999) throw new ConflictException('ظرفیت شناسه محصولات این دسته‌بندی تکمیل شده است.');
        const sku = code + String(counter).padStart(3, '0');
        const result = await products.collection.updateOne(
          { _id: product._id, sku: product.sku },
          { $set: { sku, updatedAt: new Date() } },
        );
        if (result.modifiedCount !== 1) {
          const current = await products.findById(product._id).select('sku').lean().exec();
          if (String(current?.sku ?? '') !== sku) {
            throw new ConflictException('مهاجرت شناسه محصول هم‌زمان تغییر کرده است؛ دوباره تلاش کنید.');
          }
        }
        used.add(counter);
        maxCounter = Math.max(maxCounter, counter);
      }
      await this.nextSequence(request, 'product:' + String(group.categoryId), maxCounter);
    }

    await migrations.updateOne(
      { _id: migrationId },
      { $set: { version: 2, completedAt: new Date() } },
      { upsert: true },
    );
  }

  private async ensureCategoryCode(request: TenantRequest, category: any) {
    if (/^[A-Z]\d{2}$/.test(String(category.code ?? ''))) return category;
    const categories = tenantModel<any>(request.tenantConnection, 'BusinessCategory', BusinessCategorySchema, 'business_categories');
    const last = await categories.findOne({ code: /^[A-Z]\d{2}$/ }).sort({ code: -1 }).lean().exec();
    const lastCode = String(last?.code ?? '');
    const lastSequence = /^[A-Z]\d{2}$/.test(lastCode)
      ? (lastCode.charCodeAt(0) - 64) * 99 + Number(lastCode.slice(1))
      : 0;
    const next = await this.nextSequence(request, 'category-code', lastSequence);
    if (next > 26 * 99) throw new BadRequestException('ظرفیت کدهای سه‌کاراکتری دسته‌بندی تکمیل شده است.');
    const letter = String.fromCharCode(65 + Math.floor((next - 1) / 99));
    const suffix = String(((next - 1) % 99) + 1).padStart(2, '0');
    const code = letter + suffix;
    await categories.collection.updateOne(
      { _id: category._id, $or: [{ code: { $exists: false } }, { code: null }, { code: /^\d{2}$/ }] },
      { $set: { code, updatedAt: new Date() } },
    );
    const updated = await categories.findById(category._id).lean().exec();
    if (!updated?.code || !/^[A-Z]\d{2}$/.test(String(updated.code))) {
      throw new ConflictException('تخصیص کد یکتای دسته‌بندی هم‌زمان انجام شده است؛ دوباره تلاش کنید.');
    }
    return updated;
  }

  private async generateProductSku(request: TenantRequest, category: any): Promise<string> {
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const code = String(category.code ?? '');
    if (!/^[A-Z]\d{2}$/.test(code)) throw new BadRequestException('کد سه‌کاراکتری دسته‌بندی محصول معتبر نیست.');
    const pattern = new RegExp('^' + code + '\\d{3}$');
    const last = await products.findOne({ categoryId: category._id, sku: pattern }).sort({ sku: -1 }).lean().exec();
    const key = 'product:' + String(category._id);
    let next = await this.nextSequence(request, key, Number(String(last?.sku ?? '').slice(code.length)) || 0);
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      if (next > 999) throw new BadRequestException('ظرفیت شمارنده سه‌رقمی محصولات این دسته‌بندی تکمیل شده است.');
      const sku = code + String(next).padStart(3, '0');
      if (!await products.exists({ sku })) return sku;
      next = await this.nextSequence(request, key, next);
    }
    throw new ConflictException('تولید شناسه یکتای محصول ناموفق بود.');
  }

  private isDuplicateKey(error: unknown) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
  }
}
