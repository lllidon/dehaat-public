"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CatalogService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const node_crypto_1 = require("node:crypto");
const mongoose_1 = require("mongoose");
const tenant_model_1 = require("../../common/tenant-model");
const core_integration_service_1 = require("../core-integration/core-integration.service");
const catalog_schemas_1 = require("./catalog.schemas");
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tiers = ['retail', 'wholesale', 'contract'];
const packageConvertibleDimensions = ['count', 'mass', 'volume', 'length', 'area'];
const areUnitDimensionsCompatible = (baseDimension, secondaryDimension) => baseDimension === secondaryDimension ||
    (baseDimension === 'package' && packageConvertibleDimensions.includes(secondaryDimension)) ||
    (secondaryDimension === 'package' && packageConvertibleDimensions.includes(baseDimension));
let CatalogService = class CatalogService {
    core;
    config;
    constructor(core, config) {
        this.core = core;
        this.config = config;
    }
    async setCatalogActive(request, type, id, active) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id) || typeof active !== 'boolean')
            throw new common_1.BadRequestException('درخواست معتبر نیست.');
        const model = type === 'products'
            ? (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products')
            : (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const item = await model.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: { isActive: active, updatedAt: new Date() } }, { new: true }).exec();
        if (!item)
            throw new common_1.NotFoundException('رکورد پیدا نشد.');
        return { success: true, isActive: item.isActive };
    }
    async listCore(collection, page = 1, limit = 25, search) {
        if (!['products', 'categories', 'brands'].includes(collection))
            throw new common_1.BadRequestException('نوع کاتالوگ معتبر نیست.');
        return this.core.listCoreCatalog(collection, Math.max(1, page), Math.min(100, Math.max(1, limit)), search);
    }
    async listCategories(request, page = 1, limit = 100, search) {
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const safeLimit = Math.min(100, Math.max(1, limit));
        const pattern = search?.trim() ? new RegExp(escapeRegex(search.trim()), 'iu') : undefined;
        const filter = { archivedAt: null, ...(pattern && { name: pattern }) };
        const [items, total] = await Promise.all([
            categories.find(filter).sort({ level: 1, name: 1 }).skip((Math.max(1, page) - 1) * safeLimit).limit(safeLimit).lean().exec(),
            categories.countDocuments(filter).exec(),
        ]);
        const codedItems = await Promise.all(items.map((item) => this.ensureCategoryCode(request, item)));
        return { items: codedItems, total, page: Math.max(1, page), limit: safeLimit };
    }
    async createCategory(request, input) {
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        let parent = null;
        if (input.parentId) {
            parent = await categories.findOne({ _id: input.parentId, archivedAt: null, isActive: true }).lean().exec();
            if (!parent)
                throw new common_1.BadRequestException('دسته‌بندی والد پیدا نشد.');
            if (parent.parentId || Number(parent.level) !== 1)
                throw new common_1.BadRequestException('فقط دسته‌بندی ریشه می‌تواند والد باشد.');
        }
        const level = parent ? Number(parent.level) + 1 : 1;
        if (level > 2)
            throw new common_1.BadRequestException('دسته‌بندی حداکثر دو سطح دارد.');
        try {
            const created = await categories.create({ ...input, source: 'custom', parentId: parent?._id ?? null, level });
            return this.ensureCategoryCode(request, created.toObject());
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('نامک این دسته‌بندی قبلاً استفاده شده است.');
            throw error;
        }
    }
    async importCoreCategory(request, id, depth = 0) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id) || depth > 1)
            throw new common_1.BadRequestException('شناسه یا عمق دسته‌بندی معتبر نیست.');
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const existing = await categories.findOne({ coreId: id }).lean().exec();
        if (existing)
            return this.ensureCategoryCode(request, existing);
        const item = await this.core.getCoreCatalogItem('categories', id);
        let parentId = null;
        if (item.parentId) {
            const parent = await this.importCoreCategory(request, String(item.parentId), depth + 1);
            if (parent.parentId || Number(parent.level) !== 1)
                throw new common_1.BadRequestException('دسته‌بندی حداکثر دو سطح دارد.');
            parentId = parent._id;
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
                isActive: true,
            });
            return this.ensureCategoryCode(request, created.toObject());
        }
        catch (error) {
            if (this.isDuplicateKey(error)) {
                const duplicate = await categories.findOne({ coreId: id }).lean().exec();
                if (duplicate)
                    return this.ensureCategoryCode(request, duplicate);
                throw new common_1.ConflictException('نامک دسته‌بندی مرکزی با یک رکورد محلی تداخل دارد.');
            }
            throw error;
        }
    }
    async updateCategory(request, id, input) {
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const category = await categories.findOne({ _id: id, archivedAt: null }).exec();
        if (!category)
            throw new common_1.NotFoundException('دسته‌بندی پیدا نشد.');
        if (category.source === 'core')
            throw new common_1.ConflictException('دسته‌بندی مرکزی دهات فقط از هسته به‌روزرسانی می‌شود.');
        if (input.parentId !== undefined) {
            const currentParent = category.parentId ? String(category.parentId) : '';
            const nextParent = input.parentId || '';
            if (currentParent !== nextParent) {
                if (nextParent) {
                    if (!(0, mongoose_1.isObjectIdOrHexString)(nextParent) || nextParent === String(category._id))
                        throw new common_1.BadRequestException('والد معتبر نیست.');
                    const parent = await categories.findOne({ _id: nextParent, parentId: null, isActive: true, archivedAt: null }).lean().exec();
                    if (!parent || Number(parent.level) !== 1)
                        throw new common_1.BadRequestException('فقط دسته‌بندی ریشه می‌تواند والد باشد.');
                    if (await categories.exists({ parentId: category._id, archivedAt: null }))
                        throw new common_1.BadRequestException('دسته دارای زیرمجموعه نمی‌تواند فرزند شود.');
                    category.parentId = parent._id;
                    category.level = 2;
                }
                else {
                    category.parentId = null;
                    category.level = 1;
                }
            }
        }
        category.set(Object.fromEntries(Object.entries(input).filter(([key, value]) => key !== 'parentId' && value !== undefined)));
        try {
            return await category.save();
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('نامک دسته‌بندی تکراری است.');
            throw error;
        }
    }
    async archiveCategory(request, id) {
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const category = await categories.findOne({ _id: id, archivedAt: null }).exec();
        if (!category)
            throw new common_1.NotFoundException('دسته‌بندی پیدا نشد.');
        if (await categories.exists({ parentId: category._id, archivedAt: null }))
            throw new common_1.ConflictException('ابتدا زیر‌دسته‌ها را غیرفعال کنید.');
        if (await products.exists({ categoryId: category._id, archivedAt: null }))
            throw new common_1.ConflictException('این دسته‌بندی به محصول متصل است.');
        category.isActive = false;
        category.archivedAt = new Date();
        await category.save();
        return { success: true };
    }
    async listAttributes(request) {
        const attributes = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProductAttribute', catalog_schemas_1.BusinessProductAttributeSchema, 'product_attribute_definitions');
        return attributes.find({ archivedAt: null }).sort({ sort: 1, name: 1 }).lean().exec();
    }
    async createAttribute(request, input) {
        const attributes = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProductAttribute', catalog_schemas_1.BusinessProductAttributeSchema, 'product_attribute_definitions');
        this.assertAttributeDefinition(input);
        const code = 'attr_' + (0, node_crypto_1.randomUUID)().replace(/-/g, '').slice(0, 12);
        return attributes.create({ ...input, code, options: input.options ?? [], isSystem: false, isActive: true });
    }
    async updateAttribute(request, id, input) {
        const attributes = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProductAttribute', catalog_schemas_1.BusinessProductAttributeSchema, 'product_attribute_definitions');
        const attribute = await attributes.findOne({ _id: id, archivedAt: null }).exec();
        if (!attribute)
            throw new common_1.NotFoundException('ویژگی محصول پیدا نشد.');
        const merged = { ...attribute.toObject(), ...input };
        this.assertAttributeDefinition(merged);
        attribute.set(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
        try {
            return await attribute.save();
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('کد ویژگی تکراری است.');
            throw error;
        }
    }
    async archiveAttribute(request, id) {
        const attributes = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProductAttribute', catalog_schemas_1.BusinessProductAttributeSchema, 'product_attribute_definitions');
        const attribute = await attributes.findOne({ _id: id, archivedAt: null }).exec();
        if (!attribute)
            throw new common_1.NotFoundException('ویژگی محصول پیدا نشد.');
        attribute.isActive = false;
        attribute.archivedAt = new Date();
        await attribute.save();
        return { success: true };
    }
    assertAttributeDefinition(input) {
        if (input.type === 'select' && (!Array.isArray(input.options) || !input.options.length)) {
            throw new common_1.BadRequestException('برای ویژگی از نوع انتخابی حداقل یک گزینه تعریف کنید.');
        }
        if (input.type !== 'select' && Array.isArray(input.options) && input.options.length) {
            throw new common_1.BadRequestException('گزینه‌ها فقط برای ویژگی از نوع انتخابی قابل تعریف هستند.');
        }
        if (Array.isArray(input.options)) {
            const normalized = input.options.map((value) => String(value).trim()).filter(Boolean);
            if (normalized.length !== input.options.length || new Set(normalized).size !== normalized.length) {
                throw new common_1.BadRequestException('گزینه‌های ویژگی نباید خالی یا تکراری باشند.');
            }
            input.options = normalized;
        }
    }
    async normalizeProductAttributes(request, values) {
        if (values === undefined)
            return undefined;
        if (!Array.isArray(values) || values.length > 50)
            throw new common_1.BadRequestException('حداکثر ۵۰ ویژگی برای هر محصول مجاز است.');
        const attributes = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProductAttribute', catalog_schemas_1.BusinessProductAttributeSchema, 'product_attribute_definitions');
        const definitions = await attributes.find({ isActive: true, archivedAt: null }).lean().exec();
        const byCode = new Map(definitions.map((item) => [item.code, item]));
        const seen = new Set();
        const normalized = [];
        for (const entry of values) {
            const code = String(entry?.code ?? '');
            if (seen.has(code))
                throw new common_1.BadRequestException('یک ویژگی در مشخصات محصول تکرار شده است.');
            seen.add(code);
            const definition = byCode.get(code);
            if (!definition)
                throw new common_1.BadRequestException('یکی از ویژگی‌های انتخاب‌شده معتبر یا فعال نیست.');
            const value = entry?.value;
            if (value === undefined || value === null || value === '')
                continue;
            if (definition.type === 'text' && (typeof value !== 'string' || value.length > 500)) {
                throw new common_1.BadRequestException('مقدار ویژگی «' + definition.name + '» باید متن حداکثر ۵۰۰ کاراکتری باشد.');
            }
            if (definition.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
                throw new common_1.BadRequestException('مقدار ویژگی «' + definition.name + '» باید عدد معتبر باشد.');
            }
            if (definition.type === 'select' && (typeof value !== 'string' || !(definition.options ?? []).includes(value))) {
                throw new common_1.BadRequestException('مقدار ویژگی «' + definition.name + '» باید از گزینه‌های تعریف‌شده انتخاب شود.');
            }
            if (definition.type === 'boolean' && typeof value !== 'boolean') {
                throw new common_1.BadRequestException('مقدار ویژگی «' + definition.name + '» باید روشن یا خاموش باشد.');
            }
            normalized.push({ code, name: definition.name, type: definition.type, value, unit: definition.unit });
        }
        for (const definition of definitions) {
            if (definition.isRequired && !normalized.some(item => item.code === definition.code)) {
                throw new common_1.BadRequestException('تکمیل ویژگی «' + definition.name + '» الزامی است.');
            }
        }
        return normalized;
    }
    async listBrands(request, page = 1, limit = 100, search) {
        const brands = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessBrand', catalog_schemas_1.BusinessBrandSchema, 'business_brands');
        const safeLimit = Math.min(100, Math.max(1, limit));
        const pattern = search?.trim() ? new RegExp(escapeRegex(search.trim()), 'iu') : undefined;
        const filter = { archivedAt: null, ...(pattern && { name: pattern }) };
        const [items, total] = await Promise.all([
            brands.find(filter).sort({ name: 1 }).skip((Math.max(1, page) - 1) * safeLimit).limit(safeLimit).lean().exec(),
            brands.countDocuments(filter).exec(),
        ]);
        return { items, total, page: Math.max(1, page), limit: safeLimit };
    }
    async createBrand(request, input) {
        const brands = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessBrand', catalog_schemas_1.BusinessBrandSchema, 'business_brands');
        try {
            return await brands.create({ ...input, source: 'custom' });
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('نامک برند تکراری است.');
            throw error;
        }
    }
    async importCoreBrand(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.BadRequestException('شناسه برند معتبر نیست.');
        const brands = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessBrand', catalog_schemas_1.BusinessBrandSchema, 'business_brands');
        const existing = await brands.findOne({ coreId: id }).lean().exec();
        if (existing)
            return existing;
        const item = await this.core.getCoreCatalogItem('brands', id);
        try {
            return await brands.create({
                source: 'core', coreId: id, name: item.name, slug: item.slug,
                imageUrl: item.imageUrl, thumbnailUrl: item.thumbnailUrl,
                description: item.description, isActive: true,
            });
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('نامک برند مرکزی با یک برند محلی تداخل دارد.');
            throw error;
        }
    }
    async updateBrand(request, id, input) {
        const brands = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessBrand', catalog_schemas_1.BusinessBrandSchema, 'business_brands');
        const brand = await brands.findOne({ _id: id, archivedAt: null }).exec();
        if (!brand)
            throw new common_1.NotFoundException('برند پیدا نشد.');
        if (brand.source === 'core')
            throw new common_1.ConflictException('برند مرکزی دهات فقط از هسته به‌روزرسانی می‌شود.');
        brand.set(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
        try {
            return await brand.save();
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('نامک برند تکراری است.');
            throw error;
        }
    }
    async archiveBrand(request, id) {
        const brands = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessBrand', catalog_schemas_1.BusinessBrandSchema, 'business_brands');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const brand = await brands.findOne({ _id: id, archivedAt: null }).exec();
        if (!brand)
            throw new common_1.NotFoundException('برند پیدا نشد.');
        if (await products.exists({ brandId: brand._id, archivedAt: null }))
            throw new common_1.ConflictException('این برند به محصول متصل است.');
        brand.isActive = false;
        brand.archivedAt = new Date();
        await brand.save();
        return { success: true };
    }
    async listProducts(request, page = 1, limit = 25, search, categoryId, brandId, includeInactive = false) {
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessBrand', catalog_schemas_1.BusinessBrandSchema, 'business_brands');
        await this.ensureKilogramUnit(request);
        await products.updateMany({ baseUnitCode: { $in: ['', null] } }, { $set: { baseUnitCode: 'kg', updatedAt: new Date() } }).exec();
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const pattern = search?.trim() ? new RegExp(escapeRegex(search.trim()), 'iu') : undefined;
        let categoryFilter = {};
        if (categoryId) {
            if (!(0, mongoose_1.isObjectIdOrHexString)(categoryId))
                throw new common_1.BadRequestException('دسته‌بندی معتبر نیست.');
            const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
            const children = await categories.find({ parentId: categoryId, archivedAt: null }).select('_id').lean().exec();
            categoryFilter = { categoryId: { $in: [new mongoose_1.Types.ObjectId(categoryId), ...children.map((c) => c._id)] } };
        }
        const filter = {
            archivedAt: null,
            ...(includeInactive ? {} : { isActive: true }),
            ...categoryFilter,
            ...(brandId && { brandId }),
            ...(pattern && { $or: [{ name: pattern }, { sku: pattern }, { barcode: pattern }] }),
        };
        const [items, total] = await Promise.all([
            products.find(filter).populate('categoryId', 'name slug source').populate('brandId', 'name slug source')
                .sort({ name: 1, _id: 1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
            products.countDocuments(filter).exec(),
        ]);
        return { items, total, page: safePage, limit: safeLimit };
    }
    async createProduct(request, input) {
        return this.saveProduct(request, input, 'custom');
    }
    async coreProductSalesUnits(id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.BadRequestException('شناسه محصول دهات معتبر نیست.');
        const product = await this.core.getCoreCatalogItem('products', id);
        return {
            baseUnitCode: product.baseUnitCode,
            baseSalesUnit: product.baseSalesUnit ?? null,
            salesUnits: Array.isArray(product.salesUnits) ? product.salesUnits : [],
        };
    }
    async applyCoreSalesUnits(request, coreId, baseCode, secondaryCode) {
        const policy = await this.coreProductSalesUnits(coreId);
        if (baseCode !== policy.baseUnitCode)
            throw new common_1.BadRequestException('واحد پایه این کالا باید مطابق کاتالوگ دهات باشد.');
        const secondary = secondaryCode ? policy.salesUnits.find(unit => unit.code === secondaryCode) : undefined;
        if (secondaryCode && !secondary)
            throw new common_1.BadRequestException('واحد فرعی در فهرست مجاز محصول دهات نیست.');
        const units = [policy.baseSalesUnit, secondary].filter(unit => unit != null);
        for (const unit of units) {
            const dimension = 'conversionMode' in unit && unit.conversionMode === 'seller' ? 'package' : unit.dimension;
            await request.tenantConnection.collection('units').updateOne({ code: unit.code }, {
                $setOnInsert: { code: unit.code, name: unit.label, symbol: unit.symbol, dimension, isSystem: true, isActive: true, createdAt: new Date() },
            }, { upsert: true });
        }
    }
    async matchCoreProduct(request, id, coreId, qualityCode) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id) || !(0, mongoose_1.isObjectIdOrHexString)(coreId)) {
            throw new common_1.BadRequestException('شناسه محصول کسب‌وکار یا دهات معتبر نیست.');
        }
        if (!['1', '2', '3', '4'].includes(String(qualityCode))) {
            throw new common_1.BadRequestException('کیفیت محصول دهات باید عالی، خوب، متوسط یا مخصوص آبگیری باشد.');
        }
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const product = await products.findOne({ _id: id, archivedAt: null }).exec();
        if (!product)
            throw new common_1.NotFoundException('محصول کسب‌وکار پیدا نشد.');
        if (product.coreProductId && String(product.coreProductId) !== coreId) {
            throw new common_1.ConflictException('این محصول قبلاً با محصول دیگری در دهات تطابق داده شده است.');
        }
        const duplicate = await products.findOne({ coreProductId: coreId, coreQualityCode: qualityCode, _id: { $ne: product._id } }).lean().exec();
        if (duplicate)
            throw new common_1.ConflictException('این کیفیت محصول دهات قبلاً با محصول دیگری تطابق داده شده است.');
        const coreProduct = await this.core.getCoreCatalogItem('products', coreId);
        if (!coreProduct)
            throw new common_1.NotFoundException('محصول دهات پیدا نشد.');
        await this.applyCoreSalesUnits(request, coreId, product.baseUnitCode, product.secondaryUnitCode);
        const indexes = await products.collection.indexes();
        if (indexes.some((index) => index.name === 'coreProductId_1')) {
            await products.collection.dropIndex('coreProductId_1');
        }
        await products.collection.createIndex({ coreProductId: 1, coreQualityCode: 1 }, { name: 'coreProductId_1_coreQualityCode_1', unique: true,
            partialFilterExpression: { coreProductId: { $type: 'string' }, coreQualityCode: { $type: 'string' } } });
        product.coreProductId = coreId;
        product.coreQualityCode = qualityCode;
        product.coreSku = String(coreProduct.sku ?? '');
        try {
            return await product.save();
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('این محصول دهات قبلاً تطابق داده شده است.');
            throw error;
        }
    }
    async importCoreProduct(request, id, overrides = {}) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.BadRequestException('شناسه محصول دهات معتبر نیست.');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const existing = await products.findOne({ coreProductId: id }).lean().exec();
        if (existing)
            return existing;
        const item = await this.core.getCoreCatalogItem('products', id);
        let category;
        if (overrides.categoryId) {
            if (!(0, mongoose_1.isObjectIdOrHexString)(overrides.categoryId)) {
                throw new common_1.BadRequestException('شناسه دسته‌بندی انتخاب‌شده معتبر نیست.');
            }
            const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
            category = await categories.findOne({
                _id: overrides.categoryId,
                isActive: true,
                archivedAt: null,
            }).lean().exec();
            if (!category)
                throw new common_1.BadRequestException('دسته‌بندی انتخاب‌شده در کاتالوگ کسب‌وکار معتبر نیست.');
        }
        else {
            const categoryCoreId = this.referenceId(item.categoryId)
                || this.referenceId(item.category)
                || this.referenceId(item.category_id);
            if (!(0, mongoose_1.isObjectIdOrHexString)(categoryCoreId)) {
                throw new common_1.BadRequestException('محصول مرکزی دسته‌بندی معتبر ندارد؛ یک دسته‌بندی کسب‌وکار انتخاب کنید.');
            }
            try {
                category = await this.importCoreCategory(request, categoryCoreId);
            }
            catch (error) {
                const status = typeof error === 'object' && error !== null && 'getStatus' in error &&
                    typeof error.getStatus === 'function'
                    ? error.getStatus()
                    : undefined;
                if (status === 400 || status === 403 || status === 404) {
                    throw new common_1.BadRequestException('دسته‌بندی مرکزی این محصول در دهات موجود نیست یا قابل استفاده نیست؛ یک دسته‌بندی کسب‌وکار انتخاب کنید.');
                }
                throw error;
            }
        }
        let brandId;
        const brandCoreId = this.referenceId(item.brandId) || this.referenceId(item.brand);
        if (brandCoreId && (0, mongoose_1.isObjectIdOrHexString)(brandCoreId)) {
            const brand = await this.importCoreBrand(request, brandCoreId);
            brandId = String(brand._id);
        }
        const settings = await request.tenantConnection.collection('business_settings').findOne({ _id: 'default' });
        const data = {
            name: overrides.name ?? item.name,
            categoryId: String(category._id),
            brandId: overrides.brandId ?? brandId,
            baseUnitCode: item.baseUnitCode,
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
        const result = await this.saveProduct(request, data, 'core', id, String(item.sku ?? ''));
        return { ...result.toObject(), importedFrom: 'دهات', currencyCode: settings?.currencyCode ?? 'IRR' };
    }
    async updateProduct(request, id, input, initializePriceOnly = false) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const product = await products.findOne({ _id: id, archivedAt: null }).exec();
        if (!product)
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        if (initializePriceOnly && (product.prices ?? []).length) {
            const current = product.prices[0];
            if (product.prices.length === 1 && current.tierCode === 'retail' &&
                Number(current.amountMinor) === input.prices?.[0]?.amountMinor &&
                !current.customerId && !current.warehouseId && !current.effectiveFrom && !current.effectiveTo &&
                !current.maxQuantity && !current.minQuantity)
                return product;
            throw new common_1.ConflictException('قیمت محصول قبلاً تعریف شده است. فهرست را تازه‌سازی کنید.');
        }
        if (input.categoryId && String(input.categoryId) !== String(product.categoryId)) {
            throw new common_1.BadRequestException('دسته‌بندی محصول پس از ایجاد قابل تغییر نیست تا شناسه اختصاصی آن معتبر بماند.');
        }
        const normalizedInput = {
            ...input,
            baseUnitCode: this.normalizeBaseUnitCode(input.baseUnitCode ?? product.baseUnitCode),
        };
        if (normalizedInput.baseUnitCode === 'kg')
            await this.ensureKilogramUnit(request);
        if (input.secondaryUnitCode === null) {
            Object.assign(normalizedInput, { secondaryToBaseNumerator: null, secondaryToBaseDenominator: null });
        }
        const merged = { ...product.toObject(), ...normalizedInput };
        if (product.coreProductId) {
            if (merged.baseUnitCode !== product.baseUnitCode)
                throw new common_1.BadRequestException('واحد پایه کالای دارای سابقه باید پیش از تغییر با موجودی و اسناد قبلی تطبیق داده شود.');
            await this.applyCoreSalesUnits(request, String(product.coreProductId), merged.baseUnitCode, merged.secondaryUnitCode);
        }
        await this.validateProductReferences(request, merged, Boolean(product.coreProductId));
        if (normalizedInput.prices) {
            if (normalizedInput.prices.length > 100)
                throw new common_1.BadRequestException('حداکثر ۱۰۰ قاعده قیمت برای هر محصول مجاز است.');
            const keys = normalizedInput.prices.map(price => [price.tierCode, price.minQuantity ?? 0, price.maxQuantity ?? '', price.customerId ?? '', price.warehouseId ?? '', price.effectiveFrom ?? '', price.effectiveTo ?? ''].join('|'));
            if (new Set(keys).size !== keys.length)
                throw new common_1.BadRequestException('قاعده قیمت تکراری است.');
            for (const price of normalizedInput.prices) {
                if (price.maxQuantity != null && price.minQuantity != null && price.minQuantity > price.maxQuantity)
                    throw new common_1.BadRequestException('حداقل مقدار بازه قیمت نمی‌تواند از حداکثر آن بیشتر باشد.');
                if (price.effectiveFrom && price.effectiveTo && new Date(price.effectiveFrom) >= new Date(price.effectiveTo))
                    throw new common_1.BadRequestException('بازه اعتبار قیمت محصول معتبر نیست.');
            }
        }
        const normalizedAttributes = normalizedInput.attributes === undefined
            ? undefined
            : await this.normalizeProductAttributes(request, normalizedInput.attributes);
        const previousPrices = (product.prices ?? []).map((price) => price.toObject ? price.toObject() : price);
        const pricesChanged = normalizedInput.prices !== undefined && JSON.stringify(previousPrices) !== JSON.stringify(normalizedInput.prices);
        const historyId = pricesChanged ? new mongoose_1.Types.ObjectId() : null;
        if (historyId)
            await request.tenantConnection.collection('product_price_history').insertOne({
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
            if (historyId)
                await request.tenantConnection.collection('product_price_history').updateOne({ _id: historyId, status: 'pending' }, { $set: { status: 'applied', appliedAt: new Date(), nextPrices: updated.prices?.map((price) => price.toObject ? price.toObject() : price) } });
            return updated;
        }
        catch (error) {
            if (historyId)
                await request.tenantConnection.collection('product_price_history').updateOne({ _id: historyId, status: 'pending' }, { $set: { status: 'failed', failedAt: new Date(), error: error instanceof Error ? error.message.slice(0, 500) : 'Unknown error' } });
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('SKU یا بارکد تکراری است.');
            throw error;
        }
    }
    async listProductPriceHistory(request, id, page = 1, limit = 50) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        if (!await products.exists({ _id: id }))
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const collection = request.tenantConnection.collection('product_price_history');
        const filter = { productId: new mongoose_1.Types.ObjectId(id) };
        const [items, total] = await Promise.all([
            collection.find(filter).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).toArray(),
            collection.countDocuments(filter),
        ]);
        return { items, total, page: safePage, limit: safeLimit };
    }
    async archiveProduct(request, id) {
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const product = await products.findOne({ _id: id, archivedAt: null }).exec();
        if (!product)
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        const carts = request.tenantConnection.collection('carts');
        const invoices = request.tenantConnection.collection('invoices');
        const usedInCart = await carts.countDocuments({ 'items.productId': product._id, status: 'open' });
        if (usedInCart)
            throw new common_1.ConflictException('محصول در سبد خرید باز استفاده شده است.');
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
    async saveProduct(request, input, source, coreProductId, coreSku) {
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const settings = await request.tenantConnection.collection('business_settings').findOne({ _id: 'default' });
        const normalizedInput = {
            ...input,
            baseUnitCode: this.normalizeBaseUnitCode(input.baseUnitCode),
        };
        if (normalizedInput.baseUnitCode === 'kg')
            await this.ensureKilogramUnit(request);
        if (coreProductId)
            await this.applyCoreSalesUnits(request, coreProductId, this.normalizeBaseUnitCode(normalizedInput.baseUnitCode), normalizedInput.secondaryUnitCode);
        await this.validateProductReferences(request, normalizedInput, Boolean(coreProductId));
        if (normalizedInput.prices) {
            if (normalizedInput.prices.length > 100)
                throw new common_1.BadRequestException('حداکثر ۱۰۰ قاعده قیمت برای هر محصول مجاز است.');
            const keys = normalizedInput.prices.map(price => [price.tierCode, price.minQuantity ?? 0, price.maxQuantity ?? '', price.customerId ?? '', price.warehouseId ?? '', price.effectiveFrom ?? '', price.effectiveTo ?? ''].join('|'));
            if (new Set(keys).size !== keys.length)
                throw new common_1.BadRequestException('قاعده قیمت تکراری است.');
            for (const price of normalizedInput.prices) {
                if (price.maxQuantity != null && price.minQuantity != null && price.minQuantity > price.maxQuantity)
                    throw new common_1.BadRequestException('حداقل مقدار بازه قیمت نمی‌تواند از حداکثر آن بیشتر باشد.');
                if (price.effectiveFrom && price.effectiveTo && new Date(price.effectiveFrom) >= new Date(price.effectiveTo))
                    throw new common_1.BadRequestException('بازه اعتبار قیمت محصول معتبر نیست.');
            }
        }
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const selectedCategory = await categories.findOne({ _id: normalizedInput.categoryId, isActive: true, archivedAt: null }).lean().exec();
        if (!selectedCategory)
            throw new common_1.BadRequestException('دسته‌بندی محصول معتبر نیست.');
        const codedCategory = await this.ensureCategoryCode(request, selectedCategory);
        const sku = await this.generateProductSku(request, codedCategory);
        const attributes = await this.normalizeProductAttributes(request, normalizedInput.attributes ?? []);
        const payload = {
            ...normalizedInput,
            sku,
            attributes: attributes ?? [],
            source,
            currencyCode: settings?.currencyCode ?? this.config.get('BUSINESS_DEFAULT_CURRENCY', 'IRR'),
            prices: normalizedInput.prices ?? [],
            purchasePriceMinor: normalizedInput.purchasePriceMinor ?? 0,
        };
        if (coreProductId) {
            payload.coreProductId = coreProductId;
            payload.coreSku = coreSku;
        }
        try {
            return await products.create(payload);
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('SKU، بارکد یا محصول مرکزی قبلاً ثبت شده است.');
            throw error;
        }
    }
    referenceId(value) {
        if (typeof value === 'string')
            return value.trim();
        if (!value || typeof value !== 'object')
            return '';
        const reference = value;
        const candidate = reference._id ?? reference.id ?? reference.$oid;
        if (typeof candidate === 'string')
            return candidate.trim();
        if (candidate && typeof candidate === 'object' && 'toHexString' in candidate &&
            typeof candidate.toHexString === 'function') {
            return candidate.toHexString();
        }
        if (candidate && typeof candidate === 'object' && 'toString' in candidate &&
            typeof candidate.toString === 'function') {
            const result = String(candidate);
            if (result !== '[object Object]')
                return result;
        }
        if ('toHexString' in reference && typeof reference.toHexString === 'function') {
            return reference.toHexString();
        }
        const result = String(value);
        return result !== '[object Object]' ? result : '';
    }
    normalizeBaseUnitCode(value) {
        return String(value ?? '').trim().toLowerCase() || 'kg';
    }
    async ensureKilogramUnit(request) {
        await request.tenantConnection.collection('units').updateOne({ code: 'kg' }, {
            $set: { name: 'کیلوگرم', dimension: 'mass', isSystem: true, isActive: true },
            $setOnInsert: { code: 'kg', createdAt: new Date() },
        }, { upsert: true });
    }
    async validateProductReferences(request, input, coreLinked = false) {
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const brands = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessBrand', catalog_schemas_1.BusinessBrandSchema, 'business_brands');
        const category = await categories.findOne({ _id: input.categoryId, isActive: true, archivedAt: null }).lean().exec();
        if (!category)
            throw new common_1.BadRequestException('دسته‌بندی محصول معتبر نیست.');
        if (input.brandId) {
            const brand = await brands.findOne({ _id: input.brandId, isActive: true, archivedAt: null }).lean().exec();
            if (!brand)
                throw new common_1.BadRequestException('برند محصول معتبر نیست.');
        }
        const unitCodes = [input.baseUnitCode, input.secondaryUnitCode].filter(Boolean);
        const units = await request.tenantConnection.collection('units').find({ code: { $in: unitCodes }, isActive: true }).toArray();
        if (units.length !== unitCodes.length)
            throw new common_1.BadRequestException('واحد کالا معتبر نیست.');
        if (input.secondaryUnitCode) {
            if (input.secondaryUnitCode === input.baseUnitCode)
                throw new common_1.BadRequestException('واحد اصلی و واحد دوم باید متفاوت باشند.');
            const base = units.find(unit => unit.code === input.baseUnitCode);
            const secondary = units.find(unit => unit.code === input.secondaryUnitCode);
            if (!base || !secondary || (!coreLinked && !areUnitDimensionsCompatible(base.dimension, secondary.dimension))) {
                throw new common_1.BadRequestException('واحدهای انتخاب‌شده قابل تبدیل به یکدیگر نیستند. واحدهای هم‌بُعد یا واحد بسته‌بندی با نسبت مخصوص همان محصول قابل استفاده‌اند.');
            }
            if (!Number.isSafeInteger(input.secondaryToBaseNumerator) || input.secondaryToBaseNumerator < 1 ||
                !Number.isSafeInteger(input.secondaryToBaseDenominator) || input.secondaryToBaseDenominator < 1) {
                throw new common_1.BadRequestException('نسبت تبدیل واحد دوم معتبر نیست.');
            }
        }
    }
    async nextSequence(request, key, initialValue = 0) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const collection = db.collection('business_sequences');
        await collection.updateOne({ _id: key }, { $max: { value: initialValue } }, { upsert: true });
        const result = await collection.findOneAndUpdate({ _id: key }, { $inc: { value: 1 }, $set: { updatedAt: new Date() } }, { returnDocument: 'after' });
        const document = result && typeof result === 'object' && result.value && typeof result.value === 'object'
            ? result.value
            : result;
        const value = Number(document?.value);
        if (!Number.isSafeInteger(value) || value < 1)
            throw new common_1.BadRequestException('تولید شمارنده یکتا ناموفق بود.');
        return value;
    }
    async ensureCategoryCode(request, category) {
        if (/^\d{2}$/.test(String(category.code ?? '')))
            return category;
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const last = await categories.findOne({ code: /^\d{2}$/ }).sort({ code: -1 }).lean().exec();
        const next = await this.nextSequence(request, 'category-code', Number(last?.code ?? 0));
        if (next > 99)
            throw new common_1.BadRequestException('ظرفیت کدهای دو رقمی دسته‌بندی تکمیل شده است.');
        const code = String(next).padStart(2, '0');
        await categories.collection.updateOne({ _id: category._id, $or: [{ code: { $exists: false } }, { code: null }] }, { $set: { code, updatedAt: new Date() } });
        const updated = await categories.findById(category._id).lean().exec();
        if (!updated?.code)
            throw new common_1.ConflictException('تخصیص کد دسته‌بندی هم‌زمان انجام شده است؛ دوباره تلاش کنید.');
        return updated;
    }
    async generateProductSku(request, category) {
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const code = String(category.code ?? '');
        if (!/^\d{2}$/.test(code))
            throw new common_1.BadRequestException('کد دسته‌بندی محصول معتبر نیست.');
        const pattern = new RegExp('^' + code + '\\d{4}$');
        const last = await products.findOne({ categoryId: category._id, sku: pattern }).sort({ sku: -1 }).lean().exec();
        const key = 'product:' + String(category._id);
        let next = await this.nextSequence(request, key, Number(String(last?.sku ?? '').slice(2)) || 0);
        for (let attempt = 0; attempt < 10000; attempt += 1) {
            if (next > 9999)
                throw new common_1.BadRequestException('ظرفیت شناسه چهاررقمی این دسته‌بندی تکمیل شده است.');
            const sku = code + String(next).padStart(4, '0');
            if (!await products.exists({ sku }))
                return sku;
            next = await this.nextSequence(request, key, next);
        }
        throw new common_1.ConflictException('تولید شناسه یکتای محصول ناموفق بود.');
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.CatalogService = CatalogService;
exports.CatalogService = CatalogService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_integration_service_1.CoreIntegrationService,
        config_1.ConfigService])
], CatalogService);
//# sourceMappingURL=catalog.service.js.map