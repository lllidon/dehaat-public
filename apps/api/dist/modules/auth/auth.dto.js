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
exports.MemberSsoSessionDto = exports.UpdateBusinessRoleDto = exports.CreateBusinessRoleDto = exports.UpdateBusinessUserDto = exports.CreateBusinessUserDto = exports.ChangeBusinessPasswordDto = exports.RefreshSessionDto = exports.BusinessLoginDto = exports.CoreAccountLoginDto = exports.BusinessLookupDto = void 0;
const openapi = require("@nestjs/swagger");
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
class BusinessLookupDto {
    identifier;
    static _OPENAPI_METADATA_FACTORY() {
        return { identifier: { required: true, type: () => String, minLength: 2, maxLength: 160 } };
    }
}
exports.BusinessLookupDto = BusinessLookupDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'کد چهارحرفی (و کد سه‌حرفی قدیمی)، شناسه ۲۴ کاراکتری یا نام دقیق کسب‌وکار' }),
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim() : value),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], BusinessLookupDto.prototype, "identifier", void 0);
class CoreAccountLoginDto {
    username;
    password;
    businessCode;
    static _OPENAPI_METADATA_FACTORY() {
        return { username: { required: true, type: () => String, minLength: 10, maxLength: 14 }, password: { required: true, type: () => String, minLength: 1, maxLength: 128 }, businessCode: { required: false, type: () => String, pattern: "^(?:[A-Za-z]{3}|[A-Za-z]{4})$" } };
    }
}
exports.CoreAccountLoginDto = CoreAccountLoginDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: '09123456789', description: 'شماره موبایل حساب دهات' }),
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim() : value),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(10, 14),
    __metadata("design:type", String)
], CoreAccountLoginDto.prototype, "username", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'password', minLength: 1, maxLength: 128 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 128),
    __metadata("design:type", String)
], CoreAccountLoginDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'EAGL', description: 'در صورت داشتن چند کسب‌وکار، کد چهارحرفی کسب‌وکار موردنظر' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^(?:[A-Za-z]{3}|[A-Za-z]{4})$/),
    __metadata("design:type", String)
], CoreAccountLoginDto.prototype, "businessCode", void 0);
class BusinessLoginDto {
    businessId;
    businessCode;
    username;
    password;
    static _OPENAPI_METADATA_FACTORY() {
        return { businessId: { required: false, type: () => String }, businessCode: { required: false, type: () => String, pattern: "^(?:[A-Za-z]{3}|[A-Za-z]{4})$" }, username: { required: true, type: () => String, minLength: 3, maxLength: 32 }, password: { required: true, type: () => String, minLength: 8, maxLength: 128 } };
    }
}
exports.BusinessLoginDto = BusinessLoginDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '64f000000000000000000001', deprecated: true }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], BusinessLoginDto.prototype, "businessId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'EAGL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^(?:[A-Za-z]{3}|[A-Za-z]{4})$/),
    __metadata("design:type", String)
], BusinessLoginDto.prototype, "businessCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'sales.user' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 32),
    __metadata("design:type", String)
], BusinessLoginDto.prototype, "username", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'password', minLength: 8, maxLength: 128 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 128),
    __metadata("design:type", String)
], BusinessLoginDto.prototype, "password", void 0);
class RefreshSessionDto {
    refreshToken;
    static _OPENAPI_METADATA_FACTORY() {
        return { refreshToken: { required: true, type: () => String, minLength: 60, maxLength: 180 } };
    }
}
exports.RefreshSessionDto = RefreshSessionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Opaque rotating refresh token returned by login.' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(60, 180),
    __metadata("design:type", String)
], RefreshSessionDto.prototype, "refreshToken", void 0);
class ChangeBusinessPasswordDto {
    currentPassword;
    newPassword;
    static _OPENAPI_METADATA_FACTORY() {
        return { currentPassword: { required: true, type: () => String, minLength: 8, maxLength: 128 }, newPassword: { required: true, type: () => String, minLength: 12, maxLength: 128 } };
    }
}
exports.ChangeBusinessPasswordDto = ChangeBusinessPasswordDto;
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'password' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 128),
    __metadata("design:type", String)
], ChangeBusinessPasswordDto.prototype, "currentPassword", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'password', minLength: 12 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(12, 128),
    __metadata("design:type", String)
], ChangeBusinessPasswordDto.prototype, "newPassword", void 0);
class CreateBusinessUserDto {
    username;
    name;
    password;
    role;
    phone;
    email;
    branchIds;
    warehouseIds;
    static _OPENAPI_METADATA_FACTORY() {
        return { username: { required: true, type: () => String, minLength: 3, maxLength: 32, pattern: "^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$" }, name: { required: true, type: () => String, minLength: 2, maxLength: 160 }, password: { required: true, type: () => String, minLength: 12, maxLength: 128 }, role: { required: true, type: () => String, minLength: 2, maxLength: 40, pattern: "^[a-z0-9][a-z0-9_-]{1,39}$" }, phone: { required: false, type: () => String, maxLength: 24 }, email: { required: false, type: () => String, format: "email" }, branchIds: { required: false, type: () => [String] }, warehouseIds: { required: false, type: () => [String] } };
    }
}
exports.CreateBusinessUserDto = CreateBusinessUserDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 32),
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/),
    __metadata("design:type", String)
], CreateBusinessUserDto.prototype, "username", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], CreateBusinessUserDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ format: 'password', minLength: 12 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(12, 128),
    __metadata("design:type", String)
], CreateBusinessUserDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'کد نقش فعال در همین کسب‌وکار؛ نقش‌های سیستمی و سفارشی' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 40),
    (0, class_validator_1.Matches)(/^[a-z0-9][a-z0-9_-]{1,39}$/i),
    __metadata("design:type", String)
], CreateBusinessUserDto.prototype, "role", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(24),
    __metadata("design:type", String)
], CreateBusinessUserDto.prototype, "phone", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], CreateBusinessUserDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsMongoId)({ each: true }),
    __metadata("design:type", Array)
], CreateBusinessUserDto.prototype, "branchIds", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsMongoId)({ each: true }),
    __metadata("design:type", Array)
], CreateBusinessUserDto.prototype, "warehouseIds", void 0);
class UpdateBusinessUserDto {
    name;
    role;
    isActive;
    branchIds;
    warehouseIds;
    static _OPENAPI_METADATA_FACTORY() {
        return { name: { required: false, type: () => String, minLength: 2, maxLength: 160 }, role: { required: false, type: () => String, minLength: 2, maxLength: 40, pattern: "^[a-z0-9][a-z0-9_-]{1,39}$" }, isActive: { required: false, type: () => Boolean }, branchIds: { required: false, type: () => [String] }, warehouseIds: { required: false, type: () => [String] } };
    }
}
exports.UpdateBusinessUserDto = UpdateBusinessUserDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], UpdateBusinessUserDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'کد نقش فعال در همین کسب‌وکار' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 40),
    (0, class_validator_1.Matches)(/^[a-z0-9][a-z0-9_-]{1,39}$/i),
    __metadata("design:type", String)
], UpdateBusinessUserDto.prototype, "role", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateBusinessUserDto.prototype, "isActive", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsMongoId)({ each: true }),
    __metadata("design:type", Array)
], UpdateBusinessUserDto.prototype, "branchIds", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsMongoId)({ each: true }),
    __metadata("design:type", Array)
], UpdateBusinessUserDto.prototype, "warehouseIds", void 0);
class CreateBusinessRoleDto {
    name;
    description;
    permissions;
    static _OPENAPI_METADATA_FACTORY() {
        return { name: { required: true, type: () => String, minLength: 2, maxLength: 80 }, description: { required: false, type: () => String, maxLength: 300 }, permissions: { required: true, type: () => [String], maxLength: 80, uniqueItems: true, maxItems: 80 } };
    }
}
exports.CreateBusinessRoleDto = CreateBusinessRoleDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 80),
    __metadata("design:type", String)
], CreateBusinessRoleDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(300),
    __metadata("design:type", String)
], CreateBusinessRoleDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [String] }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(80),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(80, { each: true }),
    __metadata("design:type", Array)
], CreateBusinessRoleDto.prototype, "permissions", void 0);
class UpdateBusinessRoleDto {
    name;
    description;
    permissions;
    isActive;
    static _OPENAPI_METADATA_FACTORY() {
        return { name: { required: false, type: () => String, minLength: 2, maxLength: 80 }, description: { required: false, type: () => String, maxLength: 300 }, permissions: { required: false, type: () => [String], maxLength: 80, uniqueItems: true, maxItems: 80 }, isActive: { required: false, type: () => Boolean } };
    }
}
exports.UpdateBusinessRoleDto = UpdateBusinessRoleDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 80),
    __metadata("design:type", String)
], UpdateBusinessRoleDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(300),
    __metadata("design:type", String)
], UpdateBusinessRoleDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(80),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(80, { each: true }),
    __metadata("design:type", Array)
], UpdateBusinessRoleDto.prototype, "permissions", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateBusinessRoleDto.prototype, "isActive", void 0);
class MemberSsoSessionDto {
    memberAccessToken;
    organizationCode;
    static _OPENAPI_METADATA_FACTORY() {
        return { memberAccessToken: { required: true, type: () => String, minLength: 20, maxLength: 8192 }, organizationCode: { required: true, type: () => String, minLength: 2, maxLength: 40, pattern: "^[a-zA-Z0-9][a-zA-Z0-9-]{1,39}$" } };
    }
}
exports.MemberSsoSessionDto = MemberSsoSessionDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Short-lived access token issued by Core Identity.' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(20, 8192),
    __metadata("design:type", String)
], MemberSsoSessionDto.prototype, "memberAccessToken", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Organization code from the member organization directory.' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 40),
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9][a-zA-Z0-9-]{1,39}$/),
    __metadata("design:type", String)
], MemberSsoSessionDto.prototype, "organizationCode", void 0);
//# sourceMappingURL=auth.dto.js.map