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
exports.ProvisionTenantDto = exports.ProvisionTenantBusinessDto = void 0;
const openapi = require("@nestjs/swagger");
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
class ProvisionTenantBusinessDto {
    coreMemberId;
    name;
    phone;
    email;
    static _OPENAPI_METADATA_FACTORY() {
        return { coreMemberId: { required: true, type: () => String }, name: { required: true, type: () => String, minLength: 2, maxLength: 180 }, phone: { required: false, type: () => String, minLength: 8, maxLength: 24 }, email: { required: false, type: () => String, format: "email" } };
    }
}
exports.ProvisionTenantBusinessDto = ProvisionTenantBusinessDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], ProvisionTenantBusinessDto.prototype, "coreMemberId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 180),
    __metadata("design:type", String)
], ProvisionTenantBusinessDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 24),
    __metadata("design:type", String)
], ProvisionTenantBusinessDto.prototype, "phone", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], ProvisionTenantBusinessDto.prototype, "email", void 0);
class ProvisionTenantDto {
    tenantId;
    businessId;
    businessCode;
    clusterId;
    databaseName;
    schemaVersion;
    business;
    static _OPENAPI_METADATA_FACTORY() {
        return { tenantId: { required: true, type: () => String }, businessId: { required: true, type: () => String }, businessCode: { required: true, type: () => String, pattern: "^[A-Z]{4}$" }, clusterId: { required: true, type: () => String, minLength: 1, maxLength: 80 }, databaseName: { required: true, type: () => String, pattern: "^dehaat_[a-z]{4}$" }, schemaVersion: { required: false, type: () => Number, minimum: 1, maximum: 1000 }, business: { required: true, type: () => require("./provision-tenant.dto").ProvisionTenantBusinessDto } };
    }
}
exports.ProvisionTenantDto = ProvisionTenantDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], ProvisionTenantDto.prototype, "tenantId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], ProvisionTenantDto.prototype, "businessId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'EAGL' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z]{4}$/),
    __metadata("design:type", String)
], ProvisionTenantDto.prototype, "businessCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], ProvisionTenantDto.prototype, "clusterId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'dehaat_eagl' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^dehaat_[a-z]{4}$/),
    __metadata("design:type", String)
], ProvisionTenantDto.prototype, "databaseName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(1000),
    __metadata("design:type", Number)
], ProvisionTenantDto.prototype, "schemaVersion", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: ProvisionTenantBusinessDto }),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ProvisionTenantBusinessDto),
    __metadata("design:type", ProvisionTenantBusinessDto)
], ProvisionTenantDto.prototype, "business", void 0);
//# sourceMappingURL=provision-tenant.dto.js.map