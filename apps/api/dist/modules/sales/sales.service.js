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
exports.SalesService = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const mongoose_1 = require("mongoose");
const tenant_model_1 = require("../../common/tenant-model");
const accounting_service_1 = require("../accounting/accounting.service");
const catalog_service_1 = require("../catalog/catalog.service");
const catalog_schemas_1 = require("../catalog/catalog.schemas");
const customer_schema_1 = require("../customers/customer.schema");
const inventory_service_1 = require("../inventory/inventory.service");
const core_integration_service_1 = require("../core-integration/core-integration.service");
const inventory_schemas_1 = require("../inventory/inventory.schemas");
const sales_schemas_1 = require("./sales.schemas");
let SalesService = class SalesService {
    catalog;
    inventory;
    accounting;
    core;
    constructor(catalog, inventory, accounting, core) {
        this.catalog = catalog;
        this.inventory = inventory;
        this.accounting = accounting;
        this.core = core;
    }
    async businessNotifications(request) {
        const inbox = request.tenantConnection.collection('business_notifications');
        let sourceAvailable = true;
        try {
            const orders = await this.core.listCoreSellerOrders(String(request.tenant.businessId));
            const operations = [];
            const add = (code, kind, occurredAt) => {
                const date = new Date(String(occurredAt || ''));
                const id = code + ':' + kind;
                operations.push({ updateOne: { filter: { _id: id }, update: { $setOnInsert: {
                                orderCode: code, kind, occurredAt: Number.isFinite(date.getTime()) ? date : new Date(), readBy: [],
                            } }, upsert: true } });
            };
            for (const row of orders.items ?? []) {
                const code = String(row.order?.orderCode ?? '');
                if (!/^[A-Za-z0-9-]{1,80}$/.test(code))
                    continue;
                add(code, 'order.created', row.order?.placedAt);
                const status = String(row.meta?.orderStatus ?? '');
                if (['accepted', 'preparing', 'ready_for_dispatch', 'in_fulfillment', 'partially_delivered', 'delivered', 'closed', 'rejected', 'cancelled', 'return_requested', 'returned'].includes(status)) {
                    add(code, 'order.' + status, row.meta?.updatedAt || row.meta?.occurredAt);
                }
                if (row.meta?.paymentStatus === 'paid')
                    add(code, 'order.paid', row.meta?.updatedAt || row.order?.placedAt);
            }
            if (operations.length)
                await inbox.bulkWrite(operations, { ordered: false });
        }
        catch (error) {
            // Another request may insert the same immutable notification concurrently.
            if (error?.code !== 11000)
                sourceAvailable = false;
        }
        const actorId = String(request.actor.id);
        const [rows, unreadCount] = await Promise.all([
            inbox.find({}).sort({ occurredAt: -1, _id: -1 }).limit(100).toArray(),
            inbox.countDocuments({ readBy: { $ne: actorId } }),
        ]);
        return { sourceAvailable, unreadCount, items: rows.map(row => ({
                id: String(row._id), orderCode: row.orderCode, kind: row.kind, occurredAt: row.occurredAt,
                read: (row.readBy ?? []).includes(actorId),
            })) };
    }
    async readBusinessNotifications(request, id) {
        if (id && !/^[A-Za-z0-9-]{1,80}:order\.[a-z_]+$/.test(id))
            throw new common_1.BadRequestException('شناسه اعلان معتبر نیست.');
        const inbox = request.tenantConnection.collection('business_notifications');
        const actorId = String(request.actor.id);
        await inbox.updateMany({ ...(id ? { _id: id } : {}), readBy: { $ne: actorId } }, { $addToSet: { readBy: actorId } });
        return { ok: true };
    }
    async listCoreMarketplaceOrders(request) {
        const businessId = String(request.tenant.businessId);
        const result = await this.core.listCoreSellerOrders(businessId);
        // The table filters the complete seller order list.
        while (result.items.length < Number(result.total || 0) && result.items.length < 100000) {
            const page = await this.core.listCoreSellerOrders(businessId, result.items.length);
            if (!page.items?.length)
                break;
            result.items.push(...page.items);
        }
        for (const row of result.items ?? []) {
            if (!['delivered', 'closed'].includes(String(row.meta?.orderStatus)) ||
                row.meta?.fulfillmentStatus !== 'fulfilled')
                continue;
            try {
                await this.reconcileCoreDeliveredInventory(request, row);
            }
            catch (error) {
                row.inventoryReconciliationError = error instanceof Error ? error.message : 'تطبیق موجودی ناموفق بود.';
            }
        }
        return result;
    }
    async reconcileCoreDeliveredInventory(request, detail) {
        if (!['delivered', 'closed'].includes(String(detail.meta?.orderStatus)) ||
            detail.meta?.fulfillmentStatus !== 'fulfilled')
            return;
        const code = String(detail.order?.orderCode ?? '');
        if (!/^[A-Za-z0-9-]{1,80}$/.test(code))
            throw new common_1.BadRequestException('شماره سفارش معتبر نیست.');
        const balances = request.tenantConnection.collection('inventory_balances');
        const movements = request.tenantConnection.collection('inventory_movements');
        for (const line of detail.items ?? []) {
            const productId = String(line.offerId ?? '');
            const lineNo = String(line.lineNo ?? '');
            if (!(0, mongoose_1.isObjectIdOrHexString)(productId) || !/^\d+$/.test(lineNo)) {
                throw new common_1.ConflictException('شناسه قلم سفارش برای مصرف رزرو معتبر نیست.');
            }
            const key = 'core-order:' + code + ':' + lineNo;
            const idempotencyKey = key + ':consume';
            if (await movements.findOne({ idempotencyKey, status: 'applied' }))
                continue;
            const balance = await balances.findOne({ productId: new mongoose_1.Types.ObjectId(productId), reservationKeys: key });
            if (!balance)
                throw new common_1.ConflictException('رزرو این قلم پیدا نشد؛ تطبیق گردش انبار لازم است.');
            const quantity = Math.round(Number(line.quantityMilli) / 1000 *
                Number(line.unitConversionNumerator ?? 1) / Number(line.unitConversionDenominator ?? 1) * 1e6) / 1e6;
            if (!Number.isFinite(quantity) || quantity <= 0)
                throw new common_1.ConflictException('مقدار قلم سفارش معتبر نیست.');
            await this.inventory.postMovement(request, {
                productId, warehouseId: String(balance.warehouseId), type: 'sale',
                quantityDeltaBase: -quantity, reservedDeltaBase: -quantity, reservationKey: key,
                unitCostMinor: 0, idempotencyKey, referenceType: 'marketplace_order', referenceId: code,
                reason: 'خروج موجودی سفارش تحویل‌شده دهات ' + code, actorId: String(request.actor.id),
            });
        }
        if (detail.meta?.paymentStatus === 'paid') {
            const journals = request.tenantConnection.collection('journal_entries');
            const sale = await journals.findOne({ sourceType: 'core_marketplace_sale', sourceId: code, sourceEvent: 'issue' });
            if (sale && (detail.meta?.producerSettlementStatus !== 'posted' ||
                await journals.findOne({ sourceType: 'core_marketplace_settlement', sourceId: code, sourceEvent: 'posted' })))
                return;
            const applied = await movements.find({ referenceType: 'marketplace_order', referenceId: code, type: 'sale', status: 'applied' }).toArray();
            if (applied.length !== (detail.items || []).length || !applied.length)
                throw new common_1.ConflictException('گردش خروج کالا برای سند فروش کامل نیست.');
            let cogs = 0;
            for (const movement of applied) {
                const cost = Number(movement.unitCostMinor), qty = Math.abs(Number(movement.quantityDeltaBase));
                if (!Number.isSafeInteger(cost) || cost <= 0 || !Number.isFinite(qty) || qty <= 0)
                    throw new common_1.ConflictException('بهای تمام‌شده یکی از اقلام مشخص نیست؛ ابتدا بهای موجودی را اصلاح کنید.');
                cogs += Math.round(cost * qty);
            }
            if (!Number.isSafeInteger(cogs))
                throw new common_1.ConflictException('بهای تمام‌شده معتبر نیست.');
            await this.accounting.postCoreMarketplaceSale(request, detail, cogs);
        }
    }
    async syncCoreFinancialOrders(request) {
        const businessId = String(request.tenant.businessId), warnings = request.tenantConnection.collection('finance_sync_warnings');
        let skip = 0, checked = 0, failed = 0;
        while (true) {
            const page = await this.core.listCoreSellerOrders(businessId, skip, 100);
            for (const row of page.items || []) {
                if (!['delivered', 'closed'].includes(String(row.meta?.orderStatus)) || row.meta?.fulfillmentStatus !== 'fulfilled' || row.meta?.paymentStatus !== 'paid')
                    continue;
                const code = String(row.order?.orderCode || '');
                if (!/^[A-Za-z0-9-]{1,80}$/.test(code))
                    continue;
                checked++;
                try {
                    await this.reconcileCoreDeliveredInventory(request, row);
                    await warnings.deleteOne({ _id: code });
                }
                catch (error) {
                    failed++;
                    await warnings.updateOne({ _id: code }, { $set: { orderCode: code, message: error instanceof Error ? error.message : 'خطای تطبیق مالی', updatedAt: new Date() } }, { upsert: true });
                }
            }
            const count = page.items?.length || 0;
            skip += count;
            if (!count || skip >= Number(page.total || 0))
                break;
        }
        return { checked, failed };
    }
    getCoreMarketplaceOrder(request, orderCode) {
        if (!/^[A-Za-z0-9-]{1,80}$/.test(orderCode))
            throw new common_1.BadRequestException('شماره سفارش معتبر نیست.');
        return this.core.getCoreSellerOrder(String(request.tenant.businessId), orderCode);
    }
    async confirmCoreMarketplacePickup(request, orderCode, code) {
        if (!/^[A-Za-z0-9-]{1,80}$/.test(orderCode) || !/^\d{6}$/.test(code)) {
            throw new common_1.BadRequestException('شماره سفارش یا کد شش‌رقمی تحویل معتبر نیست.');
        }
        const businessId = String(request.tenant.businessId);
        const detail = await this.core.getCoreSellerOrder(businessId, orderCode);
        if (detail.order?.shippingMethod !== 'customer_pickup' || detail.meta?.paymentStatus !== 'paid' ||
            !['ready_for_dispatch', 'in_fulfillment'].includes(String(detail.meta?.orderStatus)) ||
            !['ready', 'fulfilled'].includes(String(detail.meta?.fulfillmentStatus))) {
            throw new common_1.ConflictException('این سفارش هنوز آماده تحویل حضوری نیست.');
        }
        const result = await this.core.confirmBusinessPickup(businessId, orderCode, code);
        // Delivery is already confirmed in Core. A failed inventory reconciliation
        // can be retried safely when the order list is refreshed.
        try {
            await this.reconcileCoreDeliveredInventory(request, await this.core.getCoreSellerOrder(businessId, orderCode));
        }
        catch (error) {
            return { ...result, inventoryReconciliationError: error instanceof Error ? error.message : 'تطبیق موجودی ناموفق بود.' };
        }
        return result;
    }
    async updateCoreMarketplaceOrder(request, orderCode, toStatus) {
        if (!/^[A-Za-z0-9-]{1,80}$/.test(orderCode) || !['accepted', 'rejected', 'preparing', 'ready_for_dispatch'].includes(toStatus)) {
            throw new common_1.BadRequestException('شماره یا مرحله سفارش معتبر نیست.');
        }
        const businessId = String(request.tenant.businessId);
        const detail = await this.core.getCoreSellerOrder(businessId, orderCode);
        const currentStatus = String(detail.meta?.orderStatus ?? 'pending_acceptance');
        const allowed = {
            pending_acceptance: ['accepted', 'rejected'], accepted: ['preparing'], preparing: ['ready_for_dispatch'],
        };
        if (!allowed[currentStatus]?.includes(toStatus))
            throw new common_1.ConflictException('مرحله فعلی سفارش اجازه این تغییر را نمی‌دهد.');
        if (toStatus === 'accepted' && detail.order?.paymentTerms === 'prepaid' && detail.meta?.paymentStatus !== 'paid') {
            throw new common_1.ConflictException('پرداخت مشتری هنوز کامل نشده است.');
        }
        const reserved = [];
        if (toStatus === 'accepted') {
            const productCollection = request.tenantConnection.collection('business_products');
            const balanceCollection = request.tenantConnection.collection('inventory_balances');
            const warehouseCollection = request.tenantConnection.collection('warehouses');
            try {
                for (const line of detail.items ?? []) {
                    const productId = String(line.offerId ?? '');
                    const product = (0, mongoose_1.isObjectIdOrHexString)(productId)
                        ? await productCollection.findOne({ _id: new mongoose_1.Types.ObjectId(productId), coreProductId: String(line.productId),
                            coreQualityCode: String(line.qualityCode), isActive: true, archivedAt: null }) : null;
                    if (!product)
                        throw new common_1.ConflictException('محصول یا کیفیت سفارش با کالای کسب‌وکار تطابق ندارد.');
                    const numerator = Number(line.unitConversionNumerator ?? 1);
                    const denominator = Number(line.unitConversionDenominator ?? 1);
                    const quantity = Number(line.quantityMilli) / 1000 * numerator / denominator;
                    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(numerator) || denominator <= 0 ||
                        String(line.baseUnitCode ?? '').toLowerCase() !== String(product.baseUnitCode ?? '').toLowerCase()) {
                        throw new common_1.ConflictException('واحد یا مقدار سفارش با محصول کسب‌وکار سازگار نیست.');
                    }
                    const balances = await balanceCollection.find({ productId: product._id }).toArray();
                    let selected = null;
                    for (const balance of balances) {
                        const warehouse = await warehouseCollection.findOne({ _id: balance.warehouseId, isActive: true, archivedAt: null });
                        if (warehouse && Number(balance.quantityBase ?? 0) - Number(balance.reservedQuantityBase ?? 0) + 0.000001 >= quantity) {
                            selected = balance;
                            break;
                        }
                    }
                    if (!selected)
                        throw new common_1.ConflictException('موجودی آزاد این کالا برای پذیرش سفارش کافی نیست.');
                    const key = 'core-order:' + orderCode + ':' + String(line.lineNo);
                    await this.inventory.postMovement(request, { productId, warehouseId: String(selected.warehouseId), type: 'reserve',
                        quantityDeltaBase: 0, reservedDeltaBase: quantity, reservationKey: key, unitCostMinor: 0,
                        idempotencyKey: key + ':reserve', referenceType: 'marketplace_order', referenceId: orderCode,
                        reason: 'رزرو سفارش دهات ' + orderCode, actorId: request.actor.id });
                    reserved.push({ productId, warehouseId: String(selected.warehouseId), quantity, key });
                }
            }
            catch (error) {
                for (const item of reserved.reverse())
                    await this.inventory.postMovement(request, {
                        productId: item.productId, warehouseId: item.warehouseId, type: 'release', quantityDeltaBase: 0,
                        reservedDeltaBase: -item.quantity, reservationKey: item.key, unitCostMinor: 0,
                        idempotencyKey: item.key + ':release', referenceType: 'marketplace_order', referenceId: orderCode,
                        reason: 'بازگشت رزرو سفارش ناموفق دهات', actorId: request.actor.id,
                    }).catch(() => undefined);
                throw error;
            }
        }
        try {
            return await this.core.updateCoreSellerOrderStatus(businessId, orderCode, {
                toStatus, idempotencyKey: 'business:' + businessId + ':' + orderCode + ':' + toStatus,
            });
        }
        catch (error) {
            if (reserved.length) {
                const latest = await this.core.getCoreSellerOrder(businessId, orderCode).catch(() => null);
                if (latest?.meta?.orderStatus === 'pending_acceptance') {
                    for (const item of reserved.reverse())
                        await this.inventory.postMovement(request, {
                            productId: item.productId, warehouseId: item.warehouseId, type: 'release', quantityDeltaBase: 0,
                            reservedDeltaBase: -item.quantity, reservationKey: item.key, unitCostMinor: 0,
                            idempotencyKey: item.key + ':release', referenceType: 'marketplace_order', referenceId: orderCode,
                            reason: 'بازگشت رزرو سفارش ردشده', actorId: request.actor.id,
                        }).catch(() => undefined);
                }
            }
            throw error;
        }
    }
    async createCart(request, input) {
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        const carts = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCart', sales_schemas_1.CartSchema, 'carts');
        const customer = await customers.findOne({ _id: input.customerId, isActive: true, archivedAt: null }).lean().exec();
        if (!customer)
            throw new common_1.BadRequestException('مشتری فعال پیدا نشد.');
        const warehouse = await warehouses.findOne({ _id: input.warehouseId, isActive: true, archivedAt: null }).lean().exec();
        if (!warehouse)
            throw new common_1.BadRequestException('انبار فعال پیدا نشد.');
        const existing = await carts.findOne({ customerId: input.customerId, status: 'open' }).exec();
        if (existing) {
            if (String(existing.warehouseId) === String(input.warehouseId) &&
                input.taxRateBps !== undefined &&
                Number(existing.taxRateBps) !== input.taxRateBps) {
                this.applyCartTaxRate(existing, input.taxRateBps);
                await existing.save();
            }
            return existing;
        }
        const settings = await request.tenantConnection.collection('business_settings').findOne({ _id: 'default' });
        const taxRateBps = Number(input.taxRateBps ?? settings?.taxRateBps ?? 0);
        this.assertTaxRateBps(taxRateBps);
        try {
            return await carts.create({
                customerId: input.customerId,
                warehouseId: input.warehouseId,
                status: 'open',
                taxRateBps,
                items: [],
                currencyCode: settings?.currencyCode ?? 'IRR',
                createdBy: request.actor.id,
            });
        }
        catch (error) {
            if (this.isDuplicateKey(error)) {
                const duplicate = await carts.findOne({ customerId: input.customerId, status: 'open' }).exec();
                if (duplicate) {
                    if (String(duplicate.warehouseId) === String(input.warehouseId) &&
                        input.taxRateBps !== undefined &&
                        Number(duplicate.taxRateBps) !== input.taxRateBps) {
                        this.applyCartTaxRate(duplicate, input.taxRateBps);
                        await duplicate.save();
                    }
                    return duplicate;
                }
            }
            throw error;
        }
    }
    async getCart(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('سبد خرید پیدا نشد.');
        const carts = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCart', sales_schemas_1.CartSchema, 'carts');
        const cart = await carts.findById(id).lean().exec();
        if (!cart)
            throw new common_1.NotFoundException('سبد خرید پیدا نشد.');
        return cart;
    }
    async addCartItem(request, cartId, input) {
        const cart = await this.getCartDocument(request, cartId);
        this.assertOpenCart(cart);
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        let product = await products.findOne({ _id: input.productId, isActive: true, archivedAt: null }).lean().exec();
        if (!product)
            throw new common_1.NotFoundException('محصول فعال پیدا نشد.');
        const quality = await this.inventory.resolveProductQuality(request, product, input.qualityCode);
        const qualityCode = quality.code;
        const qualityLabel = quality.label;
        const quantity = Number(input.quantity);
        const baseQuantity = this.inventory.toBaseQuantity(product, quantity, input.unitCode);
        const tierCode = input.priceTierCode ?? 'retail';
        if (input.manualBasePriceMinor != null) {
            if (tierCode !== 'retail' || !Number.isSafeInteger(input.manualBasePriceMinor) || input.manualBasePriceMinor < 1) {
                throw new common_1.BadRequestException('قیمت پایه دستی معتبر نیست.');
            }
            const proposedUnitPrice = Math.round(input.manualBasePriceMinor * baseQuantity / quantity);
            const proposedGross = Math.round(quantity * proposedUnitPrice);
            const discount = Number(input.discountMinor ?? 0);
            if (!Number.isSafeInteger(proposedUnitPrice) || !Number.isSafeInteger(proposedGross) ||
                !Number.isSafeInteger(discount) || discount < 0 || discount > proposedGross) {
                throw new common_1.BadRequestException('مبلغ یا تخفیف ردیف معتبر نیست.');
            }
            const updated = await this.catalog.updateProduct(request, input.productId, {
                prices: [{ tierCode: 'retail', amountMinor: input.manualBasePriceMinor, minQuantity: 0 }],
            }, true);
            product = updated.toObject();
        }
        const tier = this.resolveProductPrice(product, tierCode, baseQuantity, String(cart.customerId), String(cart.warehouseId));
        if (!tier)
            throw new common_1.BadRequestException('برای این محصول در سطح قیمت انتخاب‌شده قیمت تعریف نشده است.');
        const factor = baseQuantity / quantity;
        const unitPriceMinor = Math.round(Number(tier.amountMinor) * factor);
        const grossMinor = Math.round(quantity * unitPriceMinor);
        const discountMinor = Number(input.discountMinor ?? 0);
        if (!Number.isSafeInteger(discountMinor) || discountMinor < 0 || discountMinor > grossMinor) {
            throw new common_1.BadRequestException('مبلغ تخفیف از مبلغ ردیف بیشتر است یا معتبر نیست.');
        }
        const settings = cart.taxRateBps == null && !cart.items?.length
            ? await request.tenantConnection.collection('business_settings').findOne({ _id: 'default' })
            : null;
        const taxRateBps = Number(cart.taxRateBps ?? cart.items?.[0]?.taxRateBps ?? settings?.taxRateBps ?? 0);
        this.assertTaxRateBps(taxRateBps);
        cart.taxRateBps = taxRateBps;
        const taxMinor = Math.round((grossMinor - discountMinor) * taxRateBps / 10_000);
        const conversionNumerator = input.unitCode === product.baseUnitCode ? 1 : Number(product.secondaryToBaseNumerator);
        const conversionDenominator = input.unitCode === product.baseUnitCode ? 1 : Number(product.secondaryToBaseDenominator);
        cart.items.push({
            productId: product._id,
            name: product.name,
            productSku: product.sku,
            sku: product.sku + qualityCode,
            qualityCode,
            qualityLabel,
            imageUrl: product.imageUrl,
            quantity,
            unitCode: input.unitCode,
            baseUnitCode: product.baseUnitCode,
            baseQuantity,
            conversionNumerator,
            conversionDenominator,
            priceTierCode: tierCode,
            unitPriceMinor,
            priceRuleSnapshot: this.buildPriceRuleSnapshot(tier, product.currencyCode, baseQuantity),
            grossMinor,
            discountMinor,
            taxRateBps,
            taxMinor,
            totalMinor: grossMinor - discountMinor + taxMinor,
            currencyCode: product.currencyCode,
        });
        this.recalculateCart(cart);
        cart.markModified('items');
        await cart.save();
        return cart;
    }
    async updateCartItem(request, cartId, itemId, input) {
        const cart = await this.getCartDocument(request, cartId);
        this.assertOpenCart(cart);
        const item = cart.items.id(itemId);
        if (!item)
            throw new common_1.NotFoundException('ردیف سبد خرید پیدا نشد.');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const product = await products.findOne({ _id: item.productId, isActive: true, archivedAt: null }).lean().exec();
        if (!product)
            throw new common_1.NotFoundException('محصول فعال پیدا نشد.');
        if (!await request.tenantConnection.collection('business_categories').findOne({ _id: product.categoryId, isActive: true, archivedAt: null }))
            throw new common_1.NotFoundException('دسته‌بندی محصول فعال نیست.');
        const quantity = input.quantity ?? Number(item.quantity);
        const unitCode = input.unitCode ?? item.unitCode;
        const tierCode = input.priceTierCode ?? item.priceTierCode;
        const quality = await this.inventory.resolveProductQuality(request, product, input.qualityCode ?? item.qualityCode);
        const qualityCode = quality.code;
        const qualityLabel = quality.label;
        const discountMinor = input.discountMinor ?? Number(item.discountMinor);
        const baseQuantity = this.inventory.toBaseQuantity(product, quantity, unitCode);
        const tier = this.resolveProductPrice(product, tierCode, baseQuantity, String(cart.customerId), String(cart.warehouseId));
        if (!tier)
            throw new common_1.BadRequestException('قیمت انتخاب‌شده برای محصول تعریف نشده است.');
        const factor = baseQuantity / quantity;
        const unitPriceMinor = Math.round(Number(tier.amountMinor) * factor);
        const grossMinor = Math.round(quantity * unitPriceMinor);
        if (!Number.isSafeInteger(discountMinor) || discountMinor < 0 || discountMinor > grossMinor) {
            throw new common_1.BadRequestException('مبلغ تخفیف ردیف معتبر نیست.');
        }
        const taxRateBps = Number(cart.taxRateBps ?? item.taxRateBps ?? 0);
        this.assertTaxRateBps(taxRateBps);
        const taxMinor = Math.round((grossMinor - discountMinor) * taxRateBps / 10_000);
        item.taxRateBps = taxRateBps;
        item.quantity = quantity;
        item.unitCode = unitCode;
        item.productSku = product.sku;
        item.sku = product.sku + qualityCode;
        item.qualityCode = qualityCode;
        item.qualityLabel = qualityLabel;
        item.baseQuantity = baseQuantity;
        item.conversionNumerator = unitCode === product.baseUnitCode ? 1 : Number(product.secondaryToBaseNumerator);
        item.conversionDenominator = unitCode === product.baseUnitCode ? 1 : Number(product.secondaryToBaseDenominator);
        item.priceTierCode = tierCode;
        item.unitPriceMinor = unitPriceMinor;
        item.priceRuleSnapshot = this.buildPriceRuleSnapshot(tier, product.currencyCode, baseQuantity);
        item.grossMinor = grossMinor;
        item.discountMinor = discountMinor;
        item.taxMinor = taxMinor;
        item.totalMinor = grossMinor - discountMinor + taxMinor;
        this.recalculateCart(cart);
        cart.markModified('items');
        await cart.save();
        return cart;
    }
    async removeCartItem(request, cartId, itemId) {
        const cart = await this.getCartDocument(request, cartId);
        this.assertOpenCart(cart);
        const item = cart.items.id(itemId);
        if (!item)
            throw new common_1.NotFoundException('ردیف سبد خرید پیدا نشد.');
        item.deleteOne();
        this.recalculateCart(cart);
        await cart.save();
        return cart;
    }
    async convertCart(request, cartId, idempotencyKey) {
        if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 180) {
            throw new common_1.BadRequestException('هدر Idempotency-Key الزامی و باید بین ۸ تا ۱۸۰ کاراکتر باشد.');
        }
        const cart = await this.getCartDocument(request, cartId);
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        const existing = await invoices.findOne({ $or: [{ sourceCartId: cart._id }, { idempotencyKey }] }).lean().exec();
        if (existing)
            return existing;
        this.assertOpenCart(cart);
        if (!cart.items?.length)
            throw new common_1.BadRequestException('سبد خرید خالی است.');
        // Refresh line snapshots at conversion so carts created before quality support
        // also receive the current immutable base SKU plus their selected quality code.
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        for (const item of cart.items) {
            const product = await products.findOne({ _id: item.productId, isActive: true, archivedAt: null }).select('sku categoryId').lean().exec();
            if (!product)
                throw new common_1.NotFoundException('یکی از محصولات سبد دیگر فعال نیست؛ سبد را به‌روزرسانی کنید.');
            const quality = await this.inventory.resolveProductQuality(request, product, item.qualityCode, true);
            item.productSku = product.sku;
            item.sku = product.sku + quality.code;
            item.qualityCode = quality.code;
            item.qualityLabel = quality.label;
        }
        cart.markModified('items');
        await cart.save();
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const customer = await customers.findById(cart.customerId).lean().exec();
        if (!customer)
            throw new common_1.NotFoundException('مشتری فاکتور پیدا نشد.');
        await invoices.init();
        const settings = await request.tenantConnection.collection('business_settings').findOne({ _id: 'default' });
        const storeCode = String(settings?.storeCode ?? '').trim().toUpperCase();
        if (!/^[A-Z0-9]{2,6}$/.test(storeCode)) {
            throw new common_1.BadRequestException('کد اختصاری فروشگاه را ابتدا در تنظیمات کسب‌وکار ثبت کنید.');
        }
        const yearCode = this.persianYearCode(new Date());
        const prefix = storeCode + yearCode;
        const latest = await invoices.findOne({ number: new RegExp('^' + prefix + '\\d{6}$') }).sort({ number: -1 }).lean().exec();
        const initialSequence = Number(String(latest?.number ?? '').slice(prefix.length)) || 0;
        const sequence = await this.nextSequence(request, 'invoice:' + prefix, initialSequence);
        if (sequence > 999999)
            throw new common_1.BadRequestException('ظرفیت شمارنده شش‌رقمی فاکتور برای سال جاری تکمیل شده است.');
        const number = prefix + String(sequence).padStart(6, '0');
        try {
            const invoice = await invoices.create({
                number,
                idempotencyKey,
                sourceCartId: cart._id,
                customerId: cart.customerId,
                customerSnapshot: {
                    displayName: customer.displayName,
                    phone: customer.phone ?? customer.mobile,
                    email: customer.email,
                    address: customer.address,
                    nationalId: customer.nationalId,
                    economicCode: customer.economicCode,
                },
                warehouseId: cart.warehouseId,
                status: 'draft',
                items: cart.items.map((item) => item.toObject ? item.toObject() : item),
                subtotalMinor: cart.subtotalMinor,
                discountMinor: cart.discountMinor,
                taxMinor: cart.taxMinor,
                taxRateBps: Number(cart.taxRateBps ?? cart.items?.[0]?.taxRateBps ?? 0),
                totalMinor: cart.totalMinor,
                paidMinor: 0,
                dueMinor: cart.totalMinor,
                currencyCode: cart.currencyCode,
                createdBy: request.actor.id,
            });
            cart.status = 'converted';
            cart.convertedAt = new Date();
            cart.invoiceId = invoice._id;
            await cart.save();
            return invoice;
        }
        catch (error) {
            if (this.isDuplicateKey(error)) {
                const duplicate = await invoices.findOne({ $or: [{ sourceCartId: cart._id }, { idempotencyKey }] }).lean().exec();
                if (duplicate)
                    return duplicate;
                throw new common_1.ConflictException('تبدیل سبد خرید هم‌زمان انجام شده است.');
            }
            throw error;
        }
    }
    async marketplaceOrderDiagnostics(request, orderNumber) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new common_1.ConflictException('پایگاه داده کسب‌وکار آماده نیست.');
        const filter = orderNumber ? { orderNumber } : {};
        const [state, logs, invoices, liveOrders] = await Promise.all([
            db.collection('marketplaceOrderSyncState').findOne({ _id: 'default' }),
            db.collection('marketplaceOrderSyncLogs')
                .find(filter).sort({ occurredAt: -1, _id: -1 }).limit(30).toArray(),
            db.collection('invoices')
                .find({
                'marketplaceSource.provider': 'dehaat',
                ...(orderNumber ? { 'marketplaceSource.orderNumber': orderNumber } : {}),
            }, { projection: { number: 1, status: 1, createdAt: 1, totalMinor: 1, currencyCode: 1, marketplaceSource: 1 } })
                .sort({ createdAt: -1, _id: -1 }).limit(orderNumber ? 3 : 10).toArray(),
            this.core.listCoreSellerOrders(String(request.tenant.businessId)).catch(() => null),
        ]);
        let core = null;
        if (orderNumber) {
            try {
                core = await this.core.diagnoseBusinessMarketplaceOrder(String(request.tenant.businessId), orderNumber);
            }
            catch (error) {
                core = {
                    available: false,
                    errorMessage: error instanceof Error ? error.message : 'دریافت گزارش از هسته دهات ناموفق بود.',
                };
            }
        }
        const localInvoice = orderNumber
            ? invoices.find(invoice => String(invoice.marketplaceSource?.orderNumber ?? '') === orderNumber) ?? null
            : null;
        return {
            state: state || liveOrders ? {
                status: liveOrders ? 'success' : state?.status ?? 'unknown',
                lastStartedAt: state?.lastStartedAt ?? null,
                lastCompletedAt: state?.lastCompletedAt ?? null,
                lastFetchedAt: state?.lastFetchedAt ?? null,
                lastFetchedCount: Number(liveOrders?.total ?? liveOrders?.items?.length ?? state?.lastFetchedCount ?? 0),
                lastImportedCount: Number(state?.lastImportedCount ?? 0),
                lastSettledCount: Number(state?.lastSettledCount ?? 0),
                pendingSettlementCount: Number(state?.pendingSettlementCount ?? 0),
                lastFailedCount: Number(state?.lastFailedCount ?? 0),
                lastError: state?.lastError ?? null,
                updatedAt: state?.updatedAt ?? null,
            } : null,
            logs: logs.map(log => ({
                orderNumber: log.orderNumber ?? null,
                stage: log.stage ?? 'unknown',
                status: log.status ?? 'unknown',
                error: log.error ?? null,
                details: log.details ?? null,
                occurredAt: log.occurredAt ?? null,
            })),
            invoices: invoices.map(invoice => ({
                id: String(invoice._id),
                number: invoice.number ?? null,
                status: invoice.status ?? 'unknown',
                createdAt: invoice.createdAt ?? null,
                totalMinor: invoice.totalMinor ?? null,
                currencyCode: invoice.currencyCode ?? 'IRR',
                orderNumber: invoice.marketplaceSource?.orderNumber ?? null,
            })),
            targetOrder: orderNumber ? {
                orderNumber,
                core,
                localInvoice: localInvoice ? {
                    id: String(localInvoice._id),
                    number: localInvoice.number ?? null,
                    status: localInvoice.status ?? 'unknown',
                    fulfillmentStatus: localInvoice.marketplaceSource?.fulfillmentStatus ?? 'pending',
                    settlementStatus: localInvoice.marketplaceSource?.settlementStatus ?? 'pending',
                    commissionAmountMinor: localInvoice.marketplaceSource?.commissionAmountMinor ?? null,
                    payoutAmountMinor: localInvoice.marketplaceSource?.payoutAmountMinor ?? null,
                    createdAt: localInvoice.createdAt ?? null,
                } : null,
            } : null,
        };
    }
    async recordMarketplaceOrderEvent(request, orderId, orderNumber, stage, status, details, error) {
        const db = request.tenantConnection.db;
        if (!db)
            return;
        await db.collection('marketplaceOrderSyncLogs').insertOne({
            _id: (0, node_crypto_1.randomUUID)(), orderId, orderNumber, stage, status,
            ...(details && { details }),
            ...(error !== undefined ? { error: error instanceof Error ? error.message : String(error) } : {}),
            occurredAt: new Date(), schemaVersion: 1,
        }).catch(() => undefined);
    }
    async findMarketplaceOrderInvoice(request, orderId) {
        if (!/^[a-f0-9]{64}$/i.test(orderId))
            throw new common_1.BadRequestException('شناسه سفارش بازارگاه معتبر نیست.');
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        return invoices.findOne({ 'marketplaceSource.orderId': orderId }).lean().exec();
    }
    async ensureMarketplaceOrderIssued(request, invoice) {
        const businessId = String(request.tenant.businessId);
        const orderId = String(invoice?.marketplaceSource?.orderId ?? '');
        if (invoice?.marketplaceSource?.provider !== 'dehaat' || !/^[a-f0-9]{64}$/i.test(orderId)) {
            throw new common_1.ConflictException('فاکتور سفارش بازارگاه برای صدور معتبر نیست.');
        }
        await this.inventory.reserveMarketplaceOrder(request, invoice);
        await this.core.reserveBusinessMarketplaceOrder(businessId, orderId);
        const issued = await this.issueMarketplaceOrderInvoice(request, String(invoice._id));
        await this.core.acknowledgeBusinessMarketplaceOrder(businessId, orderId, String(issued.number ?? issued._id));
        return issued;
    }
    async syncMarketplaceOrderProgress(request, order) {
        const orderId = String(order?.orderId ?? '');
        const invoice = await this.findMarketplaceOrderInvoice(request, orderId);
        if (!invoice)
            return null;
        const sourceStatus = String(order.fulfillmentStatus ?? 'pending');
        const status = ['pending', 'accepted', 'preparing', 'ready', 'handed_over', 'completed', 'cancelled'].includes(sourceStatus)
            ? sourceStatus : 'pending';
        const customerDeliveryPreference = this.marketplaceDeliveryPreference(order.delivery);
        const businessLoadingSchedule = this.marketplaceBusinessLoadingSchedule(order.fulfillmentSchedule);
        const raw = request.tenantConnection.collection('invoices');
        await raw.updateOne({ _id: invoice._id, 'marketplaceSource.provider': 'dehaat' }, { $set: {
                'marketplaceSource.fulfillmentStatus': status,
                'marketplaceSource.coreOrderStatus': String(order.status ?? 'unknown'),
                ...(customerDeliveryPreference ? { 'marketplaceSource.customerDeliveryPreference': customerDeliveryPreference } : {}),
                ...(businessLoadingSchedule ? { 'marketplaceSource.businessLoadingSchedule': businessLoadingSchedule } : {}),
                ...(status === 'handed_over' && !invoice.marketplaceSource?.handedOverAt ? { 'marketplaceSource.handedOverAt': new Date() } : {}),
                updatedAt: new Date(),
            } });
        let updated = await this.findMarketplaceOrderInvoice(request, orderId);
        if (updated && ['accepted', 'preparing', 'ready', 'handed_over', 'completed'].includes(status)) {
            await this.inventory.reserveMarketplaceOrder(request, updated);
            if (['handed_over', 'completed'].includes(status) && updated.status === 'draft') {
                await this.ensureMarketplaceOrderIssued(request, updated);
                updated = await this.findMarketplaceOrderInvoice(request, orderId);
            }
        }
        if (updated && status === 'cancelled') {
            await this.inventory.releaseMarketplaceOrder(request, updated);
        }
        if (updated && ['accepted', 'preparing', 'ready', 'handed_over', 'completed'].includes(status) && order.businessSyncStatus !== 'synced') {
            await this.core.reserveBusinessMarketplaceOrder(String(request.tenant.businessId), orderId);
            await this.core.acknowledgeBusinessMarketplaceOrder(String(request.tenant.businessId), orderId, String(updated.number ?? updated._id));
            await this.recordMarketplaceOrderEvent(request, orderId, String(updated.marketplaceSource?.orderNumber ?? orderId), 'order.acknowledged', 'succeeded', { recoveredByScheduler: true });
        }
        return updated;
    }
    async updateMarketplaceFulfillment(request, orderId, target, schedule) {
        const businessId = String(request.tenant.businessId);
        if (target === 'accepted' && (!schedule ||
            !/^\d{4}-\d{2}-\d{2}$/.test(schedule.loadingDate) ||
            !['morning', 'afternoon', 'evening'].includes(schedule.loadingSlot))) {
            throw new common_1.BadRequestException('برای تأیید سفارش، تاریخ و بازه بارگیری را مشخص کنید.');
        }
        const invoice = await this.findMarketplaceOrderInvoice(request, orderId);
        if (!invoice || invoice.marketplaceSource?.provider !== 'dehaat' ||
            String(invoice.marketplaceSource?.businessId ?? '') !== businessId) {
            throw new common_1.NotFoundException('فاکتور سفارش بازارگاه برای این کسب‌وکار پیدا نشد.');
        }
        if (invoice.marketplaceSource?.settlementStatus === 'settled' || invoice.marketplaceSource?.fulfillmentStatus === 'completed') {
            throw new common_1.ConflictException('سفارش تحویل‌شده و تسویه‌شده قابل تغییر مرحله نیست.');
        }
        const current = String(invoice.marketplaceSource?.fulfillmentStatus ?? 'pending');
        const allowed = { pending: 'accepted', accepted: 'preparing', preparing: 'ready' };
        if (current !== target && allowed[current] !== target) {
            throw new common_1.ConflictException('ترتیب مراحل سفارش رعایت نشده است؛ ابتدا مرحله قبلی را تکمیل کنید.');
        }
        let stage = target === 'accepted' ? 'inventory.reserve' : 'fulfillment.' + target;
        const orderNumber = String(invoice.marketplaceSource?.orderNumber ?? orderId);
        try {
            if (target === 'accepted') {
                await this.inventory.reserveMarketplaceOrder(request, invoice);
                await this.recordMarketplaceOrderEvent(request, orderId, orderNumber, 'inventory.reserved', 'succeeded');
                await this.core.reserveBusinessMarketplaceOrder(businessId, orderId);
                stage = 'fulfillment.accepted';
                await this.core.updateBusinessMarketplaceOrderFulfillment(businessId, orderId, 'accepted', schedule);
                await this.recordMarketplaceOrderEvent(request, orderId, orderNumber, 'fulfillment.accepted', 'succeeded', {
                    loadingDate: schedule?.loadingDate, loadingSlot: schedule?.loadingSlot,
                });
                stage = 'order.acknowledge';
                await this.core.acknowledgeBusinessMarketplaceOrder(businessId, orderId, String(invoice.number ?? invoice._id));
                await this.recordMarketplaceOrderEvent(request, orderId, orderNumber, 'order.acknowledged', 'succeeded');
            }
            else {
                await this.core.updateBusinessMarketplaceOrderFulfillment(businessId, orderId, target);
                await this.recordMarketplaceOrderEvent(request, orderId, orderNumber, 'fulfillment.' + target, 'succeeded');
            }
            const now = new Date();
            const raw = request.tenantConnection.collection('invoices');
            await raw.updateOne({ _id: invoice._id, 'marketplaceSource.provider': 'dehaat' }, { $set: {
                    'marketplaceSource.fulfillmentStatus': target,
                    ...(target === 'accepted' ? { 'marketplaceSource.acceptedAt': now } : {}),
                    ...(target === 'preparing' ? { 'marketplaceSource.preparingAt': now } : {}),
                    ...(target === 'ready' ? { 'marketplaceSource.readyAt': now } : {}),
                    ...(target === 'accepted' && schedule ? { 'marketplaceSource.businessLoadingSchedule': {
                            loadingDate: schedule.loadingDate,
                            loadingSlot: schedule.loadingSlot,
                            confirmedAt: now,
                            confirmedBy: request.actor.id,
                        } } : {}),
                    updatedAt: now,
                } });
            return this.findMarketplaceOrderInvoice(request, orderId);
        }
        catch (error) {
            await this.recordMarketplaceOrderEvent(request, orderId, orderNumber, stage, 'failed', undefined, error);
            throw error;
        }
    }
    async settleMarketplaceOrder(request, settlement) {
        const businessId = String(request.tenant.businessId);
        const orderId = String(settlement?.orderId ?? '');
        const grossAmountMinor = Number(settlement?.grossAmountMinor);
        const commissionAmountMinor = Number(settlement?.commissionAmountMinor);
        const payoutAmountMinor = Number(settlement?.payoutAmountMinor);
        const exchangeRateTomanPerKarsha = Number(settlement?.exchangeRateTomanPerKarsha);
        if (!/^[a-f0-9]{64}$/i.test(orderId) || String(settlement?.businessId ?? '') !== businessId ||
            String(settlement?.currencyCode ?? '').toUpperCase() !== 'IRR' ||
            !Number.isSafeInteger(grossAmountMinor) || grossAmountMinor <= 0 ||
            !Number.isSafeInteger(commissionAmountMinor) || commissionAmountMinor < 0 ||
            !Number.isSafeInteger(payoutAmountMinor) || payoutAmountMinor < 0 ||
            commissionAmountMinor + payoutAmountMinor !== grossAmountMinor ||
            !Number.isFinite(exchangeRateTomanPerKarsha) || exchangeRateTomanPerKarsha <= 0) {
            throw new common_1.BadRequestException('اطلاعات تسویه ریالی سفارش دهات معتبر نیست.');
        }
        let invoice = await this.findMarketplaceOrderInvoice(request, orderId);
        if (!invoice || invoice.marketplaceSource?.provider !== 'dehaat' ||
            String(invoice.marketplaceSource?.businessId ?? '') !== businessId) {
            throw new common_1.NotFoundException('فاکتور متناظر با تسویه سفارش دهات پیدا نشد.');
        }
        if (invoice.status === 'void')
            throw new common_1.ConflictException('فاکتور باطل‌شده قابل تسویه نیست.');
        if (invoice.status === 'draft' || invoice.status === 'issuing') {
            await this.ensureMarketplaceOrderIssued(request, invoice);
            invoice = await this.findMarketplaceOrderInvoice(request, orderId);
        }
        if (!invoice || Number(invoice.totalMinor) !== grossAmountMinor || String(invoice.currencyCode).toUpperCase() !== 'IRR') {
            throw new common_1.ConflictException('مبلغ تسویه سفارش با فاکتور ریالی کسب‌وکار مطابقت ندارد.');
        }
        const sourceCommission = invoice.marketplaceSource?.commissionAmountMinor;
        const sourcePayout = invoice.marketplaceSource?.payoutAmountMinor;
        if ((sourceCommission != null && Number(sourceCommission) !== commissionAmountMinor) ||
            (sourcePayout != null && Number(sourcePayout) !== payoutAmountMinor)) {
            throw new common_1.ConflictException('پورسانت یا خالص تسویه با تصویر مالی ثبت‌شده در زمان سفارش مطابقت ندارد.');
        }
        const existingSettlementPayment = (invoice.payments ?? []).find((payment) => payment.idempotencyKey === 'dehaat-settlement:' + orderId);
        const manualPayments = (invoice.payments ?? []).filter((payment) => payment.method !== 'dehaat_escrow');
        if (manualPayments.length || (Number(invoice.paidMinor || 0) > 0 && !existingSettlementPayment)) {
            throw new common_1.ConflictException('برای این فاکتور دریافت وجه دستی ثبت شده است؛ تسویه خودکار بدون تطبیق مالی مجاز نیست.');
        }
        const journal = await this.accounting.postMarketplaceSettlement(request, invoice, settlement);
        const idempotencyKey = 'dehaat-settlement:' + orderId;
        const now = new Date();
        const payment = {
            _id: new mongoose_1.Types.ObjectId(),
            idempotencyKey,
            amountMinor: grossAmountMinor,
            method: 'dehaat_escrow',
            reference: String(settlement.orderNumber ?? orderId),
            receivedAt: settlement.deliveredAt ? new Date(settlement.deliveredAt) : now,
            receivedBy: 'dehaat-marketplace',
        };
        const raw = request.tenantConnection.collection('invoices');
        await raw.updateOne({ _id: invoice._id, 'payments.idempotencyKey': { $ne: idempotencyKey } }, { $push: { payments: payment } });
        await raw.updateOne({ _id: invoice._id, 'marketplaceSource.orderId': orderId }, { $set: {
                status: 'paid',
                paidMinor: grossAmountMinor,
                dueMinor: 0,
                'marketplaceSource.paymentStatus': 'settled',
                'marketplaceSource.settlementStatus': 'settled',
                'marketplaceSource.fulfillmentStatus': 'completed',
                'marketplaceSource.coreOrderStatus': 'completed',
                'marketplaceSource.grossAmountMinor': grossAmountMinor,
                'marketplaceSource.commissionAmountMinor': commissionAmountMinor,
                'marketplaceSource.payoutAmountMinor': payoutAmountMinor,
                'marketplaceSource.exchangeRateTomanPerKarsha': exchangeRateTomanPerKarsha,
                'marketplaceSource.exchangeRateSnapshots': Array.isArray(settlement.exchangeRateSnapshots) ? settlement.exchangeRateSnapshots : [exchangeRateTomanPerKarsha],
                'marketplaceSource.karshaPayoutMinor': Number(settlement.karshaPayoutMinor ?? 0),
                'marketplaceSource.categoryCommissions': Array.isArray(settlement.categories) ? settlement.categories : invoice.marketplaceSource?.categoryCommissions ?? [],
                'marketplaceSource.settlementJournalNumber': String(journal.journalNumber ?? journal._id),
                'marketplaceSource.deliveredAt': settlement.deliveredAt ? new Date(settlement.deliveredAt) : now,
                'marketplaceSource.settledAt': now,
                updatedAt: now,
            } });
        const settledInvoice = await this.findMarketplaceOrderInvoice(request, orderId);
        return {
            invoice: settledInvoice,
            journalNumber: String(journal.journalNumber ?? journal._id),
            journalId: String(journal._id),
            idempotent: invoice.marketplaceSource?.settlementStatus === 'settled',
        };
    }
    async prepareMarketplaceOrder(request, order) {
        const businessId = String(request.tenant.businessId);
        const orderId = String(order?.orderId ?? '');
        if (!/^[a-f0-9]{64}$/i.test(orderId) || String(order?.businessId ?? '') !== businessId ||
            !Array.isArray(order?.items) || !order.items.length || order.items.length > 50) {
            throw new common_1.BadRequestException('ساختار سفارش بازارگاه دهات یا شناسه کسب‌وکار معتبر نیست.');
        }
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        await invoices.init();
        const existing = await invoices.findOne({ 'marketplaceSource.orderId': orderId }).exec();
        if (existing) {
            if (String(existing.marketplaceSource?.businessId ?? '') !== businessId ||
                existing.marketplaceSource?.provider !== 'dehaat') {
                throw new common_1.ConflictException('شناسه سفارش بازارگاه قبلاً برای منبع دیگری ثبت شده است.');
            }
            if (existing.status === 'void')
                throw new common_1.ConflictException('فاکتور سفارش بازارگاه باطل شده و قابل همگام‌سازی نیست.');
            if (existing.status !== 'draft')
                return existing;
        }
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const balances = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'InventoryBalance', inventory_schemas_1.InventoryBalanceSchema, 'inventory_balances');
        const normalizedItems = [];
        const requiredStock = new Map();
        let commissionTotalMinor = 0;
        const exchangeRates = new Set();
        const productIds = new Set();
        const warehouseIds = new Set();
        await this.inventory.ensureQualitySchema(request);
        for (const line of order.items) {
            const businessProductId = String(line.businessProductId ?? '');
            const coreProductId = String(line.coreProductId ?? '');
            const warehouseId = String(line.pickupLocation?.id ?? '');
            if (!(0, mongoose_1.isObjectIdOrHexString)(businessProductId) || !(0, mongoose_1.isObjectIdOrHexString)(coreProductId) ||
                !(0, mongoose_1.isObjectIdOrHexString)(warehouseId)) {
                throw new common_1.BadRequestException('شناسه محصول کسب‌وکار، محصول دهات یا انبار بارگیری معتبر نیست.');
            }
            const quantity = Math.round(Number(line.baseQuantity) * 1_000_000) / 1_000_000;
            const unitPriceMinor = Number(line.sourcePriceMinor);
            const currencyCode = String(line.sourceCurrencyCode ?? '').toUpperCase();
            if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000_000 ||
                !Number.isSafeInteger(unitPriceMinor) || unitPriceMinor <= 0 || currencyCode !== 'IRR') {
                throw new common_1.BadRequestException('مقدار یا قیمت ریالی یکی از اقلام سفارش بازارگاه معتبر نیست.');
            }
            const product = await products.findOne({
                _id: businessProductId, coreProductId, isActive: true, archivedAt: null,
            }).lean().exec();
            if (!product)
                throw new common_1.NotFoundException('محصول متصل به دهات در پنل کسب‌وکار پیدا نشد: ' + businessProductId);
            if (!product.coreQualityCode || String(line.qualityCode ?? '') !== String(product.coreQualityCode)) {
                throw new common_1.ConflictException('کیفیت سفارش دهات با کیفیت محصول تطابق‌داده‌شده در کسب‌وکار یکسان نیست.');
            }
            const warehouse = await warehouses.findOne({
                _id: warehouseId, isActive: true, archivedAt: null,
            }).lean().exec();
            if (!warehouse)
                throw new common_1.NotFoundException('انبار بارگیری سفارش در پنل کسب‌وکار پیدا نشد: ' + warehouseId);
            const quality = await this.inventory.resolveProductQuality(request, product, line.qualityCode, true);
            const qualityCode = quality.code;
            const qualityLabel = quality.label;
            const grossMinor = Math.round(quantity * unitPriceMinor);
            const commissionRateBps = Number(line.commissionRateBps ?? 0);
            const exchangeRateTomanPerKarsha = Number(line.exchangeRateTomanPerKarsha);
            if (!Number.isSafeInteger(grossMinor) || grossMinor <= 0 ||
                !Number.isSafeInteger(commissionRateBps) || commissionRateBps < 0 || commissionRateBps > 10000 ||
                !Number.isFinite(exchangeRateTomanPerKarsha) || exchangeRateTomanPerKarsha <= 0) {
                throw new common_1.BadRequestException('مبلغ، پورسانت یا نرخ تبدیل یکی از اقلام سفارش معتبر نیست.');
            }
            const commissionMinor = Math.round(grossMinor * commissionRateBps / 10000);
            if (!Number.isSafeInteger(commissionMinor) || commissionMinor < 0 || commissionMinor > grossMinor) {
                throw new common_1.BadRequestException('مبلغ پورسانت یکی از اقلام سفارش معتبر نیست.');
            }
            commissionTotalMinor += commissionMinor;
            exchangeRates.add(exchangeRateTomanPerKarsha);
            const stockKey = businessProductId + ':' + warehouseId + ':' + qualityCode;
            requiredStock.set(stockKey, (requiredStock.get(stockKey) ?? 0) + quantity);
            productIds.add(businessProductId);
            warehouseIds.add(warehouseId);
            normalizedItems.push({
                productId: product._id,
                warehouseId: warehouse._id,
                name: product.name,
                productSku: product.sku,
                sku: product.sku + qualityCode,
                qualityCode,
                qualityLabel,
                imageUrl: product.imageUrl,
                quantity,
                unitCode: product.baseUnitCode,
                baseUnitCode: product.baseUnitCode,
                baseQuantity: quantity,
                conversionNumerator: 1,
                conversionDenominator: 1,
                priceTierCode: 'retail',
                unitPriceMinor,
                grossMinor,
                discountMinor: 0,
                taxRateBps: 0,
                taxMinor: 0,
                totalMinor: grossMinor,
                currencyCode: 'IRR',
                commissionRateBps,
                commissionMinor,
                exchangeRateTomanPerKarsha,
                commissionCategoryId: line.commissionCategoryId ? String(line.commissionCategoryId) : undefined,
                commissionCategoryName: String(line.commissionCategoryName || 'دسته‌بندی نامشخص'),
                commissionPolicyVersion: Number(line.commissionPolicyVersion ?? 0),
            });
        }
        const balanceRows = await balances.find({
            productId: { $in: [...productIds].map(id => new mongoose_1.Types.ObjectId(id)) },
            warehouseId: { $in: [...warehouseIds].map(id => new mongoose_1.Types.ObjectId(id)) },
        }).select('productId warehouseId qualityCode quantityBase reservedQuantityBase').lean().exec();
        const availableByKey = new Map(balanceRows.map(row => [
            String(row.productId) + ':' + String(row.warehouseId) + ':' + String(row.qualityCode ?? '0'),
            Math.max(0, Number(row.quantityBase ?? 0) - Number(row.reservedQuantityBase ?? 0)),
        ]));
        for (const [key, quantity] of requiredStock) {
            if ((availableByKey.get(key) ?? 0) + 0.000001 < quantity) {
                throw new common_1.ConflictException('موجودی انبار انتخاب‌شده برای سفارش بازارگاه کافی نیست: ' + key);
            }
        }
        const customerCode = 'DHT-MARKETPLACE';
        let marketplaceCustomer = await customers.findOne({ customerCode }).exec();
        if (!marketplaceCustomer) {
            try {
                marketplaceCustomer = await customers.create({
                    customerCode,
                    type: 'company',
                    displayName: 'بازارگاه دهات',
                    companyName: 'دهات',
                    isActive: true,
                });
            }
            catch (error) {
                if (!this.isDuplicateKey(error))
                    throw error;
                marketplaceCustomer = await customers.findOne({ customerCode }).exec();
            }
        }
        if (!marketplaceCustomer)
            throw new common_1.ConflictException('حساب مشتری بازارگاه دهات ایجاد نشد.');
        const settings = await request.tenantConnection.collection('business_settings')
            .findOne({ _id: 'default' });
        const configuredStoreCode = String(settings?.storeCode ?? '').trim().toUpperCase();
        const storeCode = /^[A-Z0-9]{2,6}$/.test(configuredStoreCode) ? configuredStoreCode : 'DHT';
        const yearCode = this.persianYearCode(new Date());
        const prefix = storeCode + yearCode;
        let number = String(existing?.number ?? '');
        if (!number) {
            const latest = await invoices.findOne({ number: new RegExp('^' + prefix) })
                .sort({ number: -1 }).lean().exec();
            const initialSequence = Number(String(latest?.number ?? '').slice(prefix.length)) || 0;
            const sequence = await this.nextSequence(request, 'invoice:' + prefix, initialSequence);
            if (sequence > 999999)
                throw new common_1.BadRequestException('ظرفیت شمارنده شش‌رقمی فاکتور برای سال جاری تکمیل شده است.');
            number = prefix + String(sequence).padStart(6, '0');
        }
        const subtotalMinor = normalizedItems.reduce((sum, item) => sum + Number(item.grossMinor), 0);
        const categoryCommissionMap = new Map();
        for (const item of normalizedItems) {
            const key = [item.commissionCategoryId ?? 'uncategorized', item.commissionRateBps, item.commissionPolicyVersion].join(':');
            const current = categoryCommissionMap.get(key) ?? {
                categoryId: item.commissionCategoryId ?? null,
                categoryName: item.commissionCategoryName ?? 'دسته‌بندی نامشخص',
                rateBps: item.commissionRateBps,
                policyVersion: item.commissionPolicyVersion,
                grossAmountMinor: 0,
                commissionAmountMinor: 0,
            };
            current.grossAmountMinor += item.totalMinor;
            current.commissionAmountMinor += item.commissionMinor;
            categoryCommissionMap.set(key, current);
        }
        const categoryCommissions = [...categoryCommissionMap.values()];
        if (!Number.isSafeInteger(subtotalMinor) || subtotalMinor <= 0 ||
            !Number.isSafeInteger(commissionTotalMinor) || commissionTotalMinor < 0 || commissionTotalMinor > subtotalMinor) {
            throw new common_1.BadRequestException('جمع مبلغ سفارش بازارگاه معتبر نیست.');
        }
        const customerDeliveryPreference = this.marketplaceDeliveryPreference(order.delivery);
        const businessLoadingSchedule = this.marketplaceBusinessLoadingSchedule(order.fulfillmentSchedule);
        const invoiceData = {
            number,
            idempotencyKey: existing?.idempotencyKey ?? ('dehaat-order:' + orderId),
            marketplaceSource: {
                provider: 'dehaat',
                orderId,
                orderNumber: String(order.orderNumber ?? orderId),
                businessId,
                buyerMemberId: String(order.customer?.memberId ?? ''),
                buyerName: String(order.customer?.name ?? 'مشتری دهات'),
                ...(order.customer?.phone && { buyerPhone: String(order.customer.phone) }),
                ...(order.customer?.city && { buyerCity: String(order.customer.city) }),
                ...(order.customer?.province && { buyerProvince: String(order.customer.province) }),
                ...(customerDeliveryPreference ? { customerDeliveryPreference } : {}),
                ...(businessLoadingSchedule ? { businessLoadingSchedule } : {}),
                paymentMethod: 'karsha',
                paymentStatus: 'held',
                settlementStatus: 'pending',
                fulfillmentStatus: String(order.fulfillmentStatus ?? 'pending'),
                coreOrderStatus: String(order.status ?? 'pending'),
                grossAmountMinor: subtotalMinor,
                commissionAmountMinor: commissionTotalMinor,
                payoutAmountMinor: subtotalMinor - commissionTotalMinor,
                exchangeRateTomanPerKarsha: [...exchangeRates][0],
                exchangeRateSnapshots: [...exchangeRates].sort((a, b) => a - b),
                categoryCommissions,
            },
            customerId: marketplaceCustomer._id,
            customerSnapshot: { displayName: marketplaceCustomer.displayName },
            warehouseId: normalizedItems[0].warehouseId,
            status: 'draft',
            items: normalizedItems,
            subtotalMinor,
            discountMinor: 0,
            taxMinor: 0,
            taxRateBps: 0,
            totalMinor: subtotalMinor,
            paidMinor: 0,
            dueMinor: subtotalMinor,
            currencyCode: 'IRR',
            createdBy: 'dehaat-marketplace',
            notes: 'سفارش بازارگاه دهات ' + String(order.orderNumber ?? orderId) +
                '؛ پرداخت مشتری در حساب واسط دهات نگهداری می‌شود.',
        };
        if (existing) {
            existing.set(invoiceData);
            await existing.save();
            return existing;
        }
        try {
            return await invoices.create(invoiceData);
        }
        catch (error) {
            if (!this.isDuplicateKey(error))
                throw error;
            const duplicate = await invoices.findOne({ 'marketplaceSource.orderId': orderId }).exec();
            if (duplicate)
                return duplicate;
            throw new common_1.ConflictException('ثبت فاکتور سفارش بازارگاه هم‌زمان انجام شده است.');
        }
    }
    async issueMarketplaceOrderInvoice(request, invoiceId) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(invoiceId))
            throw new common_1.NotFoundException('فاکتور سفارش بازارگاه پیدا نشد.');
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        const invoice = await invoices.findById(invoiceId).exec();
        if (!invoice || invoice.marketplaceSource?.provider !== 'dehaat') {
            throw new common_1.NotFoundException('فاکتور متعلق به سفارش بازارگاه دهات پیدا نشد.');
        }
        if (invoice.status === 'void')
            throw new common_1.ConflictException('فاکتور باطل‌شده قابل صدور نیست.');
        if (invoice.status === 'draft' || invoice.status === 'issuing') {
            return this.issueInvoice(request, invoiceId, true);
        }
        return invoice.toObject ? invoice.toObject() : invoice;
    }
    async listInvoices(request, page = 1, limit = 25, status, search) {
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const escaped = search?.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = escaped ? new RegExp(escaped, 'iu') : undefined;
        const filter = {
            ...(status && { status }),
            ...(pattern && { $or: [
                    { number: pattern },
                    { 'customerSnapshot.displayName': pattern },
                    { 'marketplaceSource.orderNumber': pattern },
                    { 'marketplaceSource.buyerName': pattern },
                    { 'marketplaceSource.orderId': pattern },
                ] }),
        };
        const [items, total] = await Promise.all([
            invoices.find(filter).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
            invoices.countDocuments(filter).exec(),
        ]);
        return { items, total, page: safePage, limit: safeLimit };
    }
    async getInvoice(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('فاکتور پیدا نشد.');
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        const invoice = await invoices.findById(id).lean().exec();
        if (!invoice)
            throw new common_1.NotFoundException('فاکتور پیدا نشد.');
        return invoice;
    }
    async issueInvoice(request, id, allowMarketplace = false) {
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        let invoice = await invoices.findById(id).exec();
        if (!invoice)
            throw new common_1.NotFoundException('فاکتور پیدا نشد.');
        if (invoice.marketplaceSource?.provider === 'dehaat' && !allowMarketplace) {
            throw new common_1.ConflictException('فاکتور سفارش دهات فقط پس از تأیید فروشنده و از مسیر پردازش سفارش صادر می‌شود.');
        }
        if (['issued', 'partially_paid', 'paid'].includes(invoice.status))
            return invoice;
        if (invoice.status === 'void')
            throw new common_1.ConflictException('فاکتور باطل‌شده قابل صدور نیست.');
        if (invoice.marketplaceSource?.provider !== 'dehaat')
            await this.accounting.assertLocalPosting(request);
        if (invoice.status === 'draft') {
            const attemptId = (0, node_crypto_1.randomUUID)();
            await invoices.updateOne({ _id: invoice._id, status: 'draft' }, { $set: { status: 'issuing', issueAttemptId: attemptId, issuedBy: request.actor.id } });
            invoice = await invoices.findById(id).exec();
            if (!invoice)
                throw new common_1.NotFoundException('فاکتور پیدا نشد.');
        }
        if (invoice.status !== 'issuing' || !invoice.issueAttemptId) {
            throw new common_1.ConflictException('وضعیت فاکتور برای صدور معتبر نیست.');
        }
        let cogsMinor = 0;
        const marketplaceMovements = invoice.marketplaceSource?.provider === 'dehaat'
            ? await this.inventory.consumeMarketplaceOrder(request, invoice)
            : null;
        for (let index = 0; index < invoice.items.length; index += 1) {
            const item = invoice.items[index];
            const movement = marketplaceMovements
                ? marketplaceMovements[index]
                : await this.inventory.postMovement(request, {
                    productId: String(item.productId),
                    warehouseId: String(item.warehouseId ?? invoice.warehouseId),
                    type: 'sale',
                    quantityDeltaBase: -Number(item.baseQuantity),
                    qualityCode: String(item.qualityCode ?? '0'),
                    qualityLabel: String(item.qualityLabel ?? 'طبقه‌بندی‌نشده'),
                    unitCostMinor: 0,
                    idempotencyKey: 'invoice:' + String(invoice._id) + ':' + invoice.issueAttemptId + ':' + String(item._id),
                    referenceType: 'invoice',
                    referenceId: invoice.number,
                    reason: 'صدور فاکتور ' + invoice.number,
                    actorId: request.actor.id,
                });
            const lineCogsMinor = Math.round(Number(item.baseQuantity) * Number(movement.unitCostMinor ?? 0));
            item.cogsUnitCostMinor = Number(movement.unitCostMinor ?? 0);
            item.cogsMinor = lineCogsMinor;
            cogsMinor += lineCogsMinor;
        }
        invoice.markModified('items');
        await invoice.save();
        await this.accounting.postInvoiceIssue(request, invoice, cogsMinor);
        await invoices.updateOne({ _id: invoice._id, status: 'issuing', issueAttemptId: invoice.issueAttemptId }, { $set: { status: invoice.totalMinor === 0 ? 'paid' : 'issued', issuedAt: new Date(), cogsMinor } });
        return invoices.findById(id).lean().exec();
    }
    async addPayment(request, id, input) {
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        let invoice = await invoices.findById(id).exec();
        if (!invoice)
            throw new common_1.NotFoundException('فاکتور پیدا نشد.');
        if (invoice.marketplaceSource?.provider === 'dehaat') {
            throw new common_1.ConflictException('دریافت وجه سفارش دهات فقط پس از تحویل نهایی و از مسیر تسویه خودکار انجام می‌شود.');
        }
        if (!['issued', 'partially_paid', 'paid'].includes(invoice.status)) {
            throw new common_1.ConflictException('برای فاکتور پیش‌نویس یا در حال صدور نمی‌توان دریافت وجه ثبت کرد.');
        }
        const existing = invoice.payments.find((payment) => payment.idempotencyKey === input.idempotencyKey);
        if (existing) {
            if (Number(existing.amountMinor) !== input.amountMinor)
                throw new common_1.ConflictException('کلید تکراری پرداخت با مبلغ متفاوت ارسال شده است.');
            await this.accounting.postPayment(request, invoice, existing);
            return invoices.findById(id).lean().exec();
        }
        await this.accounting.assertLocalPosting(request);
        if (input.amountMinor > Number(invoice.dueMinor))
            throw new common_1.BadRequestException('مبلغ دریافتی از مانده فاکتور بیشتر است.');
        const payment = {
            _id: new mongoose_1.Types.ObjectId(),
            idempotencyKey: input.idempotencyKey,
            amountMinor: input.amountMinor,
            method: input.method,
            reference: input.reference,
            receivedAt: new Date(),
            receivedBy: request.actor.id,
        };
        const raw = request.tenantConnection.collection('invoices');
        const update = await raw.updateOne({
            _id: invoice._id,
            status: { $in: ['issued', 'partially_paid', 'paid'] },
            dueMinor: { $gte: input.amountMinor },
            returnLock: null,
            'payments.idempotencyKey': { $ne: input.idempotencyKey },
        }, [
            { $set: {
                    payments: { $concatArrays: [{ $ifNull: ['$payments', []] }, [payment]] },
                    paidMinor: { $add: [{ $ifNull: ['$paidMinor', 0] }, input.amountMinor] },
                    dueMinor: { $subtract: ['$dueMinor', input.amountMinor] },
                    status: { $cond: [{ $eq: [{ $subtract: ['$dueMinor', input.amountMinor] }, 0] }, 'paid', 'partially_paid'] },
                    updatedAt: new Date(),
                } },
        ]);
        if (update.modifiedCount !== 1) {
            invoice = await invoices.findById(id).exec();
            const duplicate = invoice?.payments.find((item) => item.idempotencyKey === input.idempotencyKey);
            if (!duplicate)
                throw new common_1.ConflictException('مانده فاکتور تغییر کرده است؛ اطلاعات را دوباره بارگذاری کنید.');
            if (Number(duplicate.amountMinor) !== input.amountMinor)
                throw new common_1.ConflictException('کلید تکراری پرداخت با مبلغ متفاوت ارسال شده است.');
        }
        invoice = await invoices.findById(id).exec();
        const savedPayment = invoice?.payments.find((item) => item.idempotencyKey === input.idempotencyKey);
        if (!invoice || !savedPayment)
            throw new common_1.ConflictException('ثبت پرداخت کامل نشد.');
        await this.accounting.postPayment(request, invoice, savedPayment);
        return invoices.findById(id).lean().exec();
    }
    async voidInvoice(request, id) {
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessInvoice', sales_schemas_1.InvoiceSchema, 'invoices');
        const marketplaceInvoice = await invoices.findOne({ _id: id, 'marketplaceSource.provider': 'dehaat' }).lean().exec();
        if (marketplaceInvoice)
            throw new common_1.ConflictException('فاکتور سفارش بازارگاه دهات از این مسیر قابل ابطال نیست.');
        const result = await invoices.updateOne({ _id: id, status: 'draft' }, { $set: { status: 'void', voidedAt: new Date() } });
        if (result.modifiedCount !== 1)
            throw new common_1.ConflictException('فقط فاکتور پیش‌نویس را می‌توان باطل کرد.');
        return { success: true };
    }
    marketplaceDeliveryPreference(delivery) {
        if (!delivery || typeof delivery !== 'object')
            return undefined;
        const methods = ['economy', 'standard', 'express', 'urgent', 'pickup_at_farm'];
        const slots = ['morning', 'afternoon', 'evening'];
        const routeModes = ['direct', 'hub', 'self_pickup'];
        const rawMethod = String(delivery.method ?? '');
        const method = methods.includes(rawMethod) ? rawMethod : undefined;
        const rawSlot = String(delivery.slot ?? '');
        const slot = slots.includes(rawSlot) ? rawSlot : undefined;
        const dispatchDate = /^\d{4}-\d{2}-\d{2}$/.test(String(delivery.dispatchDate ?? ''))
            ? String(delivery.dispatchDate) : undefined;
        const rawRouteMode = String(delivery.routeMode ?? '');
        const routeMode = routeModes.includes(rawRouteMode) ? rawRouteMode : undefined;
        const priority = method === 'urgent' ? 'urgent' : method === 'express' ? 'high' : method === 'economy' ? 'low' : 'normal';
        return {
            ...(method ? { method } : {}),
            ...(dispatchDate ? { dispatchDate } : {}),
            ...(slot ? { slot } : {}),
            priority,
            ...(routeMode ? { routeMode } : {}),
        };
    }
    marketplaceBusinessLoadingSchedule(schedule) {
        if (!schedule || typeof schedule !== 'object')
            return undefined;
        const loadingDate = String(schedule.loadingDate ?? '');
        const loadingSlot = String(schedule.loadingSlot ?? '');
        const parsedDate = new Date(loadingDate + 'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(loadingDate) ||
            Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== loadingDate ||
            !['morning', 'afternoon', 'evening'].includes(loadingSlot))
            return undefined;
        const confirmedAt = schedule.acceptedAt ? new Date(schedule.acceptedAt) : null;
        return {
            loadingDate,
            loadingSlot,
            ...(confirmedAt && !Number.isNaN(confirmedAt.getTime()) ? { confirmedAt } : {}),
            ...(schedule.confirmedBy ? { confirmedBy: String(schedule.confirmedBy) } : {}),
        };
    }
    async getCartDocument(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('سبد خرید پیدا نشد.');
        const carts = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCart', sales_schemas_1.CartSchema, 'carts');
        const cart = await carts.findById(id).exec();
        if (!cart)
            throw new common_1.NotFoundException('سبد خرید پیدا نشد.');
        return cart;
    }
    assertOpenCart(cart) {
        if (cart.status !== 'open')
            throw new common_1.ConflictException('سبد خرید قبلاً به فاکتور تبدیل شده است.');
    }
    assertTaxRateBps(taxRateBps) {
        if (!Number.isSafeInteger(taxRateBps) || taxRateBps < 0 || taxRateBps > 2000) {
            throw new common_1.BadRequestException('نرخ مالیات باید عدد صحیحی بین صفر تا ۲۰ درصد باشد.');
        }
    }
    applyCartTaxRate(cart, taxRateBps) {
        this.assertTaxRateBps(taxRateBps);
        cart.taxRateBps = taxRateBps;
        for (const item of cart.items ?? []) {
            const taxableAmount = Number(item.grossMinor) - Number(item.discountMinor);
            item.taxRateBps = taxRateBps;
            item.taxMinor = Math.round(taxableAmount * taxRateBps / 10_000);
            item.totalMinor = taxableAmount + item.taxMinor;
        }
        this.recalculateCart(cart);
        cart.markModified('items');
    }
    resolveProductPrice(product, tierCode, baseQuantity, customerId, warehouseId) {
        const now = Date.now();
        const eligible = (product.prices ?? []).filter((price) => {
            if (price.tierCode !== tierCode)
                return false;
            if (Number(price.minQuantity ?? 0) > baseQuantity)
                return false;
            if (price.maxQuantity != null && Number(price.maxQuantity) < baseQuantity)
                return false;
            if (price.customerId && String(price.customerId) !== customerId)
                return false;
            if (price.warehouseId && String(price.warehouseId) !== warehouseId)
                return false;
            if (price.effectiveFrom && new Date(price.effectiveFrom).getTime() > now)
                return false;
            if (price.effectiveTo && new Date(price.effectiveTo).getTime() <= now)
                return false;
            return Number.isSafeInteger(Number(price.amountMinor)) && Number(price.amountMinor) >= 0;
        });
        eligible.sort((left, right) => {
            const leftSpecificity = Number(Boolean(left.customerId)) + Number(Boolean(left.warehouseId));
            const rightSpecificity = Number(Boolean(right.customerId)) + Number(Boolean(right.warehouseId));
            return rightSpecificity - leftSpecificity ||
                Number(right.priority ?? 0) - Number(left.priority ?? 0) ||
                Number(right.minQuantity ?? 0) - Number(left.minQuantity ?? 0) ||
                new Date(right.effectiveFrom ?? 0).getTime() - new Date(left.effectiveFrom ?? 0).getTime();
        });
        if (!eligible.length)
            throw new common_1.BadRequestException('برای مقدار، مشتری، انبار و بازه زمانی انتخاب‌شده قیمت معتبر تعریف نشده است.');
        return eligible[0];
    }
    buildPriceRuleSnapshot(price, currencyCode, baseQuantity) {
        return {
            tierCode: price.tierCode,
            amountMinor: Number(price.amountMinor),
            currencyCode: String(currencyCode || 'IRR').toUpperCase(),
            baseQuantity,
            minQuantity: Number(price.minQuantity ?? 0),
            maxQuantity: price.maxQuantity == null ? null : Number(price.maxQuantity),
            customerId: price.customerId ? String(price.customerId) : null,
            warehouseId: price.warehouseId ? String(price.warehouseId) : null,
            effectiveFrom: price.effectiveFrom ?? null,
            effectiveTo: price.effectiveTo ?? null,
            priority: Number(price.priority ?? 0),
        };
    }
    recalculateCart(cart) {
        cart.subtotalMinor = cart.items.reduce((sum, item) => sum + Number(item.grossMinor), 0);
        cart.discountMinor = cart.items.reduce((sum, item) => sum + Number(item.discountMinor), 0);
        cart.taxMinor = cart.items.reduce((sum, item) => sum + Number(item.taxMinor), 0);
        cart.totalMinor = cart.subtotalMinor - cart.discountMinor + cart.taxMinor;
    }
    persianYearCode(date) {
        const year = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
            year: '2-digit',
            timeZone: 'Asia/Tehran',
        }).formatToParts(date).find(part => part.type === 'year')?.value;
        if (!year || !/^\d{2}$/.test(year))
            throw new common_1.BadRequestException('تولید سال فاکتور ناموفق بود.');
        return year;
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
            throw new common_1.BadRequestException('تولید شماره ترتیبی فاکتور ناموفق بود.');
        return value;
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.SalesService = SalesService;
exports.SalesService = SalesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [catalog_service_1.CatalogService,
        inventory_service_1.InventoryService,
        accounting_service_1.AccountingService,
        core_integration_service_1.CoreIntegrationService])
], SalesService);
//# sourceMappingURL=sales.service.js.map