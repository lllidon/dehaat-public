"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BusinessUsersService = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("mongoose");
const tenant_model_1 = require("../../common/tenant-model");
const business_auth_schemas_1 = require("../auth/business-auth.schemas");
const password_1 = require("../auth/password");
let BusinessUsersService = class BusinessUsersService {
    async list(request, page = 1, limit = 25, search) {
        const users = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUser', business_auth_schemas_1.BusinessUserSchema, 'business_users');
        const roles = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessRole', business_auth_schemas_1.BusinessRoleSchema, 'business_roles');
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const escaped = search?.trim().replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
        const pattern = escaped ? new RegExp(escaped, 'iu') : undefined;
        const filter = pattern ? { $or: [{ name: pattern }, { username: pattern }, { phone: pattern }] } : {};
        const [items, total, roleRows] = await Promise.all([
            users.find(filter).select('-passwordHash').sort({ name: 1, _id: 1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
            users.countDocuments(filter).exec(),
            roles.find({}).select('code name').lean().exec(),
        ]);
        const names = new Map(roleRows.map(role => [role.code, role.name]));
        return { items: items.map(user => this.view(user, names.get(user.role))), total, page: safePage, limit: safeLimit };
    }
    async create(request, input) {
        const users = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUser', business_auth_schemas_1.BusinessUserSchema, 'business_users');
        await users.init();
        const role = await this.assertAssignableRole(request, input.role);
        const warehouseIds = input.warehouseIds ?? [];
        if (warehouseIds.length) {
            const valid = await request.tenantConnection.collection('warehouses').countDocuments({
                _id: { $in: warehouseIds.map(id => new mongoose_1.Types.ObjectId(id)) }, isActive: true,
            });
            if (valid !== warehouseIds.length)
                throw new common_1.ConflictException('یک یا چند انبار انتخاب‌شده معتبر نیست.');
        }
        try {
            const user = await users.create({
                username: input.username.trim().toLowerCase(), name: input.name.trim(),
                phone: input.phone, email: input.email, passwordHash: await (0, password_1.hashPassword)(input.password),
                role: input.role.toLowerCase(), warehouseIds, isActive: true,
            });
            return this.view(user, role.name);
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('نام کاربری یا شماره تماس قبلاً ثبت شده است.');
            throw error;
        }
    }
    async update(request, id, input) {
        if (!(0, mongoose_1.isObjectIdOrHexString)(id))
            throw new common_1.NotFoundException('کاربر پیدا نشد.');
        const users = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUser', business_auth_schemas_1.BusinessUserSchema, 'business_users');
        const sessions = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessSession', business_auth_schemas_1.BusinessSessionSchema, 'business_sessions');
        const user = await users.findById(id).exec();
        if (!user || user.role === 'owner' || user.coreMemberId)
            throw new common_1.NotFoundException('کاربر داخلی پیدا نشد.');
        if (input.warehouseIds) {
            const valid = await request.tenantConnection.collection('warehouses').countDocuments({
                _id: { $in: input.warehouseIds.map(value => new mongoose_1.Types.ObjectId(value)) }, isActive: true,
            });
            if (valid !== input.warehouseIds.length)
                throw new common_1.ConflictException('یک یا چند انبار انتخاب‌شده معتبر نیست.');
        }
        let roleName;
        if (input.role !== undefined) {
            const role = await this.assertAssignableRole(request, input.role);
            user.role = input.role.toLowerCase();
            roleName = role.name;
        }
        if (input.name !== undefined)
            user.name = input.name.trim();
        if (input.warehouseIds !== undefined)
            user.warehouseIds = input.warehouseIds;
        if (input.isActive !== undefined)
            user.isActive = input.isActive;
        user.tokenVersion = Number(user.tokenVersion ?? 0) + 1;
        try {
            await user.save();
        }
        catch (error) {
            if (this.isDuplicateKey(error))
                throw new common_1.ConflictException('اطلاعات تکراری است.');
            throw error;
        }
        if (user.isActive === false) {
            await sessions.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
        }
        if (!roleName) {
            const role = await (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessRole', business_auth_schemas_1.BusinessRoleSchema, 'business_roles')
                .findOne({ code: user.role }).select('name').lean().exec();
            roleName = role?.name ?? user.role;
        }
        return this.view(user, roleName);
    }
    async deactivate(request, id) {
        return this.update(request, id, { isActive: false });
    }
    async assertAssignableRole(request, code) {
        const role = await (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessRole', business_auth_schemas_1.BusinessRoleSchema, 'business_roles')
            .findOne({ code: code.toLowerCase(), isActive: true }).lean().exec();
        if (!role)
            throw new common_1.BadRequestException('نقش انتخاب‌شده وجود ندارد یا غیرفعال است.');
        if (role.code === 'owner')
            throw new common_1.ForbiddenException('نقش مالک فقط از طریق تأیید هسته مرکزی ایجاد می‌شود.');
        if ((role.permissions ?? []).includes('*') && request.actor.role !== 'owner') {
            throw new common_1.ForbiddenException('فقط مالک می‌تواند نقش دارای دسترسی کامل را واگذار کند.');
        }
        const granted = request.actor.permissions ?? [];
        if (!granted.includes('*') && (role.permissions ?? []).some((permission) => !granted.includes(permission))) {
            throw new common_1.ForbiddenException('نمی‌توانید نقشی با مجوزهای بالاتر از اختیارات خودتان واگذار کنید.');
        }
        return role;
    }
    view(user, roleName) {
        return {
            id: String(user._id), name: user.name, username: user.username, phone: user.phone,
            email: user.email, role: user.role, roleName: roleName ?? user.role,
            warehouseIds: user.warehouseIds ?? [], isActive: user.isActive !== false,
            createdAt: user.createdAt, updatedAt: user.updatedAt,
        };
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.BusinessUsersService = BusinessUsersService;
exports.BusinessUsersService = BusinessUsersService = __decorate([
    (0, common_1.Injectable)()
], BusinessUsersService);
//# sourceMappingURL=users.service.js.map