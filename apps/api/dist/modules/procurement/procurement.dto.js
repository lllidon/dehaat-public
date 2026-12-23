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
exports.CreatePurchaseInvoiceDto = exports.PurchaseInvoiceItemDto = void 0;
const openapi = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
class PurchaseInvoiceItemDto {
    productId;
    quantity;
    unitCode;
    qualityCode;
    unitCostMinor;
    static _OPENAPI_METADATA_FACTORY() {
        return { productId: { required: true, type: () => String }, quantity: { required: true, type: () => Number, minimum: 0.000001, maximum: 1000000000 }, unitCode: { required: true, type: () => String, minLength: 1, maxLength: 30 }, qualityCode: { required: false, type: () => String, pattern: "^[A-Z0-9]$" }, unitCostMinor: { required: false, type: () => Number, minimum: 1, maximum: Number.MAX_SAFE_INTEGER } };
    }
}
exports.PurchaseInvoiceItemDto = PurchaseInvoiceItemDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], PurchaseInvoiceItemDto.prototype, "productId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minimum: 0.000001, maximum: 1_000_000_000 }),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 6 }),
    (0, class_validator_1.Min)(0.000001),
    (0, class_validator_1.Max)(1_000_000_000),
    __metadata("design:type", Number)
], PurchaseInvoiceItemDto.prototype, "quantity", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'piece' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], PurchaseInvoiceItemDto.prototype, "unitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '1' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z0-9]$/i),
    __metadata("design:type", String)
], PurchaseInvoiceItemDto.prototype, "qualityCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 1, description: 'Optional purchase cost per selected unit, in tenant currency.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], PurchaseInvoiceItemDto.prototype, "unitCostMinor", void 0);
class CreatePurchaseInvoiceDto {
    supplierName;
    supplierInvoiceNumber;
    warehouseId;
    items;
    idempotencyKey;
    notes;
    static _OPENAPI_METADATA_FACTORY() {
        return { supplierName: { required: true, type: () => String, minLength: 2, maxLength: 160 }, supplierInvoiceNumber: { required: false, type: () => String, minLength: 1, maxLength: 80 }, warehouseId: { required: true, type: () => String }, items: { required: true, type: () => [require("./procurement.dto").PurchaseInvoiceItemDto], minItems: 1 }, idempotencyKey: { required: true, type: () => String, minLength: 8, maxLength: 180 }, notes: { required: false, type: () => String, minLength: 1, maxLength: 2000 } };
    }
}
exports.CreatePurchaseInvoiceDto = CreatePurchaseInvoiceDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'تأمین‌کننده نمونه' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], CreatePurchaseInvoiceDto.prototype, "supplierName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'SUP-1405-001' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], CreatePurchaseInvoiceDto.prototype, "supplierInvoiceNumber", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], CreatePurchaseInvoiceDto.prototype, "warehouseId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [PurchaseInvoiceItemDto], minItems: 1 }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => PurchaseInvoiceItemDto),
    __metadata("design:type", Array)
], CreatePurchaseInvoiceDto.prototype, "items", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 180),
    __metadata("design:type", String)
], CreatePurchaseInvoiceDto.prototype, "idempotencyKey", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 2000),
    __metadata("design:type", String)
], CreatePurchaseInvoiceDto.prototype, "notes", void 0);
//# sourceMappingURL=procurement.dto.js.map