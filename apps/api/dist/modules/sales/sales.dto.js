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
exports.UpdateMarketplaceFulfillmentDto = exports.InvoicePaymentDto = exports.UpdateCartItemDto = exports.CartItemDto = exports.CreateCartDto = void 0;
const openapi = require("@nestjs/swagger");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
class CreateCartDto {
    customerId;
    warehouseId;
    taxRateBps;
    static _OPENAPI_METADATA_FACTORY() {
        return { customerId: { required: true, type: () => String }, warehouseId: { required: true, type: () => String }, taxRateBps: { required: false, type: () => Number, minimum: 0, maximum: 2000 } };
    }
}
exports.CreateCartDto = CreateCartDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], CreateCartDto.prototype, "customerId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], CreateCartDto.prototype, "warehouseId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, maximum: 2000, default: 0, description: 'Tax percentage in basis points; 100 bps = 1%.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(2000),
    __metadata("design:type", Number)
], CreateCartDto.prototype, "taxRateBps", void 0);
class CartItemDto {
    productId;
    quantity;
    unitCode;
    priceTierCode;
    manualBasePriceMinor;
    discountMinor;
    static _OPENAPI_METADATA_FACTORY() {
        return { productId: { required: true, type: () => String }, quantity: { required: true, type: () => Number, minimum: 0.000001, maximum: 1000000000 }, unitCode: { required: true, type: () => String, minLength: 1, maxLength: 30 }, priceTierCode: { required: false, enum: ["retail", "wholesale", "contract"], enum: ['retail', 'wholesale', 'contract'] }, manualBasePriceMinor: { required: false, type: () => Number, minimum: 1, maximum: Number.MAX_SAFE_INTEGER }, discountMinor: { required: false, type: () => Number, minimum: 0, maximum: Number.MAX_SAFE_INTEGER } };
    }
}
exports.CartItemDto = CartItemDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], CartItemDto.prototype, "productId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minimum: 0.000001 }),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 6 }),
    (0, class_validator_1.Min)(0.000001),
    (0, class_validator_1.Max)(1_000_000_000),
    __metadata("design:type", Number)
], CartItemDto.prototype, "quantity", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'piece' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], CartItemDto.prototype, "unitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: ['retail', 'wholesale', 'contract'], default: 'retail' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['retail', 'wholesale', 'contract']),
    __metadata("design:type", String)
], CartItemDto.prototype, "priceTierCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 1, description: 'Initial retail price per product base unit, in currency minor units, for an unpriced product.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], CartItemDto.prototype, "manualBasePriceMinor", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], CartItemDto.prototype, "discountMinor", void 0);
class UpdateCartItemDto {
    quantity;
    unitCode;
    priceTierCode;
    qualityCode;
    discountMinor;
    static _OPENAPI_METADATA_FACTORY() {
        return { quantity: { required: false, type: () => Number, minimum: 0.000001, maximum: 1000000000 }, unitCode: { required: false, type: () => String, minLength: 1, maxLength: 30 }, priceTierCode: { required: false, enum: ["retail", "wholesale", "contract"], enum: ['retail', 'wholesale', 'contract'] }, qualityCode: { required: false, type: () => String, pattern: "^[A-Z0-9]$" }, discountMinor: { required: false, type: () => Number, minimum: 0, maximum: Number.MAX_SAFE_INTEGER } };
    }
}
exports.UpdateCartItemDto = UpdateCartItemDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0.000001 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 6 }),
    (0, class_validator_1.Min)(0.000001),
    (0, class_validator_1.Max)(1_000_000_000),
    __metadata("design:type", Number)
], UpdateCartItemDto.prototype, "quantity", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], UpdateCartItemDto.prototype, "unitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: ['retail', 'wholesale', 'contract'] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['retail', 'wholesale', 'contract']),
    __metadata("design:type", String)
], UpdateCartItemDto.prototype, "priceTierCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '1' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z0-9]$/i),
    __metadata("design:type", String)
], UpdateCartItemDto.prototype, "qualityCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], UpdateCartItemDto.prototype, "discountMinor", void 0);
class InvoicePaymentDto {
    amountMinor;
    method;
    idempotencyKey;
    reference;
    static _OPENAPI_METADATA_FACTORY() {
        return { amountMinor: { required: true, type: () => Number, minimum: 1, maximum: Number.MAX_SAFE_INTEGER }, method: { required: true, enum: ["other", "cash", "cheque", "bank_transfer", "card"], enum: ['cash', 'bank_transfer', 'card', 'cheque', 'other'] }, idempotencyKey: { required: true, type: () => String, minLength: 8, maxLength: 180 }, reference: { required: false, type: () => String, minLength: 1, maxLength: 120 } };
    }
}
exports.InvoicePaymentDto = InvoicePaymentDto;
__decorate([
    (0, swagger_1.ApiProperty)({ minimum: 1 }),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], InvoicePaymentDto.prototype, "amountMinor", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['cash', 'bank_transfer', 'card', 'cheque', 'other'] }),
    (0, class_validator_1.IsIn)(['cash', 'bank_transfer', 'card', 'cheque', 'other']),
    __metadata("design:type", String)
], InvoicePaymentDto.prototype, "method", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 180),
    __metadata("design:type", String)
], InvoicePaymentDto.prototype, "idempotencyKey", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 120),
    __metadata("design:type", String)
], InvoicePaymentDto.prototype, "reference", void 0);
class UpdateMarketplaceFulfillmentDto {
    status;
    loadingDate;
    loadingSlot;
    static _OPENAPI_METADATA_FACTORY() {
        return { status: { required: true, enum: ["accepted", "preparing", "ready"], enum: ['accepted', 'preparing', 'ready'] }, loadingDate: { required: false, type: () => String, pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, loadingSlot: { required: false, enum: ["morning", "afternoon", "evening"], enum: ['morning', 'afternoon', 'evening'] } };
    }
}
exports.UpdateMarketplaceFulfillmentDto = UpdateMarketplaceFulfillmentDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['accepted', 'preparing', 'ready'], description: 'مرحله پردازش سفارش بازارگاه' }),
    (0, class_validator_1.IsIn)(['accepted', 'preparing', 'ready']),
    __metadata("design:type", String)
], UpdateMarketplaceFulfillmentDto.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ format: 'date', example: '2026-12-20', description: 'برای مرحله accepted الزامی است.' }),
    (0, class_validator_1.ValidateIf)((input) => input.status === 'accepted'),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], UpdateMarketplaceFulfillmentDto.prototype, "loadingDate", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: ['morning', 'afternoon', 'evening'], description: 'برای مرحله accepted الزامی است.' }),
    (0, class_validator_1.ValidateIf)((input) => input.status === 'accepted'),
    (0, class_validator_1.IsIn)(['morning', 'afternoon', 'evening']),
    __metadata("design:type", String)
], UpdateMarketplaceFulfillmentDto.prototype, "loadingSlot", void 0);
//# sourceMappingURL=sales.dto.js.map