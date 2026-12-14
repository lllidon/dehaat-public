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
exports.TenantBootstrapService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const access_1 = require("../auth/access");
const defaultUnits = [
    { code: 'piece', name: 'عدد', dimension: 'count' },
    { code: 'kg', name: 'کیلوگرم', dimension: 'mass' },
    { code: 'g', name: 'گرم', dimension: 'mass' },
    { code: 'ton', name: 'تن', dimension: 'mass' },
    { code: 'liter', name: 'لیتر', dimension: 'volume' },
    { code: 'ml', name: 'میلی‌لیتر', dimension: 'volume' },
    { code: 'box', name: 'کارتن', dimension: 'package' },
    { code: 'pack', name: 'بسته', dimension: 'package' },
    { code: 'meter', name: 'متر', dimension: 'length' },
];
const defaultProductAttributes = [
    { code: 'size', name: 'سایز', type: 'text', options: [], isRequired: false, isSystem: true, sort: 10 },
    { code: 'quality', name: 'کیفیت', type: 'select', options: ['ممتاز', 'درجه یک', 'درجه دو', 'درجه سه'], isRequired: false, isSystem: true, sort: 20 },
    { code: 'color', name: 'رنگ', type: 'text', options: [], isRequired: false, isSystem: true, sort: 30 },
    { code: 'weight', name: 'وزن', type: 'number', options: [], unit: 'کیلوگرم', isRequired: false, isSystem: true, sort: 40 },
    { code: 'origin', name: 'محل تولید', type: 'text', options: [], isRequired: false, isSystem: true, sort: 50 },
    { code: 'packaging', name: 'نوع بسته‌بندی', type: 'select', options: ['فله', 'بسته', 'کارتن', 'کیسه', 'جعبه'], isRequired: false, isSystem: true, sort: 60 },
];
const defaultAccounts = [
    { code: '1100', name: 'صندوق و بانک', type: 'asset' },
    { code: '1110', name: 'کیف پول ریالی دهات', type: 'asset' },
    { code: '1200', name: 'حساب‌های دریافتنی', type: 'asset' },
    { code: '1300', name: 'موجودی کالا', type: 'asset' },
    { code: '2100', name: 'مالیات پرداختنی', type: 'liability' },
    { code: '2200', name: 'حساب‌های پرداختنی', type: 'liability' },
    { code: '3000', name: 'سرمایه', type: 'equity' },
    { code: '4100', name: 'فروش کالا', type: 'income' },
    { code: '5100', name: 'بهای تمام‌شده کالای فروش‌رفته', type: 'expense' },
    { code: '5200', name: 'تخفیفات فروش', type: 'expense' },
    { code: '5300', name: 'هزینه پورسانت بازارگاه دهات', type: 'expense' },
];
let TenantBootstrapService = class TenantBootstrapService {
    config;
    constructor(config) {
        this.config = config;
    }
    async ensure(connection, businessName, businessCode) {
        const db = connection.db;
        if (!db)
            throw new Error('Tenant database connection is not ready.');
        const units = db.collection('units');
        const warehouses = db.collection('warehouses');
        const accounts = db.collection('chart_of_accounts');
        const attributes = db.collection('product_attribute_definitions');
        const settings = db.collection('business_settings');
        const roles = db.collection('business_roles');
        await Promise.all([
            units.createIndex({ code: 1 }, { unique: true }),
            warehouses.createIndex({ code: 1 }, { unique: true }),
            accounts.createIndex({ code: 1 }, { unique: true }),
            attributes.createIndex({ code: 1 }, { unique: true }),
            roles.createIndex({ code: 1 }, { unique: true }),
        ]);
        await Promise.all(defaultUnits.map(unit => units.updateOne({ code: unit.code }, { $set: { name: unit.name, dimension: unit.dimension, isSystem: true, isActive: true },
            $setOnInsert: { code: unit.code, createdAt: new Date() } }, { upsert: true })));
        await warehouses.updateOne({ code: 'MAIN' }, { $setOnInsert: { code: 'MAIN', name: 'انبار اصلی', description: 'انبار پیش‌فرض کسب‌وکار', isDefault: true, isActive: true, createdAt: new Date() } }, { upsert: true });
        await Promise.all(defaultAccounts.map(account => accounts.updateOne({ code: account.code }, { $setOnInsert: { ...account, isSystem: true, isActive: true, createdAt: new Date() } }, { upsert: true })));
        await Promise.all(defaultProductAttributes.map(attribute => attributes.updateOne({ code: attribute.code }, { $setOnInsert: { ...attribute, isActive: true, archivedAt: null, createdAt: new Date() } }, { upsert: true })));
        await Promise.all(access_1.systemRoleDefinitions.map(role => roles.updateOne({ code: role.code }, { $set: { name: role.name, description: role.description, permissions: [...role.permissions], isSystem: true, isActive: true },
            $setOnInsert: { code: role.code, createdAt: new Date() } }, { upsert: true })));
        const storeCode = businessCode && /^[A-Z]{3}$/.test(businessCode)
            ? businessCode : this.defaultStoreCode(businessName);
        await settings.updateOne({ _id: 'default' }, { $setOnInsert: {
                businessName,
                ...(businessCode && /^[A-Z]{4}$/.test(businessCode) ? { businessCode } : {}),
                storeCode,
                currencyCode: this.config.get('BUSINESS_DEFAULT_CURRENCY', 'IRR'),
                currencyScale: 1,
                taxRateBps: 0,
                priceTiers: [
                    { code: 'retail', name: 'خرده‌فروشی', sort: 1 },
                    { code: 'wholesale', name: 'عمده‌فروشی', sort: 2 },
                    { code: 'contract', name: 'قراردادی', sort: 3 },
                ],
                createdAt: new Date(),
            } }, { upsert: true });
        if (businessCode && /^[A-Z]{4}$/.test(businessCode)) {
            await settings.updateOne({ _id: 'default', $or: [{ businessCode: { $exists: false } }, { businessCode: '' }] }, { $set: { businessCode, updatedAt: new Date() } });
        }
        await settings.updateOne({ _id: 'default', $or: [{ storeCode: { $exists: false } }, { storeCode: '' }] }, { $set: { storeCode, updatedAt: new Date() } });
    }
    defaultStoreCode(businessName) {
        const latin = String(businessName ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return latin.length >= 2 ? latin.slice(0, 3) : 'DEK';
    }
};
exports.TenantBootstrapService = TenantBootstrapService;
exports.TenantBootstrapService = TenantBootstrapService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], TenantBootstrapService);
//# sourceMappingURL=tenant-bootstrap.service.js.map