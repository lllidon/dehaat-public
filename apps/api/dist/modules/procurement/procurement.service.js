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
exports.ProcurementService = void 0;
const treasury_service_1 = require("../accounting/treasury.service");
const common_1 = require("@nestjs/common");
const mongoose_1 = require("mongoose");
const tenant_model_1 = require("../../common/tenant-model");
const catalog_schemas_1 = require("../catalog/catalog.schemas");
const inventory_service_1 = require("../inventory/inventory.service");
const inventory_schemas_1 = require("../inventory/inventory.schemas");
const procurement_schemas_1 = require("./procurement.schemas");
let ProcurementService = class ProcurementService {
    inventory;
    treasury;
    constructor(inventory, treasury) {
        this.inventory = inventory;
        this.treasury = treasury;
    }
    async createPurchaseInvoice(request, input) {
        if (!input.idempotencyKey || input.idempotencyKey.length < 8 || input.idempotencyKey.length > 180) {
            throw new common_1.BadRequestException('کلید یکتای ثبت فاکتور خرید معتبر نیست.');
        }
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessPurchaseInvoice', procurement_schemas_1.PurchaseInvoiceSchema, 'purchase_invoices');
        await invoices.init();
        const existing = await invoices.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
        if (existing)
            return existing;
        const warehouses = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessWarehouse', inventory_schemas_1.WarehouseSchema, 'warehouses');
        const warehouse = await warehouses.findOne({
            _id: input.warehouseId,
            isActive: true,
            archivedAt: null,
        }).lean().exec();
        if (!warehouse)
            throw new common_1.BadRequestException('انبار فعال پیدا نشد.');
        const products = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessProduct', catalog_schemas_1.BusinessProductSchema, 'business_products');
        const items = [];
        let pricedSubtotalMinor = 0;
        let pricedItemCount = 0;
        let unpricedItemCount = 0;
        for (const line of input.items) {
            const product = await products.findOne({
                _id: line.productId,
                isActive: true,
                archivedAt: null,
            }).lean().exec();
            if (!product)
                throw new common_1.BadRequestException('یکی از کالاهای فاکتور خرید فعال نیست یا پیدا نشد.');
            const quality = await this.inventory.resolveProductQuality(request, product, line.qualityCode);
            const baseQuantity = this.inventory.toBaseQuantity(product, Number(line.quantity), line.unitCode);
            let conversionNumerator = 1;
            let conversionDenominator = 1;
            if (line.unitCode === product.secondaryUnitCode) {
                conversionNumerator = Number(product.secondaryToBaseNumerator);
                conversionDenominator = Number(product.secondaryToBaseDenominator);
            }
            const unitCostMinor = line.unitCostMinor === undefined ? undefined : Number(line.unitCostMinor);
            const lineTotalMinor = unitCostMinor === undefined ? undefined : Math.round(Number(line.quantity) * unitCostMinor);
            if (lineTotalMinor !== undefined) {
                if (!Number.isSafeInteger(lineTotalMinor))
                    throw new common_1.BadRequestException('مبلغ یکی از ردیف‌های فاکتور از محدوده مجاز بیشتر است.');
                pricedSubtotalMinor += lineTotalMinor;
                pricedItemCount += 1;
            }
            else {
                unpricedItemCount += 1;
            }
            items.push({
                productId: product._id,
                name: product.name,
                sku: product.sku + quality.code,
                qualityCode: quality.code,
                qualityLabel: quality.label,
                imageUrl: product.imageUrl,
                quantity: Number(line.quantity),
                unitCode: line.unitCode,
                baseUnitCode: product.baseUnitCode,
                baseQuantity,
                conversionNumerator,
                conversionDenominator,
                ...(unitCostMinor !== undefined ? { unitCostMinor, lineTotalMinor } : {}),
            });
        }
        if (!Number.isSafeInteger(pricedSubtotalMinor))
            throw new common_1.BadRequestException('جمع مبلغ اقلام قیمت‌دار از محدوده مجاز بیشتر است.');
        const settings = await request.tenantConnection.collection('business_settings')
            .findOne({ _id: 'default' });
        const storeCode = String(settings?.storeCode ?? '').trim().toUpperCase();
        if (!/^[A-Z0-9]{2,6}$/.test(storeCode)) {
            throw new common_1.BadRequestException('کد اختصاری کسب‌وکار را ابتدا در تنظیمات ثبت کنید.');
        }
        const yearCode = this.persianYearCode(new Date());
        const prefix = 'PUR' + storeCode + yearCode;
        const latest = await invoices.findOne({ number: new RegExp('^' + prefix + '\\d{6}$') })
            .sort({ number: -1 }).lean().exec();
        const initialSequence = Number(String(latest?.number ?? '').slice(prefix.length)) || 0;
        const sequence = await this.nextSequence(request, 'purchase-invoice:' + prefix, initialSequence);
        if (sequence > 999999)
            throw new common_1.BadRequestException('ظرفیت شماره‌گذاری فاکتور خرید تکمیل شده است.');
        try {
            return await invoices.create({
                number: prefix + String(sequence).padStart(6, '0'),
                idempotencyKey: input.idempotencyKey,
                supplierName: input.supplierName.trim(),
                supplierInvoiceNumber: input.supplierInvoiceNumber?.trim() || undefined,
                warehouseId: warehouse._id,
                status: 'draft',
                items,
                pricedSubtotalMinor,
                pricedItemCount,
                unpricedItemCount,
                currencyCode: String(settings?.currencyCode || 'IRR').trim().toUpperCase(),
                notes: input.notes?.trim() || undefined,
                createdBy: request.actor.id,
            });
        }
        catch (error) {
            if (this.isDuplicateKey(error)) {
                const duplicate = await invoices.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
                if (duplicate)
                    return duplicate;
                throw new common_1.ConflictException('ثبت فاکتور خرید هم‌زمان انجام شده است؛ دوباره فهرست را بررسی کنید.');
            }
            throw error;
        }
    }
    async receivePurchaseInvoice(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('فاکتور خرید پیدا نشد.');
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessPurchaseInvoice', procurement_schemas_1.PurchaseInvoiceSchema, 'purchase_invoices');
        let invoice = await invoices.findById(id).exec();
        if (!invoice)
            throw new common_1.NotFoundException('فاکتور خرید پیدا نشد.');
        if (invoice.status === 'received') {
            await this.treasury.postPurchase(request, invoice);
            return invoice;
        }
        await this.treasury.assertLocalPosting(request);
        if (Number(invoice.unpricedItemCount) > 0)
            throw new common_1.ConflictException('برای دریافت خرید، بهای همه اقلام را در پیش‌نویس مشخص کنید.');
        if (invoice.status === 'draft') {
            await invoices.updateOne({ _id: invoice._id, status: 'draft' }, { $set: { status: 'receiving' } });
            invoice = await invoices.findById(id).exec();
            if (!invoice)
                throw new common_1.NotFoundException('فاکتور خرید پیدا نشد.');
        }
        if (invoice.status !== 'receiving') {
            throw new common_1.ConflictException('وضعیت فاکتور خرید برای ورود به انبار معتبر نیست.');
        }
        for (const item of invoice.items) {
            await this.inventory.receive(request, {
                productId: String(item.productId),
                warehouseId: String(invoice.warehouseId),
                quantity: Number(item.quantity),
                unitCode: String(item.unitCode),
                qualityCode: String(item.qualityCode ?? '0'),
                unitCostMinor: Number(item.unitCostMinor ?? 0),
                idempotencyKey: 'purchase-invoice:' + String(invoice._id) + ':' + String(item._id),
                reason: 'ورود کالا از فاکتور خرید ' + invoice.number,
            }, String(invoice._id));
        }
        await invoices.updateOne({ _id: invoice._id, status: 'receiving' }, { $set: { status: 'received', receivedAt: new Date(), receivedBy: request.actor.id } });
        const received = await invoices.findById(id).lean().exec();
        if (received)
            await this.treasury.postPurchase(request, received);
        return received;
    }
    async getPurchaseInvoice(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('فاکتور خرید پیدا نشد.');
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessPurchaseInvoice', procurement_schemas_1.PurchaseInvoiceSchema, 'purchase_invoices');
        const invoice = await invoices.findById(id).lean().exec();
        if (!invoice)
            throw new common_1.NotFoundException('فاکتور خرید پیدا نشد.');
        return invoice;
    }
    async listPurchaseInvoices(request, page = 1, limit = 25, status, search) {
        const invoices = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessPurchaseInvoice', procurement_schemas_1.PurchaseInvoiceSchema, 'purchase_invoices');
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const allowedStatuses = new Set(['draft', 'receiving', 'received']);
        if (status && !allowedStatuses.has(status))
            throw new common_1.BadRequestException('فیلتر وضعیت فاکتور خرید معتبر نیست.');
        const escaped = search?.trim().replace(/[.*+?^$()|[\]\\]/g, '\\$&');
        const pattern = escaped ? new RegExp(escaped, 'iu') : undefined;
        const filter = {
            ...(status && { status }),
            ...(pattern && { $or: [{ number: pattern }, { supplierName: pattern }, { supplierInvoiceNumber: pattern }] }),
        };
        const [items, total] = await Promise.all([
            invoices.find(filter).sort({ createdAt: -1, _id: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
            invoices.countDocuments(filter).exec(),
        ]);
        return { items, total, page: safePage, limit: safeLimit };
    }
    persianYearCode(date) {
        const year = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
            year: '2-digit',
            timeZone: 'Asia/Tehran',
        }).formatToParts(date).find(part => part.type === 'year')?.value;
        if (!year || !/^\d{2}$/.test(year))
            throw new common_1.BadRequestException('تولید سال فاکتور خرید ناموفق بود.');
        return year;
    }
    async nextSequence(request, key, initialValue = 0) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new common_1.ConflictException('اتصال پایگاه داده کسب‌وکار آماده نیست.');
        const collection = db.collection('business_sequences');
        await collection.updateOne({ _id: key }, { $max: { value: initialValue } }, { upsert: true });
        const result = await collection.findOneAndUpdate({ _id: key }, { $inc: { value: 1 }, $set: { updatedAt: new Date() } }, { returnDocument: 'after' });
        const document = result && typeof result === 'object' && result.value && typeof result.value === 'object'
            ? result.value
            : result;
        const value = Number(document?.value);
        if (!Number.isSafeInteger(value) || value < 1)
            throw new common_1.BadRequestException('تولید شماره ترتیبی فاکتور خرید ناموفق بود.');
        return value;
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.ProcurementService = ProcurementService;
exports.ProcurementService = ProcurementService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [inventory_service_1.InventoryService, treasury_service_1.TreasuryService])
], ProcurementService);
//# sourceMappingURL=procurement.service.js.map