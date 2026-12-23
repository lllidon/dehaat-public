"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BusinessProfileService = void 0;
const common_1 = require("@nestjs/common");
let BusinessProfileService = class BusinessProfileService {
    async getStorefront(request) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const settings = await db.collection('business_settings').findOne({ _id: 'default' });
        return settings?.storefront ?? { name: settings?.businessName ?? '', logoUrl: '', address: '', phone: '', description: '', theme: 'sabz', sliders: [], banners: [] };
    }
    async updateStorefront(request, input) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        await db.collection('business_settings').updateOne({ _id: 'default' }, { $set: { storefront: input, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
        return input;
    }
    async get(request) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const settings = await db.collection('business_settings').findOne({ _id: 'default' }, { projection: { businessName: 1, storeCode: 1 } });
        return {
            businessName: settings?.businessName ?? '',
            storeCode: settings?.storeCode ?? '',
        };
    }
    async update(request, input) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const storeCode = String(input.storeCode ?? '').trim().toUpperCase();
        if (!/^[A-Z0-9]{2,6}$/.test(storeCode)) {
            throw new common_1.BadRequestException('کد اختصاری فروشگاه باید ۲ تا ۶ حرف یا رقم لاتین باشد.');
        }
        await db.collection('business_settings').updateOne({ _id: 'default' }, { $set: { storeCode, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
        return this.get(request);
    }
};
exports.BusinessProfileService = BusinessProfileService;
exports.BusinessProfileService = BusinessProfileService = __decorate([
    (0, common_1.Injectable)()
], BusinessProfileService);
//# sourceMappingURL=business-profile.service.js.map