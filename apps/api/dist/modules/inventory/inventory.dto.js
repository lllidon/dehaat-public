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
exports.InventoryTransferDto = exports.InventoryAdjustmentDto = exports.InventoryReceiptDto = exports.WarehouseDto = void 0;
const openapi = require("@nestjs/swagger");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
class WarehouseDto {
    code;
    name;
    address;
    description;
    province;
    provinceCode;
    city;
    cityCode;
    latitude;
    longitude;
    static _OPENAPI_METADATA_FACTORY() {
        return { code: { required: true, type: () => String, minLength: 2, maxLength: 24 }, name: { required: true, type: () => String, minLength: 2, maxLength: 120 }, address: { required: false, type: () => String, minLength: 1, maxLength: 1000 }, description: { required: false, type: () => String, minLength: 1, maxLength: 1000 }, province: { required: false, type: () => String, minLength: 1, maxLength: 100 }, provinceCode: { required: false, type: () => String, minLength: 1, maxLength: 10, pattern: "^\\d{1,10}$" }, city: { required: false, type: () => String, minLength: 1, maxLength: 100 }, cityCode: { required: false, type: () => String, minLength: 1, maxLength: 10, pattern: "^\\d{1,10}$" }, latitude: { required: false, type: () => Number, nullable: true, minimum: -90, maximum: 90 }, longitude: { required: false, type: () => Number, nullable: true, minimum: -180, maximum: 180 } };
    }
}
exports.WarehouseDto = WarehouseDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'BRANCH-01' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 24),
    __metadata("design:type", String)
], WarehouseDto.prototype, "code", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'انبار مرکزی' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 120),
    __metadata("design:type", String)
], WarehouseDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 1000),
    __metadata("design:type", String)
], WarehouseDto.prototype, "address", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 1000),
    __metadata("design:type", String)
], WarehouseDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ maxLength: 100 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], WarehouseDto.prototype, "province", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ maxLength: 10 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 10),
    (0, class_validator_1.Matches)(/^\d{1,10}$/),
    __metadata("design:type", String)
], WarehouseDto.prototype, "provinceCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ maxLength: 100 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], WarehouseDto.prototype, "city", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ maxLength: 10 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 10),
    (0, class_validator_1.Matches)(/^\d{1,10}$/),
    __metadata("design:type", String)
], WarehouseDto.prototype, "cityCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: -90, maximum: 90, description: 'Latitude in decimal degrees.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Object)
], WarehouseDto.prototype, "latitude", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: -180, maximum: 180, description: 'Longitude in decimal degrees.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Object)
], WarehouseDto.prototype, "longitude", void 0);
class InventoryReceiptDto {
    productId;
    warehouseId;
    quantity;
    unitCode;
    qualityCode;
    unitCostMinor;
    idempotencyKey;
    reason;
    static _OPENAPI_METADATA_FACTORY() {
        return { productId: { required: true, type: () => String }, warehouseId: { required: true, type: () => String }, quantity: { required: true, type: () => Number, minimum: 0.000001, maximum: 1000000000 }, unitCode: { required: true, type: () => String, minLength: 1, maxLength: 30 }, qualityCode: { required: false, type: () => String, pattern: "^[A-Z0-9]$" }, unitCostMinor: { required: true, type: () => Number, minimum: 0, maximum: Number.MAX_SAFE_INTEGER }, idempotencyKey: { required: true, type: () => String, minLength: 8, maxLength: 180 }, reason: { required: false, type: () => String, minLength: 1, maxLength: 500 } };
    }
}
exports.InventoryReceiptDto = InventoryReceiptDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], InventoryReceiptDto.prototype, "productId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], InventoryReceiptDto.prototype, "warehouseId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minimum: 0.000001 }),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 6 }),
    (0, class_validator_1.Min)(0.000001),
    (0, class_validator_1.Max)(1_000_000_000),
    __metadata("design:type", Number)
], InventoryReceiptDto.prototype, "quantity", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'piece' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], InventoryReceiptDto.prototype, "unitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '1', description: 'One-character quality code defined by the root category; 0 means unclassified.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z0-9]$/i),
    __metadata("design:type", String)
], InventoryReceiptDto.prototype, "qualityCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minimum: 0, description: 'Purchase cost per selected unit, in the tenant currency unit.' }),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 0 }),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], InventoryReceiptDto.prototype, "unitCostMinor", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 180),
    __metadata("design:type", String)
], InventoryReceiptDto.prototype, "idempotencyKey", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 500),
    __metadata("design:type", String)
], InventoryReceiptDto.prototype, "reason", void 0);
class InventoryAdjustmentDto {
    unitCostMinor;
    productId;
    warehouseId;
    quantityDelta;
    unitCode;
    qualityCode;
    reason;
    idempotencyKey;
    static _OPENAPI_METADATA_FACTORY() {
        return { unitCostMinor: { required: false, type: () => Number, minimum: 1, maximum: Number.MAX_SAFE_INTEGER }, productId: { required: true, type: () => String }, warehouseId: { required: true, type: () => String }, unitCode: { required: true, type: () => String, minLength: 1, maxLength: 30 }, qualityCode: { required: false, type: () => String, pattern: "^[A-Z0-9]$" }, reason: { required: true, type: () => String, minLength: 3, maxLength: 500 }, idempotencyKey: { required: true, type: () => String, minLength: 8, maxLength: 180 } };
    }
}
exports.InventoryAdjustmentDto = InventoryAdjustmentDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 1 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 0 }),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], InventoryAdjustmentDto.prototype, "unitCostMinor", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], InventoryAdjustmentDto.prototype, "productId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], InventoryAdjustmentDto.prototype, "warehouseId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Signed quantity in the selected unit.' }),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 6 }),
    (0, class_validator_1.Min)(-1_000_000_000),
    (0, class_validator_1.Max)(1_000_000_000),
    __metadata("design:type", Number)
], InventoryAdjustmentDto.prototype, "quantityDelta", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], InventoryAdjustmentDto.prototype, "unitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '1', description: 'One-character quality code defined by the root category; 0 means unclassified.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z0-9]$/i),
    __metadata("design:type", String)
], InventoryAdjustmentDto.prototype, "qualityCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 500),
    __metadata("design:type", String)
], InventoryAdjustmentDto.prototype, "reason", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 180),
    __metadata("design:type", String)
], InventoryAdjustmentDto.prototype, "idempotencyKey", void 0);
class InventoryTransferDto {
    productId;
    fromWarehouseId;
    toWarehouseId;
    quantity;
    unitCode;
    qualityCode;
    idempotencyKey;
    reason;
    static _OPENAPI_METADATA_FACTORY() {
        return { productId: { required: true, type: () => String }, fromWarehouseId: { required: true, type: () => String }, toWarehouseId: { required: true, type: () => String }, quantity: { required: true, type: () => Number, minimum: 0.000001, maximum: 1000000000 }, unitCode: { required: true, type: () => String, minLength: 1, maxLength: 30 }, qualityCode: { required: false, type: () => String, pattern: "^[A-Z0-9]$" }, idempotencyKey: { required: true, type: () => String, minLength: 8, maxLength: 180 }, reason: { required: false, type: () => String, minLength: 1, maxLength: 500 } };
    }
}
exports.InventoryTransferDto = InventoryTransferDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], InventoryTransferDto.prototype, "productId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], InventoryTransferDto.prototype, "fromWarehouseId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], InventoryTransferDto.prototype, "toWarehouseId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minimum: 0.000001 }),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 6 }),
    (0, class_validator_1.Min)(0.000001),
    (0, class_validator_1.Max)(1_000_000_000),
    __metadata("design:type", Number)
], InventoryTransferDto.prototype, "quantity", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], InventoryTransferDto.prototype, "unitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '1', description: 'One-character quality code defined by the root category; 0 means unclassified.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z0-9]$/i),
    __metadata("design:type", String)
], InventoryTransferDto.prototype, "qualityCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 180),
    __metadata("design:type", String)
], InventoryTransferDto.prototype, "idempotencyKey", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 500),
    __metadata("design:type", String)
], InventoryTransferDto.prototype, "reason", void 0);
//# sourceMappingURL=inventory.dto.js.map