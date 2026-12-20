"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnitsService = void 0;
const common_1 = require("@nestjs/common");
const tenant_model_1 = require("../../common/tenant-model");
const units_schema_1 = require("./units.schema");
let UnitsService = class UnitsService {
    async list(request) {
        const units = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUnit', units_schema_1.BusinessUnitSchema, 'units');
        const systemUnits = [
            { code: 'kg', name: 'کیلوگرم', symbol: 'kg', dimension: 'mass' },
            { code: 'basket', name: 'سبد', symbol: 'سبد', dimension: 'package' },
            { code: 'box', name: 'جعبه', symbol: 'جعبه', dimension: 'package' },
            { code: 'carton', name: 'کارتن', symbol: 'کارتن', dimension: 'package' },
        ];
        const now = new Date();
        await units.init();
        await units.bulkWrite(systemUnits.map((unit) => ({
            updateOne: {
                filter: { code: unit.code },
                update: {
                    $set: { name: unit.name, symbol: unit.symbol, dimension: unit.dimension, isSystem: true, isActive: true, updatedAt: now },
                    $setOnInsert: { code: unit.code, createdAt: now },
                },
                upsert: true,
            },
        })), { ordered: false });
        const rows = await units.find({ isActive: true }).lean().exec();
        const priority = ['kg', 'basket', 'box', 'carton'];
        return rows.sort((a, b) => {
            const ai = priority.indexOf(a.code);
            const bi = priority.indexOf(b.code);
            if (ai !== -1 || bi !== -1)
                return (ai === -1 ? Number.MAX_SAFE_INTEGER : ai) - (bi === -1 ? Number.MAX_SAFE_INTEGER : bi);
            return String(a.dimension).localeCompare(String(b.dimension)) || String(a.name).localeCompare(String(b.name), 'fa');
        });
    }
    async create(request, input) {
        const units = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUnit', units_schema_1.BusinessUnitSchema, 'units');
        await units.init();
        try {
            return await units.create({ ...input, code: input.code.trim().toLowerCase(), isSystem: false, isActive: true });
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('کد این واحد قبلاً تعریف شده است.');
            throw error;
        }
    }
    async update(request, code, input) {
        const units = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUnit', units_schema_1.BusinessUnitSchema, 'units');
        const unit = await units.findOne({ code, isActive: true }).exec();
        if (!unit)
            throw new common_1.NotFoundException('واحد کالا پیدا نشد.');
        if (unit.isSystem && input.dimension && input.dimension !== unit.dimension) {
            throw new common_1.ConflictException('بُعد واحدهای استاندارد قابل تغییر نیست.');
        }
        unit.set(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
        try {
            return await unit.save();
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('کد واحد تکراری است.');
            throw error;
        }
    }
    async deactivate(request, code) {
        const units = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUnit', units_schema_1.BusinessUnitSchema, 'units');
        const unit = await units.findOne({ code, isActive: true }).exec();
        if (!unit)
            throw new common_1.NotFoundException('واحد کالا پیدا نشد.');
        if (unit.isSystem)
            throw new common_1.ConflictException('واحد استاندارد قابل حذف نیست.');
        const products = request.tenantConnection.collection('business_products');
        if (await products.countDocuments({ $or: [{ baseUnitCode: code }, { secondaryUnitCode: code }], archivedAt: null })) {
            throw new common_1.ConflictException('این واحد در تعریف یک یا چند محصول استفاده شده است.');
        }
        unit.isActive = false;
        await unit.save();
        return { success: true };
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.UnitsService = UnitsService;
exports.UnitsService = UnitsService = __decorate([
    (0, common_1.Injectable)()
], UnitsService);
//# sourceMappingURL=units.service.js.map