"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomersService = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("mongoose");
const tenant_model_1 = require("../../common/tenant-model");
const customer_schema_1 = require("./customer.schema");
const safeSearch = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let CustomersService = class CustomersService {
    async list(request, page = 1, limit = 25, search, includeInactive = false) {
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const pattern = search?.trim() ? new RegExp(safeSearch(search.trim()), 'iu') : undefined;
        const filter = {
            archivedAt: null,
            ...(!includeInactive && { isActive: true }),
            ...(pattern && { $or: [
                    { displayName: pattern }, { customerCode: pattern }, { phone: pattern },
                    { mobile: pattern }, { nationalId: pattern }, { companyName: pattern },
                ] }),
        };
        const [items, total] = await Promise.all([
            customers.find(filter).sort({ displayName: 1, _id: 1 })
                .skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
            customers.countDocuments(filter).exec(),
        ]);
        return { items, total, page: safePage, limit: safeLimit };
    }
    async getOne(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('مشتری پیدا نشد.');
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const customer = await customers.findOne({ _id: id, archivedAt: null }).lean().exec();
        if (!customer)
            throw new common_1.NotFoundException('مشتری پیدا نشد.');
        return customer;
    }
    async create(request, input) {
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const displayName = this.displayName(input);
        await customers.init();
        try {
            return await customers.create({ ...input, displayName, isActive: true });
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('شماره تماس یا کد مشتری تکراری است.');
            throw error;
        }
    }
    async update(request, id, input) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('مشتری پیدا نشد.');
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const customer = await customers.findOne({ _id: id, archivedAt: null }).exec();
        if (!customer)
            throw new common_1.NotFoundException('مشتری پیدا نشد.');
        const merged = { ...customer.toObject(), ...input };
        if (input.type === 'company' && !merged.companyName)
            throw new common_1.BadRequestException('نام شرکت الزامی است.');
        if (input.type === 'person' && !merged.firstName && !merged.lastName)
            throw new common_1.BadRequestException('نام یا نام خانوادگی الزامی است.');
        const changes = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
        customer.set({ ...changes, displayName: this.displayName(merged) });
        try {
            return await customer.save();
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('شماره تماس یا کد مشتری تکراری است.');
            throw error;
        }
    }
    async archive(request, id) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('مشتری پیدا نشد.');
        const customers = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessCustomer', customer_schema_1.CustomerSchema, 'customers');
        const invoices = request.tenantConnection.collection('invoices');
        const customer = await customers.findOne({ _id: id, archivedAt: null }).exec();
        if (!customer)
            throw new common_1.NotFoundException('مشتری پیدا نشد.');
        if (await invoices.countDocuments({ customerId: customer._id, status: { $in: ['issued', 'partially_paid', 'paid', 'issuing'] } })) {
            throw new common_1.ConflictException('مشتری دارای فاکتور ثبت‌شده است؛ فقط می‌توانید او را غیرفعال کنید.');
        }
        customer.isActive = false;
        customer.archivedAt = new Date();
        await customer.save();
        return { success: true };
    }
    displayName(input) {
        if (input.type === 'company') {
            if (!input.companyName?.trim())
                throw new common_1.BadRequestException('نام شرکت الزامی است.');
            return input.companyName.trim();
        }
        const name = [input.firstName, input.lastName].filter(Boolean).join(' ').trim();
        if (!name)
            throw new common_1.BadRequestException('نام یا نام خانوادگی الزامی است.');
        return name;
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.CustomersService = CustomersService;
exports.CustomersService = CustomersService = __decorate([
    (0, common_1.Injectable)()
], CustomersService);
//# sourceMappingURL=customers.service.js.map