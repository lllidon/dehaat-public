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
var InventoryService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryService = void 0;
const marketplace_availability_1 = require("./marketplace-availability");
const accounting_service_1 = require("../accounting/accounting.service");
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const mongoose_1 = require("mongoose");
const tenant_model_1 = require("../../common/tenant-model");
const catalog_schemas_1 = require("../catalog/catalog.schemas");
const core_integration_service_1 = require("../core-integration/core-integration.service");
const inventory_schemas_1 = require("./inventory.schemas");
let InventoryService = InventoryService_1 = class InventoryService {
    core;
    accounting;
    logger = new common_1.Logger(InventoryService_1.name);
    marketplaceSyncQueues = new Map();
    marketplaceBackfillRuns = new Map();
    qualitySchemaMigrations = new Map();
    constructor(core, accounting) {
        this.core = core;
        this.accounting = accounting;
    }
    async ensureQualitySchema(request) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new common_1.ConflictException('اتصال پایگاه داده کسب‌وکار آماده نیست.');
        const key = String(request.tenant.businessId);
        const running = this.qualitySchemaMigrations.get(key);
        if (running)
            return running;
        const migration = (async () => {
            const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
            const movements = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryMovement', inventory_schemas_1.InventoryMovementSchema, 'inventory_movements');
            await Promise.all([balances.init(), movements.init()]);
            await db.collection('inventory_balances').updateMany({ qualityCode: { $exists: false } }, { $set: { qualityCode: '0', qualityLabel: 'طبقه‌بندی‌نشده' } });
            await db.collection('inventory_movements').updateMany({ qualityCode: { $exists: false } }, { $set: { qualityCode: '0', qualityLabel: 'طبقه‌بندی‌نشده' } });
            const indexes = await db.collection('inventory_balances').indexes();
            const legacy = indexes.find((index) => index.unique === true &&
                index.key?.productId === 1 && index.key?.warehouseId === 1 &&
                !Object.prototype.hasOwnProperty.call(index.key ?? {}, 'qualityCode'));
            if (legacy?.name) {
                try {
                    await db.collection('inventory_balances').dropIndex(legacy.name);
                }
                catch (error) {
                    const code = Number(error?.code);
                    if (code !== 26 && code !== 27)
                        throw error;
                }
            }
            await db.collection('inventory_balances').createIndex({ productId: 1, warehouseId: 1, qualityCode: 1 }, { unique: true, name: 'uniq_inventory_product_warehouse_quality' });
        })();
        this.qualitySchemaMigrations.set(key, migration);
        try {
            await migration;
        }
        catch (error) {
            this.qualitySchemaMigrations.delete(key);
            throw error;
        }
    }
    async resolveProductQuality(request, product, requestedCode, allowInactive = false) {
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        let category;
        if (product.source === 'core') {
            const coreCategoryId = String(product.coreCategoryId ?? '').trim();
            if (coreCategoryId) {
                category = await categories.findOne({ coreId: coreCategoryId, source: 'core', archivedAt: null })
                    .select('_id level parentId source').lean().exec();
            }
            else {
                const legacyCategory = await categories.findById(product.categoryId)
                    .select('_id level parentId source').lean().exec();
                if (legacyCategory?.source === 'core')
                    category = legacyCategory;
                else
                    throw new common_1.BadRequestException('نگاشت دسته‌بندی مرجع محصول واردشده از دهات ناقص است؛ محصول را مجدداً از کاتالوگ دهات همگام کنید.');
            }
            if (!category)
                throw new common_1.BadRequestException('دسته‌بندی مرجع محصول در کاتالوگ دهات پیدا نشد؛ همگام‌سازی دسته‌بندی را انجام دهید.');
        }
        else {
            category = await categories.findById(product.categoryId).select('_id level parentId source').lean().exec();
        }
        if (!category)
            throw new common_1.BadRequestException('دسته‌بندی محصول برای تعیین کیفیت پیدا نشد.');
        const rootId = Number(category.level) === 1 ? category._id : category.parentId;
        if (!rootId)
            throw new common_1.BadRequestException('دسته‌بندی ریشه محصول برای تعیین کیفیت مشخص نیست.');
        const root = await categories.findById(rootId).select('qualityLevels source').lean().exec();
        if (!root)
            throw new common_1.BadRequestException('دسته‌بندی ریشه محصول برای تعیین کیفیت پیدا نشد.');
        if (product.source === 'core' && root.source !== 'core') {
            throw new common_1.BadRequestException('سطوح کیفیت محصول واردشده باید از دسته‌بندی مرجع دهات خوانده شوند.');
        }
        // Imported Dehaat products must use the canonical quality contract
        // returned by Core. Locally-created business products keep their own
        // category-defined quality levels and are never forced into Dehaat's codes.
        const coreProduct = product.source === 'core' && product.coreProductId
            ? await this.core.getCoreCatalogItem('products', String(product.coreProductId))
            : null;
        const canonicalOptions = Array.isArray(coreProduct?.qualityOptions) && coreProduct.qualityOptions.length
            ? coreProduct.qualityOptions
            : (root?.qualityLevels ?? []);
        const canonicalCodes = new Set(canonicalOptions.map((option) => String(option.code).toUpperCase()));
        const legacyOptions = product.source === 'core' && allowInactive
            ? (root?.qualityLevels ?? []).filter((option) => !canonicalCodes.has(String(option.code).toUpperCase()))
            : [];
        const options = [...canonicalOptions, ...legacyOptions]
            .filter((option) => allowInactive || option.isActive !== false)
            .sort((left, right) => Number(left.sortOrder ?? 0) - Number(right.sortOrder ?? 0));
        if (!options.length)
            return { code: '0', label: 'طبقه‌بندی‌نشده' };
        const code = String(requestedCode ?? (options.length === 1 ? options[0].code : '')).trim().toUpperCase();
        if (!code)
            throw new common_1.BadRequestException('برای این محصول باید کیفیت را انتخاب کنید.');
        if (allowInactive && code === '0')
            return { code: '0', label: 'طبقه‌بندی‌نشده' };
        const option = options.find((item) => String(item.code).toUpperCase() === code);
        if (!option || (!allowInactive && option.isActive === false)) {
            throw new common_1.BadRequestException('کیفیت انتخاب‌شده برای این محصول معتبر یا فعال نیست.');
        }
        return { code, label: String(option.label) };
    }
    async ensureMarketplaceSync(request, source = 'manual', waitForCompletion = false) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new common_1.ConflictException('اتصال پایگاه داده کسب‌وکار آماده نیست.');
        const businessId = String(request.tenant.businessId);
        const running = this.marketplaceBackfillRuns.get(businessId);
        if (running) {
            if (waitForCompletion)
                await running;
            return { scheduled: false, alreadyRunning: true };
        }
        const now = new Date();
        const hourMs = 60 * 60 * 1000;
        const nextScheduledAt = new Date((Math.floor(now.getTime() / hourMs) + 1) * hourMs);
        const syncState = db.collection('integration_sync_state');
        const leaseAvailable = {
            $or: [
                { leaseUntil: { $exists: false } },
                { leaseUntil: { $lte: now } },
            ],
        };
        const dueFilter = source === 'scheduled'
            ? {
                $and: [
                    leaseAvailable,
                    {
                        $or: [
                            { nextAttemptAt: { $exists: false } },
                            { nextAttemptAt: { $lte: now } },
                        ],
                    },
                ],
            }
            : leaseAvailable;
        try {
            const claim = await syncState.updateOne({ _id: 'marketplace-catalog-v2', ...dueFilter }, {
                $set: {
                    leaseUntil: new Date(now.getTime() + 20 * 60 * 1000),
                    nextAttemptAt: nextScheduledAt,
                    lastStartedAt: now,
                    lastTrigger: source,
                    updatedAt: now,
                },
                $setOnInsert: { createdAt: now },
            }, { upsert: true });
            if (!claim.matchedCount && !claim.upsertedCount) {
                return { scheduled: false, throttled: true };
            }
        }
        catch (error) {
            if (error?.code === 11000)
                return { scheduled: false, throttled: true };
            throw error;
        }
        const leaseUntil = new Date(now.getTime() + 20 * 60 * 1000);
        const run = this.syncAllMarketplaceProducts(request)
            .catch(error => {
            this.logger.error('Marketplace backfill failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
        })
            .finally(async () => {
            try {
                await syncState.updateOne({ _id: 'marketplace-catalog-v2', leaseUntil }, {
                    $set: { lastCompletedAt: new Date(), updatedAt: new Date() },
                    $unset: { leaseUntil: 1 },
                });
            }
            catch (error) {
                this.logger.warn('Marketplace sync lease could not be released: ' +
                    (error instanceof Error ? error.message : 'Unknown error'));
            }
            if (this.marketplaceBackfillRuns.get(businessId) === run) {
                this.marketplaceBackfillRuns.delete(businessId);
            }
        });
        this.marketplaceBackfillRuns.set(businessId, run);
        if (waitForCompletion)
            await run;
        return { scheduled: true, completed: waitForCompletion, nextScheduledAt };
    }
    async syncAllMarketplaceProducts(request) {
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const rows = await products.find({
            coreProductId: { $exists: true, $type: 'string' },
        }).select('_id').sort({ name: 1, _id: 1 }).lean().exec();
        for (const product of rows) {
            await this.enqueueMarketplaceSync(request, String(product._id));
        }
    }
    async listMarketplaceAvailability(request) {
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        const [rows, activeWarehouses] = await Promise.all([
            products.find({ archivedAt: null }).select('_id isActive archivedAt coreProductId coreQualityCode currencyCode prices').lean().exec(),
            warehouses.find({ isActive: true, archivedAt: null }).select('_id').lean().exec(),
        ]);
        const stockRows = await balances.find({
            productId: { $in: rows.map(row => row._id) },
            warehouseId: { $in: activeWarehouses.map(row => row._id) },
        }).select('productId quantityBase reservedQuantityBase').lean().exec();
        const stock = new Map();
        for (const row of stockRows) {
            const id = String(row.productId);
            const quantity = Math.max(0, Number(row.quantityBase ?? 0) - Number(row.reservedQuantityBase ?? 0));
            if (Number.isFinite(quantity))
                stock.set(id, (stock.get(id) ?? 0) + quantity);
        }
        const now = new Date();
        return { items: rows.map(row => ({
                productId: String(row._id),
                ...(0, marketplace_availability_1.marketplaceAvailability)(row, stock.get(String(row._id)) ?? 0, now),
            })), checkedAt: now };
    }
    async listMarketplaceSyncStatuses(request, productId) {
        if (productId && !(0, mongoose_1.isObjectIdOrHexString)(productId))
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        const db = request.tenantConnection.db;
        if (!db)
            throw new common_1.ConflictException('اتصال پایگاه داده کسب‌وکار آماده نیست.');
        const collection = db.collection('marketplace_sync_states');
        const filter = productId ? { _id: productId } : {};
        const [items, total, syncState] = await Promise.all([
            collection.find(filter).sort({ updatedAt: -1 }).limit(500).toArray(),
            collection.countDocuments(filter),
            db.collection('integration_sync_state').findOne({ _id: 'marketplace-catalog-v2' }, { projection: { leaseUntil: 1, lastStartedAt: 1, lastCompletedAt: 1, lastTrigger: 1, nextAttemptAt: 1 } }),
        ]);
        const now = new Date();
        const leaseUntil = syncState?.leaseUntil ? new Date(syncState.leaseUntil) : null;
        return {
            items,
            total,
            sync: {
                running: Boolean(leaseUntil && leaseUntil.getTime() > now.getTime()),
                lastStartedAt: syncState?.lastStartedAt ?? null,
                lastCompletedAt: syncState?.lastCompletedAt ?? null,
                lastTrigger: syncState?.lastTrigger ?? null,
                nextScheduledAt: syncState?.nextAttemptAt ?? null,
            },
        };
    }
    async syncMarketplaceProduct(request, productId) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(productId))
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const product = await products.findById(productId).lean().exec();
        if (!product)
            throw new common_1.NotFoundException('محصول پیدا نشد.');
        if (!product.coreProductId || !product.coreQualityCode) {
            return { status: 'skipped', reason: 'تطابق محصول و کیفیت دهات برای این کالا ثبت نشده است.' };
        }
        const unitRow = await request.tenantConnection.collection('units').findOne({ code: product.baseUnitCode }, { projection: { name: 1 } });
        const unit = String(unitRow?.name || product.baseUnitCode || '').trim() || 'واحد';
        const businessId = request.tenant.businessId;
        const coreMemberId = String(request.tenant.business?.coreMemberId || request.tenant.businessId);
        const currencyCode = String(product.currencyCode || 'IRR').toUpperCase();
        const disableOffer = async (reason) => {
            await this.core.syncBusinessMarketplaceOffer({
                businessId,
                coreMemberId,
                businessProductId: String(product._id),
                coreProductId: String(product.coreProductId),
                qualityCode: String(product.coreQualityCode),
                priceMinor: 0,
                currencyCode,
                stock: 0,
                unit,
                isActive: false,
            });
            return { status: 'disabled', reason };
        };
        if (product.isActive === false || product.archivedAt) {
            return disableOffer('عرضه محصول در بازارگاه غیرفعال شد.');
        }
        const now = Date.now();
        const retailPrice = (product.prices ?? []).filter((price) => price.tierCode === 'retail' &&
            !price.customerId && !price.warehouseId && Number(price.minQuantity ?? 0) <= 1 &&
            (price.maxQuantity == null || Number(price.maxQuantity) >= 1) &&
            (!price.effectiveFrom || new Date(price.effectiveFrom).getTime() <= now) &&
            (!price.effectiveTo || new Date(price.effectiveTo).getTime() > now))
            .sort((a, b) => Number(b.priority ?? 0) - Number(a.priority ?? 0) || Number(b.minQuantity ?? 0) - Number(a.minQuantity ?? 0))[0];
        if (!retailPrice || !Number.isSafeInteger(Number(retailPrice.amountMinor)) || Number(retailPrice.amountMinor) <= 0) {
            return disableOffer('برای انتشار در بازارگاه باید قیمت خرده‌فروشی مثبت تعریف شود.');
        }
        if (currencyCode !== 'IRR') {
            return disableOffer('انتشار قیمت در بازارگاه فعلاً فقط برای ریال پشتیبانی می‌شود.');
        }
        const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        await this.ensureQualitySchema(request);
        const [balanceRows, warehouseRows] = await Promise.all([
            balances.find({ productId: new mongoose_1.Types.ObjectId(String(product._id)) }).select('warehouseId qualityCode qualityLabel quantityBase reservedQuantityBase').lean().exec(),
            warehouses.find({ isActive: { $ne: false }, archivedAt: null }).lean().exec(),
        ]);
        const stockByWarehouse = new Map();
        const stockByWarehouseQuality = new Map();
        for (const balance of balanceRows) {
            const warehouseKey = String(balance.warehouseId);
            const qualityCode = String(balance.qualityCode ?? '0').toUpperCase();
            const available = Math.max(0, Number(balance.quantityBase ?? 0) - Number(balance.reservedQuantityBase ?? 0));
            stockByWarehouse.set(warehouseKey, (stockByWarehouse.get(warehouseKey) ?? 0) + available);
            const qualityMap = stockByWarehouseQuality.get(warehouseKey) ?? new Map();
            qualityMap.set(qualityCode, (qualityMap.get(qualityCode) ?? 0) + available);
            stockByWarehouseQuality.set(warehouseKey, qualityMap);
        }
        const totalStock = Math.max(0, Math.round([...stockByWarehouse.values()].reduce((total, quantity) => total + quantity, 0) * 1000) / 1000);
        const pickupCandidates = warehouseRows.flatMap(warehouse => {
            const coordinates = warehouse.location?.coordinates;
            if (!Array.isArray(coordinates) || coordinates.length !== 2 ||
                !Number.isFinite(Number(coordinates[0])) || !Number.isFinite(Number(coordinates[1])) ||
                Math.abs(Number(coordinates[0])) > 180 || Math.abs(Number(coordinates[1])) > 90)
                return [];
            const warehouseStock = Math.max(0, Math.round(Number(stockByWarehouse.get(String(warehouse._id)) ?? 0) * 1000) / 1000);
            return [{
                    warehouse,
                    stock: warehouseStock,
                    latitude: Number(coordinates[1]),
                    longitude: Number(coordinates[0]),
                }];
        }).sort((left, right) => Number(Boolean(right.warehouse.isDefault)) - Number(Boolean(left.warehouse.isDefault)) ||
            right.stock - left.stock ||
            String(left.warehouse.name ?? '').localeCompare(String(right.warehouse.name ?? ''), 'fa'));
        // A marketplace offer has one pickup point. Publish stock from the selected
        // location only, so the route never points to a warehouse that does not hold it.
        const stockedPickupCandidates = pickupCandidates.filter(candidate => candidate.stock > 0);
        if (totalStock > 0 && !stockedPickupCandidates.length) {
            throw new common_1.BadRequestException('موجودی این محصول در انباری قرار دارد که موقعیت جغرافیایی معتبر ندارد؛ موقعیت همان انبارِ دارای موجودی را ثبت کنید.');
        }
        const pickup = stockedPickupCandidates[0] ?? pickupCandidates[0];
        const stock = pickup ? pickup.stock : totalStock;
        const selectedStockByQuality = pickup
            ? Object.fromEntries([...(stockByWarehouseQuality.get(String(pickup.warehouse._id)) ?? new Map()).entries()]
                .map(([code, quantity]) => [code, Math.max(0, Math.round(quantity * 1000) / 1000)]))
            : Object.fromEntries([...new Set(balanceRows.map(row => String(row.qualityCode ?? '0').toUpperCase()))]
                .map(code => [code, Math.max(0, Math.round(balanceRows.filter(row => String(row.qualityCode ?? '0').toUpperCase() === code)
                    .reduce((sum, row) => sum + Number(row.quantityBase ?? 0) - Number(row.reservedQuantityBase ?? 0), 0) * 1000) / 1000)]));
        const pickupLocation = pickup ? {
            id: String(pickup.warehouse._id),
            title: String(pickup.warehouse.name ?? 'انبار کسب‌وکار'),
            ...(pickup.warehouse.address && { address: String(pickup.warehouse.address) }),
            ...(pickup.warehouse.description && { details: String(pickup.warehouse.description) }),
            ...(pickup.warehouse.city && { city: String(pickup.warehouse.city) }),
            ...(pickup.warehouse.province && { province: String(pickup.warehouse.province) }),
            latitude: pickup.latitude,
            longitude: pickup.longitude,
        } : null;
        const result = await this.core.syncBusinessMarketplaceOffer({
            businessId,
            coreMemberId,
            businessProductId: String(product._id),
            coreProductId: String(product.coreProductId),
            qualityCode: String(product.coreQualityCode),
            priceMinor: Number(retailPrice.amountMinor),
            currencyCode,
            stock,
            stockByQuality: selectedStockByQuality,
            unit,
            pickupLocation,
            isActive: true,
        });
        return {
            status: 'published',
            stock,
            priceKarsha: result.priceKarsha,
            offerId: result.id,
            ...(pickup && { warehouseId: String(pickup.warehouse._id), warehouseName: pickup.warehouse.name }),
        };
    }
    async scheduleMarketplaceRefresh(request) {
        try {
            await this.ensureMarketplaceSync(request, 'manual', true);
        }
        catch (error) {
            this.logger.warn('Warehouse changed but marketplace refresh could not be scheduled: ' +
                (error instanceof Error ? error.message : 'Unknown error'));
        }
    }
    enqueueMarketplaceSync(request, productId) {
        const key = String(request.tenant.businessId) + ':' + productId;
        const previous = this.marketplaceSyncQueues.get(key) ?? Promise.resolve();
        const next = previous.catch(() => undefined).then(() => this.syncMarketplaceAfterMovement(request, productId));
        this.marketplaceSyncQueues.set(key, next);
        return next.finally(() => {
            if (this.marketplaceSyncQueues.get(key) === next)
                this.marketplaceSyncQueues.delete(key);
        });
    }
    scheduleProductMarketplaceSync(request, productId) {
        void this.enqueueMarketplaceSync(request, productId).catch(error => {
            this.logger.warn('Marketplace sync could not be queued after inventory movement for product ' + productId + ': ' +
                (error instanceof Error ? error.message : 'Unknown error'));
        });
    }
    async recordMarketplaceSyncState(request, productId, state, incrementAttempt = false) {
        const db = request.tenantConnection.db;
        if (!db)
            return;
        const now = new Date();
        const update = {
            $set: { productId, ...state, updatedAt: now },
            $setOnInsert: { createdAt: now },
        };
        if (incrementAttempt)
            update.$inc = { attemptCount: 1 };
        try {
            await db.collection('marketplace_sync_states').updateOne({ _id: productId }, update, { upsert: true });
        }
        catch (error) {
            this.logger.warn('Could not persist marketplace sync state for product ' + productId + ': ' +
                (error instanceof Error ? error.message : 'Unknown error'));
        }
    }
    async syncMarketplaceAfterMovement(request, productId) {
        await this.recordMarketplaceSyncState(request, productId, {
            status: 'pending',
            reason: null,
            lastAttemptAt: new Date(),
        }, true);
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const result = await this.syncMarketplaceProduct(request, productId);
                await this.recordMarketplaceSyncState(request, productId, {
                    status: result.status,
                    reason: 'reason' in result ? result.reason : null,
                    lastCompletedAt: new Date(),
                    ...(result.status === 'published' ? {
                        stock: result.stock,
                        priceKarsha: result.priceKarsha,
                        offerId: result.offerId,
                        warehouseId: result.warehouseId ?? null,
                        warehouseName: result.warehouseName ?? null,
                        lastSuccessAt: new Date(),
                    } : result.status === 'disabled' ? {
                        stock: 0,
                        priceKarsha: null,
                        lastSuccessAt: new Date(),
                    } : {}),
                });
                if (result.status === 'skipped') {
                    this.logger.warn('Marketplace sync skipped for business product ' + productId + ': ' + result.reason);
                }
                return;
            }
            catch (error) {
                const status = typeof error?.getStatus === 'function' ? Number(error.getStatus()) : undefined;
                const errorMessage = error instanceof Error ? error.message : 'Unknown error';
                const retryable = status === undefined || status === 408 || status === 429 || status >= 500;
                if (!retryable || attempt === 3) {
                    await this.recordMarketplaceSyncState(request, productId, {
                        status: 'failed',
                        reason: errorMessage.slice(0, 500),
                        lastFailedAt: new Date(),
                    });
                    this.logger.warn('Marketplace sync failed for business product ' + productId + ': ' + errorMessage);
                    return;
                }
                await this.recordMarketplaceSyncState(request, productId, {
                    status: 'pending',
                    reason: errorMessage.slice(0, 500),
                    lastRetryAt: new Date(),
                });
                await new Promise(resolve => setTimeout(resolve, 300 * (2 ** (attempt - 1))));
            }
        }
    }
    async listWarehouses(request) {
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        return warehouses.find({ archivedAt: null }).sort({ isDefault: -1, name: 1 }).lean().exec();
    }
    async createWarehouse(request, input) {
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        await warehouses.init();
        const { latitude, longitude, ...fields } = input;
        const placement = await this.resolveWarehousePlacement(input.provinceCode, input.cityCode);
        const location = this.buildWarehouseLocation(latitude, longitude);
        if (!location)
            throw new common_1.BadRequestException('موقعیت دقیق انبار را روی نقشه انتخاب کنید.');
        try {
            const created = await warehouses.create({
                ...fields,
                ...placement,
                location,
                code: input.code.trim().toUpperCase(),
                isActive: true,
            });
            await this.scheduleMarketplaceRefresh(request);
            return created;
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('کد انبار تکراری است.');
            throw error;
        }
    }
    async updateWarehouse(request, id, input) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('انبار پیدا نشد.');
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        const warehouse = await warehouses.findOne({ _id: id, archivedAt: null }).exec();
        if (!warehouse)
            throw new common_1.NotFoundException('انبار پیدا نشد.');
        const { latitude, longitude, ...fields } = input;
        const hasPlacementChange = fields.provinceCode !== undefined || fields.cityCode !== undefined ||
            fields.province !== undefined || fields.city !== undefined;
        const placement = hasPlacementChange
            ? await this.resolveWarehousePlacement(fields.provinceCode, fields.cityCode)
            : {};
        if (hasPlacementChange && (latitude === undefined || longitude === undefined)) {
            throw new common_1.BadRequestException('پس از تغییر استان یا شهر، موقعیت را دوباره روی نقشه انتخاب کنید.');
        }
        warehouse.set({
            ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
            ...placement,
        });
        if (latitude !== undefined || longitude !== undefined) {
            warehouse.location = latitude == null && longitude == null
                ? undefined
                : this.buildWarehouseLocation(latitude, longitude);
        }
        try {
            const updated = await warehouse.save();
            await this.scheduleMarketplaceRefresh(request);
            return updated;
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('کد انبار تکراری است.');
            throw error;
        }
    }
    async resolveWarehousePlacement(provinceCode, cityCode) {
        if (!provinceCode || !cityCode) {
            throw new common_1.BadRequestException('استان و شهر انبار را از فهرست انتخاب کنید.');
        }
        const [provinces, city] = await Promise.all([
            this.core.listProvinces(),
            this.core.getCoreCity(cityCode),
        ]);
        const province = provinces.find(item => item.code === provinceCode);
        if (!province || city.provinceCode !== provinceCode) {
            throw new common_1.BadRequestException('شهر انتخاب‌شده متعلق به استان انتخاب‌شده نیست.');
        }
        return {
            province: province.name,
            provinceCode: province.code,
            city: city.name,
            cityCode: city.code,
        };
    }
    buildWarehouseLocation(latitude, longitude) {
        const hasLatitude = latitude !== undefined && latitude !== null;
        const hasLongitude = longitude !== undefined && longitude !== null;
        if (!hasLatitude && !hasLongitude)
            return undefined;
        if (!hasLatitude || !hasLongitude) {
            throw new common_1.BadRequestException('برای ثبت موقعیت، طول و عرض جغرافیایی هر دو الزامی هستند.');
        }
        if (!Number.isFinite(latitude) || Number(latitude) < -90 || Number(latitude) > 90 ||
            !Number.isFinite(longitude) || Number(longitude) < -180 || Number(longitude) > 180) {
            throw new common_1.BadRequestException('مختصات جغرافیایی انبار معتبر نیست.');
        }
        return { type: 'Point', coordinates: [Number(longitude), Number(latitude)] };
    }
    async archiveWarehouse(request, id) {
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        const warehouse = await warehouses.findOne({ _id: id, archivedAt: null }).exec();
        if (!warehouse)
            throw new common_1.NotFoundException('انبار پیدا نشد.');
        if (warehouse.isDefault)
            throw new common_1.ConflictException('انبار پیش‌فرض قابل غیرفعال‌سازی نیست.');
        const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
        const stock = await balances.findOne({ warehouseId: warehouse._id, quantityBase: { $ne: 0 } }).lean().exec();
        if (stock)
            throw new common_1.ConflictException('انبار دارای موجودی است؛ ابتدا موجودی را منتقل کنید.');
        warehouse.isActive = false;
        warehouse.archivedAt = new Date();
        await warehouse.save();
        await this.scheduleMarketplaceRefresh(request);
        return { success: true };
    }
    async listBalances(request, warehouseId, productId, qualityCode) {
        const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
        await this.ensureQualitySchema(request);
        const allowedProductIds = await this.getProducerAllowedProductIds(request);
        const filter = {
            ...(warehouseId && { warehouseId }),
            ...(productId && { productId }),
            ...(qualityCode && { qualityCode: qualityCode.toUpperCase() }),
            ...(allowedProductIds ? { productId: { $in: [...allowedProductIds], ...(productId ? { $eq: productId } : {}) } } : {}),
        };
        const rows = await balances.find(filter).sort({ warehouseId: 1, productId: 1 }).lean().exec();
        return rows.map((row) => ({ ...row, reservedQuantityBase: Number(row.reservedQuantityBase ?? 0), availableQuantityBase: this.roundQuantity(Number(row.quantityBase ?? 0) - Number(row.reservedQuantityBase ?? 0)) }));
    }
    async listMovements(request, productId, warehouseId, page = 1, limit = 50, qualityCode) {
        const movements = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryMovement', inventory_schemas_1.InventoryMovementSchema, 'inventory_movements');
        await this.ensureQualitySchema(request);
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const allowedProductIds = await this.getProducerAllowedProductIds(request);
        const filter = {
            ...(productId && { productId }),
            ...(warehouseId && { warehouseId }),
            ...(qualityCode && { qualityCode: qualityCode.toUpperCase() }),
            ...(allowedProductIds ? { productId: { $in: [...allowedProductIds], ...(productId ? { $eq: productId } : {}) } } : {}),
        };
        const [items, total] = await Promise.all([
            movements.find(filter).sort({ createdAt: -1, _id: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
            movements.countDocuments(filter).exec(),
        ]);
        return { items, total, page: safePage, limit: safeLimit };
    }
    async receive(request, input, purchaseInvoiceId) {
        const product = await this.getProduct(request, input.productId);
        await this.getWarehouse(request, input.warehouseId);
        const quality = await this.resolveProductQuality(request, product, input.qualityCode, true);
        const quantityBase = this.toBaseQuantity(product, input.quantity, input.unitCode);
        const factor = quantityBase / input.quantity;
        const unitCostBase = factor > 0 ? Math.round(input.unitCostMinor / factor) : input.unitCostMinor;
        return this.postMovement(request, {
            productId: input.productId,
            warehouseId: input.warehouseId,
            type: 'receipt',
            quantityDeltaBase: quantityBase,
            qualityCode: quality.code,
            qualityLabel: quality.label,
            unitCostMinor: unitCostBase,
            idempotencyKey: input.idempotencyKey,
            referenceType: purchaseInvoiceId ? 'purchase_invoice' : undefined,
            referenceId: purchaseInvoiceId,
            reason: input.reason,
            actorId: request.actor.id,
        });
    }
    async adjust(request, input) {
        const product = await this.getProduct(request, input.productId);
        await this.getWarehouse(request, input.warehouseId);
        const quality = await this.resolveProductQuality(request, product, input.qualityCode, true);
        const quantityBase = this.toBaseQuantity(product, Math.abs(input.quantityDelta), input.unitCode) * Math.sign(input.quantityDelta);
        if (!quantityBase)
            throw new common_1.BadRequestException('مقدار اصلاح موجودی نمی‌تواند صفر باشد.');
        const balance = await request.tenantConnection.db.collection('inventory_balances').findOne({
            productId: new mongoose_1.Types.ObjectId(input.productId), warehouseId: new mongoose_1.Types.ObjectId(input.warehouseId)
        });
        const factor = Math.abs(quantityBase / input.quantityDelta);
        const cost = quantityBase > 0 && input.unitCostMinor ? Math.round(input.unitCostMinor / factor) : Number(balance?.averageCostMinor || 0);
        return this.postMovement(request, {
            productId: input.productId,
            warehouseId: input.warehouseId,
            type: 'adjustment',
            quantityDeltaBase: quantityBase,
            unitCostMinor: cost,
            idempotencyKey: input.idempotencyKey,
            reason: input.reason,
            actorId: request.actor.id,
        });
    }
    async transfer(request, input) {
        if (input.fromWarehouseId === input.toWarehouseId)
            throw new common_1.BadRequestException('انبار مبدأ و مقصد باید متفاوت باشند.');
        const product = await this.getProduct(request, input.productId);
        await this.getWarehouse(request, input.fromWarehouseId);
        await this.getWarehouse(request, input.toWarehouseId);
        const quality = await this.resolveProductQuality(request, product, input.qualityCode, true);
        const quantityBase = this.toBaseQuantity(product, input.quantity, input.unitCode);
        const transferId = input.idempotencyKey;
        const source = await this.postMovement(request, {
            productId: input.productId,
            warehouseId: input.fromWarehouseId,
            type: 'transfer_out',
            quantityDeltaBase: -quantityBase,
            qualityCode: quality.code,
            qualityLabel: quality.label,
            unitCostMinor: 0,
            idempotencyKey: transferId + ':out',
            referenceType: 'warehouse_transfer',
            referenceId: transferId,
            reason: input.reason,
            actorId: request.actor.id,
        });
        const destination = await this.postMovement(request, {
            productId: input.productId,
            warehouseId: input.toWarehouseId,
            type: 'transfer_in',
            quantityDeltaBase: quantityBase,
            qualityCode: quality.code,
            qualityLabel: quality.label,
            unitCostMinor: Number(source.unitCostMinor ?? 0),
            idempotencyKey: transferId + ':in',
            referenceType: 'warehouse_transfer',
            referenceId: transferId,
            reason: input.reason,
            actorId: request.actor.id,
        });
        return { transferId, source, destination };
    }
    async postMovement(request, input) {
        const financial = ['opening', 'adjustment'].includes(input.type) || (input.type === 'receipt' && input.referenceType !== 'purchase_invoice');
        if (financial) {
            await this.accounting.assertLocalPosting(request);
            if (input.quantityDeltaBase > 0 && input.unitCostMinor <= 0)
                throw new common_1.BadRequestException('برای افزایش موجودی بهای واحد معتبر لازم است.');
            if (input.quantityDeltaBase < 0) {
                const db = request.tenantConnection.db;
                const balance = await db.collection('inventory_balances').findOne({
                    productId: new mongoose_1.Types.ObjectId(input.productId), warehouseId: new mongoose_1.Types.ObjectId(input.warehouseId)
                });
                if (Number(balance?.averageCostMinor || 0) <= 0)
                    throw new common_1.ConflictException('بهای موجودی برای ثبت مالی مشخص نیست.');
            }
        }
        const movement = await this.applyMovement(request, input);
        if (financial && movement && (String(movement.productId) !== input.productId || String(movement.warehouseId) !== input.warehouseId ||
            movement.type !== input.type || Number(movement.quantityDeltaBase) !== this.roundQuantity(input.quantityDeltaBase)))
            throw new common_1.ConflictException('شناسه عملیات با اطلاعات دیگری ثبت شده است.');
        if (financial && movement)
            await this.postInventoryJournal(request, movement);
        return movement;
    }
    async retryFinancePosting(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.BadRequestException('شناسه گردش معتبر نیست.');
        const movement = await request.tenantConnection.db.collection('inventory_movements').findOne({ _id: new mongoose_1.Types.ObjectId(id) });
        if (!movement)
            throw new common_1.NotFoundException('گردش پیدا نشد.');
        return this.postInventoryJournal(request, movement);
    }
    async postInventoryJournal(request, movement) {
        if (!movement.financialPostingRequired)
            throw new common_1.ConflictException('این گردش برای ثبت مالی خودکار علامت‌گذاری نشده است.');
        if (movement.status !== 'applied')
            throw new common_1.ConflictException('گردش هنوز نهایی نشده است.');
        const delta = Number(movement.quantityDeltaBase), value = Math.round(Math.abs(delta) * Number(movement.unitCostMinor));
        if (!Number.isSafeInteger(value) || value <= 0)
            throw new common_1.ConflictException('بهای گردش برای ثبت مالی معتبر نیست.');
        const receipt = movement.type === 'receipt' || movement.type === 'opening';
        const contra = receipt ? '2150' : '5302', name = receipt ? 'کالای دریافت‌شده در انتظار صورتحساب' : 'کسری و اضافات موجودی';
        const chart = request.tenantConnection.db.collection('chart_of_accounts');
        for (const a of [{ code: '1300', name: 'موجودی کالا', type: 'asset' },
            { code: contra, name, type: receipt ? 'liability' : 'expense' }]) {
            await chart.updateOne({ code: a.code }, { $setOnInsert: { ...a, isSystem: true, isActive: true, createdAt: new Date() } }, { upsert: true });
            const actual = await chart.findOne({ code: a.code });
            if (!actual || actual.type !== a.type || !actual.isActive || !actual.isSystem)
                throw new common_1.ConflictException('سرفصل کنترل موجودی نیازمند بررسی است.');
        }
        return this.accounting.insertBalancedJournal(request, { sourceType: 'inventory_movement', sourceId: String(movement._id),
            sourceEvent: 'posted', description: String(movement.reason || 'گردش موجودی'), currencyCode: 'IRR',
            effectiveAt: new Date(movement.createdAt), localFiscalControl: true, lines: [
                { accountCode: '1300', accountName: 'موجودی کالا', debitMinor: delta > 0 ? value : 0, creditMinor: delta < 0 ? value : 0 },
                { accountCode: contra, accountName: name, debitMinor: delta < 0 ? value : 0, creditMinor: delta > 0 ? value : 0 }
            ] });
    }
    async applyMovement(request, input) {
        await this.ensureQualitySchema(request);
        const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
        const movements = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryMovement', inventory_schemas_1.InventoryMovementSchema, 'inventory_movements');
        await movements.init();
        const qualityCode = String(input.qualityCode ?? '0').trim().toUpperCase();
        const qualityLabel = String(input.qualityLabel ?? (qualityCode === '0' ? 'طبقه‌بندی‌نشده' : qualityCode)).trim();
        if (!/^[A-Z0-9]$/.test(qualityCode) || !qualityLabel || qualityLabel.length > 40) {
            throw new common_1.BadRequestException('کد یا عنوان کیفیت برای گردش انبار معتبر نیست.');
        }
        const reservedDelta = this.roundQuantity(Number(input.reservedDeltaBase ?? 0));
        if (reservedDelta !== 0 && !input.reservationKey?.trim())
            throw new common_1.BadRequestException('برای تغییر موجودی رزروشده، شناسه رزرو الزامی است.');
        if (input.reservationKey && input.reservationKey.length > 180)
            throw new common_1.BadRequestException('شناسه رزرو معتبر نیست.');
        const existing = await movements.findOne({ idempotencyKey: input.idempotencyKey }).exec();
        if (existing?.status === 'applied') {
            if (!input.localOnly)
                this.scheduleProductMarketplaceSync(request, input.productId);
            return existing;
        }
        const balance = await balances.findOneAndUpdate({ productId: input.productId, warehouseId: input.warehouseId, qualityCode }, {
            $set: { qualityLabel },
            $setOnInsert: { productId: input.productId, warehouseId: input.warehouseId, qualityCode, qualityLabel, quantityBase: 0, reservedQuantityBase: 0, reservationKeys: [], averageCostMinor: 0, version: 0 },
        }, { upsert: true, new: true, setDefaultsOnInsert: true }).exec();
        const lockToken = (0, node_crypto_1.randomUUID)();
        const now = new Date();
        const locked = await balances.findOneAndUpdate({
            _id: balance._id,
            $or: [
                { lockExpiresAt: { $exists: false } },
                { lockExpiresAt: null },
                { lockExpiresAt: { $lt: now } },
            ],
        }, { $set: { lockToken, lockExpiresAt: new Date(now.getTime() + 20_000) } }, { new: true }).exec();
        if (!locked)
            throw new common_1.ConflictException('عملیات موجودی دیگری در حال انجام است؛ دوباره تلاش کنید.');
        try {
            await this.reconcilePending(locked, movements, balances, lockToken);
            const current = await balances.findById(locked._id).exec();
            if (!current)
                throw new common_1.ConflictException('مانده انبار پیدا نشد.');
            const retry = await movements.findOne({ idempotencyKey: input.idempotencyKey }).exec();
            if (retry?.status === 'applied') {
                if (!input.localOnly)
                    this.scheduleProductMarketplaceSync(request, input.productId);
                return retry;
            }
            if (retry?.status === 'pending') {
                await this.applyPending(retry, current, balances, movements, lockToken);
                const applied = await movements.findById(retry._id).lean().exec();
                if (!input.localOnly)
                    this.scheduleProductMarketplaceSync(request, input.productId);
                return applied;
            }
            if (input.expectedVersion !== undefined && Number(current.version) !== input.expectedVersion)
                throw new common_1.ConflictException('موجودی تغییر کرده است؛ قلم را دوباره شمارش کنید.');
            const delta = this.roundQuantity(input.quantityDeltaBase);
            const nextQuantity = this.roundQuantity(Number(current.quantityBase) + delta);
            const currentReserved = this.roundQuantity(Number(current.reservedQuantityBase ?? 0));
            const nextReserved = this.roundQuantity(currentReserved + reservedDelta);
            const reservationKeys = (current.reservationKeys ?? []);
            if (nextQuantity < -0.000001 || nextReserved < -0.000001 || nextReserved - nextQuantity > 0.000001)
                throw new common_1.ConflictException('موجودی فیزیکی یا رزروشده کافی نیست.');
            if (delta < 0 && reservedDelta === 0 && nextQuantity - currentReserved < -0.000001)
                throw new common_1.ConflictException('این مقدار از موجودی قبلاً برای سفارش دیگری رزرو شده است.');
            if (reservedDelta > 0 && nextQuantity - currentReserved < reservedDelta - 0.000001)
                throw new common_1.ConflictException('موجودی قابل رزرو کافی نیست.');
            if (reservedDelta < 0 && input.reservationKey && !reservationKeys.includes(input.reservationKey))
                throw new common_1.ConflictException('رزرو موردنظر فعال نیست یا قبلاً آزاد/مصرف شده است.');
            if (reservedDelta > 0 && input.reservationKey && reservationKeys.includes(input.reservationKey))
                throw new common_1.ConflictException('این قلم قبلاً رزرو شده است.');
            const currentQuantity = Math.max(0, Number(current.quantityBase));
            let averageCostMinor = Number(current.averageCostMinor ?? 0);
            if (input.type === 'sale' && delta < 0 && averageCostMinor <= 0)
                throw new common_1.ConflictException('پیش از فروش، بهای موجودی کالا را مشخص کنید.');
            if (delta > 0 && input.unitCostMinor > 0) {
                averageCostMinor = Math.round(((currentQuantity * averageCostMinor) + (delta * input.unitCostMinor)) / Math.max(nextQuantity, 0.000001));
            }
            const movement = await movements.create({
                financialPostingRequired: ['opening', 'adjustment'].includes(input.type) || (input.type === 'receipt' && input.referenceType !== 'purchase_invoice'),
                productId: input.productId,
                warehouseId: input.warehouseId,
                qualityCode,
                qualityLabel,
                type: input.type,
                quantityDeltaBase: delta,
                reservedDeltaBase: reservedDelta,
                reservationKey: input.reservationKey,
                unitCostMinor: input.unitCostMinor || averageCostMinor,
                idempotencyKey: input.idempotencyKey,
                beforeVersion: Number(current.version),
                afterVersion: Number(current.version) + 1,
                status: 'pending',
                referenceType: input.referenceType,
                referenceId: input.referenceId,
                actorId: input.actorId,
                reason: input.reason,
            });
            await this.applyPending(movement, current, balances, movements, lockToken, averageCostMinor);
            const applied = await movements.findById(movement._id).lean().exec();
            if (!input.localOnly)
                this.scheduleProductMarketplaceSync(request, input.productId);
            return applied;
        }
        catch (error) {
            if (this.isDuplicateKey(error)) {
                const duplicate = await movements.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
                if (duplicate?.status === 'applied') {
                    if (!input.localOnly)
                        this.scheduleProductMarketplaceSync(request, input.productId);
                    return duplicate;
                }
            }
            throw error;
        }
        finally {
            await balances.updateOne({ _id: balance._id, lockToken }, { $unset: { lockToken: 1, lockExpiresAt: 1 } });
        }
    }
    async reconcilePending(balance, movements, balances, lockToken) {
        const pending = await movements.find({
            productId: balance.productId,
            warehouseId: balance.warehouseId,
            qualityCode: balance.qualityCode ?? '0',
            status: 'pending',
        }).sort({ beforeVersion: 1, createdAt: 1 }).exec();
        for (const movement of pending) {
            const current = await balances.findById(balance._id).exec();
            if (!current)
                throw new common_1.ConflictException('مانده انبار پیدا نشد.');
            if (Number(current.version) >= Number(movement.afterVersion)) {
                movement.status = 'applied';
                await movement.save();
            }
            else if (Number(current.version) === Number(movement.beforeVersion)) {
                await this.applyPending(movement, current, balances, movements, lockToken);
            }
            else {
                throw new common_1.ConflictException('توالی گردش موجودی نیازمند بررسی و تطبیق است.');
            }
        }
    }
    async applyPending(movement, current, balances, movements, lockToken, knownAverageCost) {
        const delta = Number(movement.quantityDeltaBase);
        const reservedDelta = Number(movement.reservedDeltaBase ?? 0);
        const currentReserved = this.roundQuantity(Number(current.reservedQuantityBase ?? 0));
        const nextQuantity = this.roundQuantity(Number(current.quantityBase) + delta);
        const nextReserved = this.roundQuantity(currentReserved + reservedDelta);
        const reservationKeys = (current.reservationKeys ?? []);
        if (nextQuantity < -0.000001 || nextReserved < -0.000001 || nextReserved - nextQuantity > 0.000001)
            throw new common_1.ConflictException('موجودی فیزیکی یا رزروشده کافی نیست.');
        if (delta < 0 && reservedDelta === 0 && nextQuantity - currentReserved < -0.000001)
            throw new common_1.ConflictException('موجودی قابل فروش کافی نیست؛ بخشی از کالا رزرو شده است.');
        if (reservedDelta > 0 && nextQuantity - currentReserved < reservedDelta - 0.000001)
            throw new common_1.ConflictException('موجودی قابل رزرو کافی نیست.');
        if (reservedDelta < 0 && movement.reservationKey && !reservationKeys.includes(movement.reservationKey)) {
            const alreadyApplied = Number(current.version) >= Number(movement.afterVersion);
            if (!alreadyApplied)
                throw new common_1.ConflictException('شناسه رزرو در مانده انبار پیدا نشد.');
        }
        let averageCostMinor = knownAverageCost ?? Number(current.averageCostMinor ?? 0);
        if (delta > 0 && Number(movement.unitCostMinor) > 0 && knownAverageCost === undefined) {
            averageCostMinor = Math.round(((Math.max(0, Number(current.quantityBase)) * averageCostMinor) + (delta * Number(movement.unitCostMinor))) /
                Math.max(nextQuantity, 0.000001));
        }
        const balanceUpdate = { $set: { quantityBase: nextQuantity, reservedQuantityBase: nextReserved, averageCostMinor, version: movement.afterVersion } };
        if (movement.reservationKey && reservedDelta > 0)
            balanceUpdate.$addToSet = { reservationKeys: movement.reservationKey };
        if (movement.reservationKey && reservedDelta < 0)
            balanceUpdate.$pull = { reservationKeys: movement.reservationKey };
        const result = await balances.updateOne({ _id: current._id, version: movement.beforeVersion, lockToken }, balanceUpdate);
        if (result.modifiedCount !== 1) {
            const latest = await balances.findById(current._id).lean().exec();
            if (latest && Number(latest.version) >= Number(movement.afterVersion)) {
                movement.status = 'applied';
                await movement.save();
                return;
            }
            throw new common_1.ConflictException('تغییر موجودی هم‌زمان انجام شده است؛ دوباره تلاش کنید.');
        }
        movement.status = 'applied';
        await movement.save();
    }
    async getProduct(request, id) {
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const product = await products.findOne({ _id: id, isActive: true, archivedAt: null }).lean().exec();
        if (!product)
            throw new common_1.NotFoundException('محصول فعال پیدا نشد.');
        await this.assertProducerProductAccess(request, product);
        return product;
    }
    async getProducerAllowedCoreCategoryIds(request) {
        const actor = request.actor;
        if (actor.authMethod !== 'sso' || !actor.coreMemberId || !actor.coreOrganizationId)
            return null;
        const authorization = await this.core.getProducerAuthorization(actor.coreMemberId, actor.coreOrganizationId);
        if (!authorization.isProducer)
            return null;
        if (!authorization.approved || !authorization.productCategoryCodes.length) {
            throw new ForbiddenException('مجوز تولیدکنندگی یا دسته‌بندی‌های مجاز این سازمان تأیید نشده است.');
        }
        const firstPage = await this.core.listCoreCatalog('categories', 1, 100);
        const categories = [...(Array.isArray(firstPage?.items) ? firstPage.items : [])];
        const pageCount = Math.ceil(Number(firstPage?.total ?? categories.length) / 100);
        for (let page = 2; page <= pageCount; page++) {
            const result = await this.core.listCoreCatalog('categories', page, 100);
            if (Array.isArray(result?.items))
                categories.push(...result.items);
        }
        const allowedCodes = new Set(authorization.productCategoryCodes.map(code => String(code).toUpperCase()));
        const roots = new Set(categories.filter((item) => allowedCodes.has(String(item.code ?? '').toUpperCase())).map((item) => String(item._id)));
        if (!roots.size)
            throw new ForbiddenException('دسته‌بندی‌های تأییدشده در کاتالوگ مرکزی پیدا نشدند.');
        return new Set(categories.filter((item) => roots.has(String(item._id)) ||
            (item.ancestorIds ?? []).some((id) => roots.has(String(id)))).map((item) => String(item._id)));
    }
    async getProducerAllowedProductIds(request) {
        const allowedCoreIds = await this.getProducerAllowedCoreCategoryIds(request);
        if (!allowedCoreIds)
            return null;
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const localCategories = await categories.find({ source: 'core', coreId: { $in: [...allowedCoreIds] }, archivedAt: null }).select('_id').lean().exec();
        if (!localCategories.length)
            return new Set();
        const rows = await products.find({ categoryId: { $in: localCategories.map((item) => item._id) }, archivedAt: null })
            .select('_id').lean().exec();
        return new Set(rows.map((item) => String(item._id)));
    }
    async assertProducerProductAccess(request, product) {
        const allowedCoreIds = await this.getProducerAllowedCoreCategoryIds(request);
        if (!allowedCoreIds)
            return;
        const categories = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCategory', catalog_schemas_1.BusinessCategorySchema, 'business_categories');
        const category = await categories.findById(product.categoryId).lean().exec();
        if (!category || category.source !== 'core' || !category.coreId || !allowedCoreIds.has(String(category.coreId))) {
            throw new ForbiddenException('مدیریت موجودی فقط برای محصولات دسته‌بندی‌شده در مجوز تولیدکننده مجاز است.');
        }
    }
    async getWarehouse(request, id) {
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        const warehouse = await warehouses.findOne({ _id: id, isActive: true, archivedAt: null }).lean().exec();
        if (!warehouse)
            throw new common_1.NotFoundException('انبار فعال پیدا نشد.');
        return warehouse;
    }
    async reserveMarketplaceOrder(request, invoice) {
        const orderId = String(invoice?.marketplaceSource?.orderId ?? '');
        if (invoice?.marketplaceSource?.provider !== 'dehaat' || !/^[a-f0-9]{64}$/i.test(orderId)) {
            throw new common_1.BadRequestException('شناسه سفارش بازارگاه برای رزرو موجودی معتبر نیست.');
        }
        const invoices = request.tenantConnection.collection('invoices');
        const current = await invoices.findOne({ _id: invoice._id });
        const status = String(current?.marketplaceSource?.inventoryReservationStatus ?? '');
        if (status === 'reserved' || status === 'consumed')
            return { status, orderId };
        if (status === 'failed' || status === 'released') {
            throw new common_1.ConflictException('رزرو موجودی این سفارش قبلاً ناموفق یا آزاد شده است؛ سفارش باید مجدداً بررسی شود.');
        }
        await invoices.updateOne({ _id: invoice._id, 'marketplaceSource.provider': 'dehaat' }, { $set: {
                'marketplaceSource.inventoryReservationId': orderId,
                'marketplaceSource.inventoryReservationStatus': 'reserving',
                'marketplaceSource.inventoryReservationStartedAt': new Date(),
            } });
        const completed = [];
        try {
            for (const item of invoice.items ?? []) {
                const productId = String(item.productId ?? '');
                const warehouseId = String(item.warehouseId ?? invoice.warehouseId ?? '');
                const itemId = String(item._id ?? '');
                const quantityBase = this.roundQuantity(Number(item.baseQuantity));
                if (!(0, mongoose_1.isObjectIdOrHexString)(productId) || !(0, mongoose_1.isObjectIdOrHexString)(warehouseId) ||
                    !/^[a-f0-9]{24}$/i.test(itemId) || !Number.isFinite(quantityBase) || quantityBase <= 0) {
                    throw new common_1.BadRequestException('یکی از اقلام سفارش برای رزرو موجودی معتبر نیست.');
                }
                const reservationKey = 'dehaat:' + orderId + ':' + itemId;
                await this.postMovement(request, {
                    productId,
                    warehouseId,
                    qualityCode: String(item.qualityCode ?? '0'),
                    qualityLabel: String(item.qualityLabel ?? 'طبقه‌بندی‌نشده'),
                    type: 'reserve',
                    quantityDeltaBase: 0,
                    reservedDeltaBase: quantityBase,
                    reservationKey,
                    unitCostMinor: 0,
                    idempotencyKey: 'dehaat-reserve:' + orderId + ':' + itemId,
                    referenceType: 'marketplace_order',
                    referenceId: orderId,
                    reason: 'رزرو موجودی سفارش دهات',
                    actorId: String(request.actor?.id || 'system:dehaat'),
                });
                completed.push({ productId, warehouseId, quantityBase, reservationKey, itemId });
            }
            await invoices.updateOne({ _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': 'reserving' }, { $set: {
                    'marketplaceSource.inventoryReservationStatus': 'reserved',
                    'marketplaceSource.inventoryReservedAt': new Date(),
                } });
            return { status: 'reserved', orderId, itemCount: completed.length };
        }
        catch (error) {
            for (const item of completed) {
                try {
                    await this.postMovement(request, {
                        productId: item.productId,
                        warehouseId: item.warehouseId,
                        qualityCode: String(invoice.items.find((line) => String(line._id) === item.itemId)?.qualityCode ?? '0'),
                        qualityLabel: String(invoice.items.find((line) => String(line._id) === item.itemId)?.qualityLabel ?? 'طبقه‌بندی‌نشده'),
                        type: 'release',
                        quantityDeltaBase: 0,
                        reservedDeltaBase: -item.quantityBase,
                        reservationKey: item.reservationKey,
                        unitCostMinor: 0,
                        idempotencyKey: 'dehaat-reserve-rollback:' + orderId + ':' + item.itemId,
                        referenceType: 'marketplace_order',
                        referenceId: orderId,
                        reason: 'آزادسازی رزرو ناقص سفارش دهات',
                        actorId: String(request.actor?.id || 'system:dehaat'),
                    });
                }
                catch (releaseError) {
                    this.logger.error('Failed to release partial marketplace reservation for order ' + orderId + ': ' +
                        (releaseError instanceof Error ? releaseError.message : 'Unknown error'));
                }
            }
            await invoices.updateOne({ _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': 'reserving' }, { $set: {
                    'marketplaceSource.inventoryReservationStatus': 'failed',
                    'marketplaceSource.inventoryReservationFailedAt': new Date(),
                    'marketplaceSource.inventoryReservationError': (error instanceof Error ? error.message : 'Unknown error').slice(0, 500),
                } });
            throw error;
        }
    }
    async consumeMarketplaceOrder(request, invoice) {
        const orderId = String(invoice?.marketplaceSource?.orderId ?? '');
        if (invoice?.marketplaceSource?.provider !== 'dehaat' || !/^[a-f0-9]{64}$/i.test(orderId)) {
            throw new common_1.BadRequestException('شناسه سفارش بازارگاه برای مصرف موجودی معتبر نیست.');
        }
        const invoices = request.tenantConnection.collection('invoices');
        const current = await invoices.findOne({ _id: invoice._id });
        const status = String(current?.marketplaceSource?.inventoryReservationStatus ?? '');
        if (status === 'consumed')
            return [];
        if (status !== 'reserved')
            throw new common_1.ConflictException('پیش از تحویل سفارش، رزرو معتبر موجودی الزامی است.');
        const movements = [];
        for (const item of invoice.items ?? []) {
            const productId = String(item.productId ?? '');
            const warehouseId = String(item.warehouseId ?? invoice.warehouseId ?? '');
            const itemId = String(item._id ?? '');
            const quantityBase = this.roundQuantity(Number(item.baseQuantity));
            const reservationKey = 'dehaat:' + orderId + ':' + itemId;
            const movement = await this.postMovement(request, {
                productId,
                warehouseId,
                qualityCode: String(item.qualityCode ?? '0'),
                qualityLabel: String(item.qualityLabel ?? 'طبقه‌بندی‌نشده'),
                type: 'sale',
                quantityDeltaBase: -quantityBase,
                reservedDeltaBase: -quantityBase,
                reservationKey,
                unitCostMinor: 0,
                idempotencyKey: 'dehaat-consume:' + orderId + ':' + itemId,
                referenceType: 'marketplace_order',
                referenceId: orderId,
                reason: 'تحویل سفارش دهات به راننده و خروج از انبار',
                actorId: String(request.actor?.id || 'system:dehaat'),
            });
            movements.push(movement);
        }
        await invoices.updateOne({ _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': 'reserved' }, { $set: {
                'marketplaceSource.inventoryReservationStatus': 'consumed',
                'marketplaceSource.inventoryConsumedAt': new Date(),
            } });
        return movements;
    }
    async releaseMarketplaceOrder(request, invoice) {
        const orderId = String(invoice?.marketplaceSource?.orderId ?? '');
        if (invoice?.marketplaceSource?.provider !== 'dehaat' || !/^[a-f0-9]{64}$/i.test(orderId)) {
            throw new common_1.BadRequestException('شناسه سفارش بازارگاه برای آزادسازی موجودی معتبر نیست.');
        }
        const invoices = request.tenantConnection.collection('invoices');
        const current = await invoices.findOne({ _id: invoice._id });
        const status = String(current?.marketplaceSource?.inventoryReservationStatus ?? '');
        if (status === 'released')
            return { status, orderId };
        if (status === 'consumed')
            throw new common_1.ConflictException('موجودی سفارش تحویل‌شده قابل آزادسازی نیست.');
        if (!['reserved', 'reserving', 'failed'].includes(status))
            return { status: status || 'not_reserved', orderId };
        const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
        for (const item of invoice.items ?? []) {
            const productId = String(item.productId ?? '');
            const warehouseId = String(item.warehouseId ?? invoice.warehouseId ?? '');
            const itemId = String(item._id ?? '');
            const quantityBase = this.roundQuantity(Number(item.baseQuantity));
            const reservationKey = 'dehaat:' + orderId + ':' + itemId;
            const activeReservation = await balances.exists({
                productId: new mongoose_1.Types.ObjectId(productId), warehouseId: new mongoose_1.Types.ObjectId(warehouseId),
                qualityCode: String(item.qualityCode ?? '0'), reservationKeys: reservationKey,
            }).exec();
            if (!activeReservation)
                continue;
            await this.postMovement(request, {
                productId,
                warehouseId,
                qualityCode: String(item.qualityCode ?? '0'),
                qualityLabel: String(item.qualityLabel ?? 'طبقه‌بندی‌نشده'),
                type: 'release',
                quantityDeltaBase: 0,
                reservedDeltaBase: -quantityBase,
                reservationKey,
                unitCostMinor: 0,
                idempotencyKey: 'dehaat-release:' + orderId + ':' + itemId,
                referenceType: 'marketplace_order',
                referenceId: orderId,
                reason: 'آزادسازی موجودی سفارش لغوشده دهات',
                actorId: String(request.actor?.id || 'system:dehaat'),
            });
        }
        await invoices.updateOne({ _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': { $in: ['reserved', 'reserving', 'failed'] } }, { $set: {
                'marketplaceSource.inventoryReservationStatus': 'released',
                'marketplaceSource.inventoryReleasedAt': new Date(),
            } });
        return { status: 'released', orderId };
    }
    toBaseQuantity(product, quantity, unitCode) {
        if (!Number.isFinite(quantity) || quantity <= 0)
            throw new common_1.BadRequestException('مقدار کالا باید بیشتر از صفر باشد.');
        if (unitCode === product.baseUnitCode)
            return this.roundQuantity(quantity);
        if (unitCode === product.secondaryUnitCode && product.secondaryToBaseNumerator && product.secondaryToBaseDenominator) {
            return this.roundQuantity(quantity * Number(product.secondaryToBaseNumerator) / Number(product.secondaryToBaseDenominator));
        }
        throw new common_1.BadRequestException('واحد انتخاب‌شده برای این محصول تعریف نشده است.');
    }
    roundQuantity(value) {
        return Math.round(value * 1_000_000) / 1_000_000;
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.InventoryService = InventoryService;
exports.InventoryService = InventoryService = InventoryService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_integration_service_1.CoreIntegrationService, accounting_service_1.AccountingService])
], InventoryService);
//# sourceMappingURL=inventory.service.js.map