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
exports.UpdateProductDto = exports.UpdateBrandDto = exports.UpdateCategoryDto = exports.ProductDto = exports.UpdateProductAttributeDefinitionDto = exports.ProductAttributeDefinitionDto = exports.ProductAttributeValueDto = exports.ProductPriceDto = exports.BrandDto = exports.CategoryDto = exports.CategoryQualityLevelDto = void 0;
const openapi = require("@nestjs/swagger");
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
class CategoryQualityLevelDto {
    code;
    label;
    sortOrder;
    isActive;
    static _OPENAPI_METADATA_FACTORY() {
        return { code: { required: true, type: () => String, pattern: "^[A-Z1-9]$" }, label: { required: true, type: () => String, minLength: 1, maxLength: 40 }, sortOrder: { required: false, type: () => Number, minimum: 0, maximum: 10000 }, isActive: { required: false, type: () => Boolean } };
    }
}
exports.CategoryQualityLevelDto = CategoryQualityLevelDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: '1' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z1-9]$/),
    __metadata("design:type", String)
], CategoryQualityLevelDto.prototype, "code", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'عالی' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 40),
    __metadata("design:type", String)
], CategoryQualityLevelDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(10000),
    __metadata("design:type", Number)
], CategoryQualityLevelDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CategoryQualityLevelDto.prototype, "isActive", void 0);
class CategoryDto {
    name;
    slug;
    parentId;
    imageUrl;
    thumbnailUrl;
    description;
    qualityLevels;
    static _OPENAPI_METADATA_FACTORY() {
        return { name: { required: true, type: () => String, minLength: 2, maxLength: 160 }, slug: { required: true, type: () => String, minLength: 2, maxLength: 160, pattern: "^[\\p{L}\\p{M}\\p{N}]+(?:-[\\p{L}\\p{M}\\p{N}]+)*$" }, parentId: { required: false, type: () => String }, imageUrl: { required: false, type: () => String, minLength: 1, maxLength: 2048 }, thumbnailUrl: { required: false, type: () => String, minLength: 1, maxLength: 2048 }, description: { required: false, type: () => String, minLength: 1, maxLength: 3000 }, qualityLevels: { required: false, type: () => [require("./catalog.dto").CategoryQualityLevelDto], maxItems: 9 } };
    }
}
exports.CategoryDto = CategoryDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], CategoryDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    (0, class_validator_1.Matches)(/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u),
    __metadata("design:type", String)
], CategoryDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], CategoryDto.prototype, "parentId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 2048),
    __metadata("design:type", String)
], CategoryDto.prototype, "imageUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 2048),
    __metadata("design:type", String)
], CategoryDto.prototype, "thumbnailUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 3000),
    __metadata("design:type", String)
], CategoryDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [CategoryQualityLevelDto], maxItems: 9 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(9),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => CategoryQualityLevelDto),
    __metadata("design:type", Array)
], CategoryDto.prototype, "qualityLevels", void 0);
class BrandDto {
    name;
    slug;
    imageUrl;
    thumbnailUrl;
    description;
    static _OPENAPI_METADATA_FACTORY() {
        return { name: { required: true, type: () => String, minLength: 2, maxLength: 160 }, slug: { required: true, type: () => String, minLength: 2, maxLength: 160, pattern: "^[\\p{L}\\p{M}\\p{N}]+(?:-[\\p{L}\\p{M}\\p{N}]+)*$" }, imageUrl: { required: false, type: () => String, minLength: 1, maxLength: 2048 }, thumbnailUrl: { required: false, type: () => String, minLength: 1, maxLength: 2048 }, description: { required: false, type: () => String, minLength: 1, maxLength: 3000 } };
    }
}
exports.BrandDto = BrandDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], BrandDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    (0, class_validator_1.Matches)(/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u),
    __metadata("design:type", String)
], BrandDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 2048),
    __metadata("design:type", String)
], BrandDto.prototype, "imageUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 2048),
    __metadata("design:type", String)
], BrandDto.prototype, "thumbnailUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 3000),
    __metadata("design:type", String)
], BrandDto.prototype, "description", void 0);
class ProductPriceDto {
    tierCode;
    amountMinor;
    minQuantity;
    maxQuantity;
    customerId;
    warehouseId;
    effectiveFrom;
    effectiveTo;
    priority;
    static _OPENAPI_METADATA_FACTORY() {
        return { tierCode: { required: true, enum: ["retail", "wholesale", "contract"], enum: ['retail', 'wholesale', 'contract'] }, amountMinor: { required: true, type: () => Number, minimum: 0, maximum: Number.MAX_SAFE_INTEGER }, minQuantity: { required: false, type: () => Number, minimum: 0 }, maxQuantity: { required: false, type: () => Number, minimum: 0 }, customerId: { required: false, type: () => String }, warehouseId: { required: false, type: () => String }, effectiveFrom: { required: false, type: () => String }, effectiveTo: { required: false, type: () => String }, priority: { required: false, type: () => Number, minimum: 0, maximum: 10000 } };
    }
}
exports.ProductPriceDto = ProductPriceDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['retail', 'wholesale', 'contract'] }),
    (0, class_validator_1.IsIn)(['retail', 'wholesale', 'contract']),
    __metadata("design:type", String)
], ProductPriceDto.prototype, "tierCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minimum: 0, description: 'Integer amount in the tenant currency unit, per base unit.' }),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], ProductPriceDto.prototype, "amountMinor", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, description: 'Minimum quantity in the product base unit.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], ProductPriceDto.prototype, "minQuantity", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, description: 'Maximum quantity in the product base unit.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], ProductPriceDto.prototype, "maxQuantity", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], ProductPriceDto.prototype, "customerId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], ProductPriceDto.prototype, "warehouseId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'ISO 8601 start of price validity.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], ProductPriceDto.prototype, "effectiveFrom", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'ISO 8601 end of price validity.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], ProductPriceDto.prototype, "effectiveTo", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0, maximum: 10000 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(10000),
    __metadata("design:type", Number)
], ProductPriceDto.prototype, "priority", void 0);
class ProductAttributeValueDto {
    code;
    value;
    static _OPENAPI_METADATA_FACTORY() {
        return { code: { required: true, type: () => String, minLength: 1, maxLength: 80 }, value: { required: true, type: () => Object } };
    }
}
exports.ProductAttributeValueDto = ProductAttributeValueDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], ProductAttributeValueDto.prototype, "code", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsDefined)(),
    (0, class_validator_1.Allow)(),
    __metadata("design:type", Object)
], ProductAttributeValueDto.prototype, "value", void 0);
class ProductAttributeDefinitionDto {
    name;
    type;
    options;
    unit;
    isRequired;
    sort;
    static _OPENAPI_METADATA_FACTORY() {
        return { name: { required: true, type: () => String, minLength: 2, maxLength: 100 }, type: { required: true, enum: ["number", "boolean", "text", "select"], enum: ['text', 'number', 'select', 'boolean'] }, options: { required: false, type: () => [String], maxItems: 50 }, unit: { required: false, type: () => String, minLength: 1, maxLength: 30 }, isRequired: { required: false, type: () => Boolean }, sort: { required: false, type: () => Number, minimum: 0, maximum: 10000 } };
    }
}
exports.ProductAttributeDefinitionDto = ProductAttributeDefinitionDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 100),
    __metadata("design:type", String)
], ProductAttributeDefinitionDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: ['text', 'number', 'select', 'boolean'] }),
    (0, class_validator_1.IsIn)(['text', 'number', 'select', 'boolean']),
    __metadata("design:type", String)
], ProductAttributeDefinitionDto.prototype, "type", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String], maxItems: 50 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], ProductAttributeDefinitionDto.prototype, "options", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], ProductAttributeDefinitionDto.prototype, "unit", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ProductAttributeDefinitionDto.prototype, "isRequired", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(10000),
    __metadata("design:type", Number)
], ProductAttributeDefinitionDto.prototype, "sort", void 0);
class UpdateProductAttributeDefinitionDto extends (0, swagger_1.PartialType)(ProductAttributeDefinitionDto) {
    static _OPENAPI_METADATA_FACTORY() {
        return {};
    }
}
exports.UpdateProductAttributeDefinitionDto = UpdateProductAttributeDefinitionDto;
class ProductDto {
    name;
    categoryId;
    brandId;
    baseUnitCode;
    secondaryUnitCode;
    secondaryToBaseNumerator;
    secondaryToBaseDenominator;
    barcode;
    description;
    imageUrl;
    gallery;
    purchasePriceMinor;
    prices;
    attributes;
    static _OPENAPI_METADATA_FACTORY() {
        return { name: { required: true, type: () => String, minLength: 2, maxLength: 180 }, categoryId: { required: true, type: () => String }, brandId: { required: false, type: () => String }, baseUnitCode: { required: false, type: () => String, minLength: 1, maxLength: 30 }, secondaryUnitCode: { required: false, type: () => String, minLength: 1, maxLength: 30 }, secondaryToBaseNumerator: { required: false, type: () => Number, minimum: 1, maximum: Number.MAX_SAFE_INTEGER }, secondaryToBaseDenominator: { required: false, type: () => Number, minimum: 1, maximum: Number.MAX_SAFE_INTEGER }, barcode: { required: false, type: () => String, minLength: 1, maxLength: 64 }, description: { required: false, type: () => String, minLength: 1, maxLength: 5000 }, imageUrl: { required: false, type: () => String, minLength: 1, maxLength: 2048 }, gallery: { required: false, type: () => [String], maxItems: 20 }, purchasePriceMinor: { required: false, type: () => Number, minimum: 0, maximum: Number.MAX_SAFE_INTEGER }, prices: { required: false, type: () => [require("./catalog.dto").ProductPriceDto], maxItems: 100 }, attributes: { required: false, type: () => [require("./catalog.dto").ProductAttributeValueDto], maxItems: 50 } };
    }
}
exports.ProductDto = ProductDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 180),
    __metadata("design:type", String)
], ProductDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], ProductDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], ProductDto.prototype, "brandId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: 'kg', description: 'Optional; defaults to kilogram (kg).' }),
    (0, class_validator_1.ValidateIf)((_object, value) => value !== undefined && value !== null && String(value).trim() !== ''),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], ProductDto.prototype, "baseUnitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], ProductDto.prototype, "secondaryUnitCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 1 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], ProductDto.prototype, "secondaryToBaseNumerator", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 1 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], ProductDto.prototype, "secondaryToBaseDenominator", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 64),
    __metadata("design:type", String)
], ProductDto.prototype, "barcode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 5000),
    __metadata("design:type", String)
], ProductDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 2048),
    __metadata("design:type", String)
], ProductDto.prototype, "imageUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    __metadata("design:type", Array)
], ProductDto.prototype, "gallery", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ minimum: 0 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(Number.MAX_SAFE_INTEGER),
    __metadata("design:type", Number)
], ProductDto.prototype, "purchasePriceMinor", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [ProductPriceDto], maxItems: 100 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProductPriceDto),
    __metadata("design:type", Array)
], ProductDto.prototype, "prices", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [ProductAttributeValueDto], maxItems: 50 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProductAttributeValueDto),
    __metadata("design:type", Array)
], ProductDto.prototype, "attributes", void 0);
class UpdateCategoryDto extends (0, swagger_1.PartialType)(CategoryDto) {
    static _OPENAPI_METADATA_FACTORY() {
        return {};
    }
}
exports.UpdateCategoryDto = UpdateCategoryDto;
class UpdateBrandDto extends (0, swagger_1.PartialType)(BrandDto) {
    static _OPENAPI_METADATA_FACTORY() {
        return {};
    }
}
exports.UpdateBrandDto = UpdateBrandDto;
class UpdateProductDto extends (0, swagger_1.PartialType)(ProductDto) {
    static _OPENAPI_METADATA_FACTORY() {
        return {};
    }
}
exports.UpdateProductDto = UpdateProductDto;
//# sourceMappingURL=catalog.dto.js.map