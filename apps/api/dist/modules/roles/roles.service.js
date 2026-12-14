"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BusinessRolesService = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const tenant_model_1 = require("../../common/tenant-model");
const access_1 = require("../auth/access");
const business_auth_schemas_1 = require("../auth/business-auth.schemas");
let BusinessRolesService = class BusinessRolesService {
    roles(request) {
        return (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessRole', business_auth_schemas_1.BusinessRoleSchema, 'business_roles');
    }
    async list(request) {
        const items = await this.roles(request).find({}).sort({ isSystem: -1, name: 1 }).lean().exec();
        return {
            items: items.map(role => this.view(role)),
            permissionGroups: access_1.businessPermissionGroups,
            availablePermissions: access_1.businessPermissionCatalog,
        };
    }
    async create(request, input) {
        this.assertPermissions(request, input.permissions);
        const code = 'custom_' + (0, node_crypto_1.randomBytes)(5).toString('hex');
        const role = await this.roles(request).create({
            code, name: input.name.trim(), description: input.description?.trim(),
            permissions: [...new Set(input.permissions)].sort(), isSystem: false, isActive: true,
            createdBy: request.actor.id, updatedBy: request.actor.id,
        });
        return this.view(role);
    }
    async update(request, code, input) {
        const role = await this.roles(request).findOne({ code: code.toLowerCase() }).exec();
        if (!role)
            throw new common_1.NotFoundException('نقش پیدا نشد.');
        if (role.isSystem)
            throw new common_1.ForbiddenException('نقش‌های سیستمی قابل ویرایش یا غیرفعال‌سازی نیستند.');
        if (input.permissions)
            this.assertPermissions(request, input.permissions);
        if (input.isActive === false) {
            const users = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUser', business_auth_schemas_1.BusinessUserSchema, 'business_users');
            if (await users.countDocuments({ role: role.code })) {
                throw new common_1.ConflictException('این نقش به کاربران اختصاص دارد؛ ابتدا نقش کاربران را تغییر دهید.');
            }
        }
        if (input.name !== undefined)
            role.name = input.name.trim();
        if (input.description !== undefined)
            role.description = input.description.trim();
        if (input.permissions !== undefined)
            role.permissions = [...new Set(input.permissions)].sort();
        if (input.isActive !== undefined)
            role.isActive = input.isActive;
        role.updatedBy = request.actor.id;
        await role.save();
        return this.view(role);
    }
    async remove(request, code) {
        const role = await this.roles(request).findOne({ code: code.toLowerCase() }).exec();
        if (!role)
            throw new common_1.NotFoundException('نقش پیدا نشد.');
        if (role.isSystem)
            throw new common_1.ForbiddenException('نقش‌های سیستمی حذف نمی‌شوند.');
        const users = (0, tenant_model_1.tenantModel)(request.tenantConnection, 'BusinessUser', business_auth_schemas_1.BusinessUserSchema, 'business_users');
        if (await users.countDocuments({ role: role.code })) {
            throw new common_1.ConflictException('این نقش به کاربران اختصاص دارد؛ ابتدا نقش کاربران را تغییر دهید.');
        }
        await role.deleteOne();
        return { success: true };
    }
    assertPermissions(request, permissions) {
        const invalid = permissions.filter(permission => !access_1.businessPermissionKeys.has(permission) || permission === '*');
        if (invalid.length)
            throw new common_1.BadRequestException('یک یا چند مجوز انتخاب‌شده معتبر نیست.');
        const granted = request.actor.permissions ?? [];
        if (!granted.includes('*') && permissions.some(permission => !granted.includes(permission))) {
            throw new common_1.ForbiddenException('نمی‌توانید مجوزی بالاتر از اختیارات خودتان واگذار کنید.');
        }
    }
    view(role) {
        return {
            id: String(role._id), code: role.code, name: role.name, description: role.description ?? '',
            permissions: role.permissions ?? [], isSystem: Boolean(role.isSystem), isActive: role.isActive !== false,
            createdAt: role.createdAt, updatedAt: role.updatedAt,
        };
    }
};
exports.BusinessRolesService = BusinessRolesService;
exports.BusinessRolesService = BusinessRolesService = __decorate([
    (0, common_1.Injectable)()
], BusinessRolesService);
//# sourceMappingURL=roles.service.js.map