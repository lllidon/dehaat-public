
import { PartialType, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsEnum, IsInt, IsMongoId,
  IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ProductAttributeType, UnitDimension } from '../../../domain/catalog.enums';

export class CatalogEntryDto {
  @ApiProperty({ maxLength: 160 }) @IsString() @MaxLength(160) name!: string;
  @ApiProperty({ example: 'local-cucumber' }) @IsString()
  @Matches(/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u) slug!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(180) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) shortDescription?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) imageUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) thumbnailUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) imageAlt?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @IsMongoId({ each: true }) tagIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10000) sortOrder?: number;
}

export class CategoryQualityLevelDto {
  @ApiProperty({ example: '1', description: 'One-character code appended to the base product SKU. Code 0 is reserved.' })
  @IsString() @Matches(/^[A-Z1-9]$/) code!: string;
  @ApiProperty({ example: 'عالی' }) @IsString() @MaxLength(40) label!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10000) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CreateCategoryDto extends CatalogEntryDto {
  @ApiProperty({ example: 'VEG' }) @IsString() @Matches(/^[A-Z0-9][A-Z0-9_-]*$/) code!: string;
  @ApiPropertyOptional({ description: 'Parent category ID; only a root category can be selected.' })
  @IsOptional() @IsMongoId() parentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ type: [CategoryQualityLevelDto], maxItems: 9, description: 'Root-category quality options inherited by all child categories.' })
  @IsOptional() @IsArray() @ArrayMaxSize(9) @ValidateNested({ each: true }) @Type(() => CategoryQualityLevelDto) qualityLevels?: CategoryQualityLevelDto[];
}
export class UpdateCategoryDto {
  @ApiPropertyOptional({ description: 'Set to a root category ID to move this category under it, or null to make it a root category. Hierarchy and data-integrity checks are enforced by the controller.' })
  @IsOptional() @IsMongoId() parentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(180) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) shortDescription?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) imageUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) thumbnailUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10000) sortOrder?: number;
  @ApiPropertyOptional({ type: [CategoryQualityLevelDto], maxItems: 9, description: 'Only root categories may define quality options.' })
  @IsOptional() @IsArray() @ArrayMaxSize(9) @ValidateNested({ each: true }) @Type(() => CategoryQualityLevelDto) qualityLevels?: CategoryQualityLevelDto[];
}
export class CreateBrandDto extends CatalogEntryDto {
  @ApiProperty({ example: 'LOCAL' }) @IsString() @Matches(/^[A-Z0-9][A-Z0-9_-]*$/) code!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) website?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) manufacturerName?: string;
}
export class UpdateBrandDto extends PartialType(CreateBrandDto) {}

export class ProductAttributeDto {
  @ApiProperty() @IsString() @Matches(/^[a-z0-9][a-z0-9._-]*$/) key!: string;
  @ApiProperty() @IsString() @MaxLength(100) label!: string;
  @ApiProperty({ description: 'Values are stored as strings; multiselect values are JSON string arrays.' })
  @IsString() @MaxLength(500) value!: string;
  @ApiPropertyOptional({ enum: ProductAttributeType }) @IsOptional() @IsEnum(ProductAttributeType) valueType?: ProductAttributeType;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) unitCode?: string;
}
export class ProductDimensionsDto {
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0.001) @Max(100000) lengthMm!: number;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0.001) @Max(100000) widthMm!: number;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0.001) @Max(100000) heightMm!: number;
}
export class ProductPhysicalDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0.001) @Max(10000) standardDensityKgM3?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0.001) @Max(100000000) shippingWeightG?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresRefrigeration?: boolean;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(-80) @Max(80) temperatureMinC?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(-80) @Max(80) temperatureMaxC?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() fragile?: boolean;
  @ApiPropertyOptional({ type: ProductDimensionsDto }) @IsOptional() @ValidateNested() @Type(() => ProductDimensionsDto) shippingDimensions?: ProductDimensionsDto;
}
export class CreateProductDto extends CatalogEntryDto {
  @ApiPropertyOptional({ description: 'Automatically generated from the selected category code and a sequential counter.' })
  @Transform(({ value }) => typeof value === 'string' && !value.trim() ? undefined : value)
  @IsOptional() @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]*$/) sku?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[A-Z0-9-]{4,64}$/) barcode?: string;
  @ApiProperty() @IsMongoId() categoryId!: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() brandId?: string;
  @ApiProperty({ example: 'kg' }) @IsString() @Matches(/^[a-z0-9][a-z0-9-]{0,29}$/) baseUnitCode!: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ArrayUnique() alternativeUnitCodes?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(20) gallery?: string[];
  @ApiPropertyOptional({ type: [ProductAttributeDto] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ProductAttributeDto) attributes?: ProductAttributeDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[A-Z]{2}$/) originCountryCode?: string;
  @ApiPropertyOptional({ type: ProductPhysicalDto }) @IsOptional() @ValidateNested() @Type(() => ProductPhysicalDto) physical?: ProductPhysicalDto;
}
export class UpdateProductDto extends PartialType(CreateProductDto) {}
export class CreateProductVariantDto extends CatalogEntryDto {
  @ApiProperty({ example: 'VEG-CUC-001-A' }) @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]*$/) sku!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[A-Z0-9-]{4,64}$/) barcode?: string;
  @ApiProperty({ example: 'kg' }) @IsString() @Matches(/^[a-z0-9][a-z0-9-]{0,29}$/) baseUnitCode!: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ArrayUnique() alternativeUnitCodes?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(20) gallery?: string[];
  @ApiPropertyOptional({ type: [ProductAttributeDto] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ProductAttributeDto) attributes?: ProductAttributeDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[A-Z]{2}$/) originCountryCode?: string;
  @ApiPropertyOptional({ type: ProductPhysicalDto }) @IsOptional() @ValidateNested() @Type(() => ProductPhysicalDto) physical?: ProductPhysicalDto;
}
export class CreateAttributeDefinitionDto {
  @ApiProperty() @IsString() @Matches(/^[a-z0-9][a-z0-9._-]*$/) key!: string;
  @ApiProperty() @IsString() @MaxLength(100) label!: string;
  @ApiProperty({ enum: ProductAttributeType }) @IsEnum(ProductAttributeType) type!: ProductAttributeType;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(100) options?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() required?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFilterable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isVariantAxis?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10000) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) unitCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() validation?: { min?: number; max?: number; pattern?: string };
}
export class UpdateAttributeDefinitionDto extends PartialType(CreateAttributeDefinitionDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CreateUnitDto {
  @ApiProperty() @IsString() @Matches(/^[a-z0-9][a-z0-9-]{0,29}$/) code!: string;
  @ApiProperty() @IsString() @MaxLength(24) symbol!: string;
  @ApiProperty() @IsString() @MaxLength(80) nameFa!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nameEn?: string;
  @ApiProperty({ enum: UnitDimension }) @IsEnum(UnitDimension) dimension!: UnitDimension;
  @ApiProperty() @IsString() @Matches(/^[a-z0-9][a-z0-9-]{0,29}$/) baseUnitCode!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0.0000001) factorToBase?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isBase?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(6) decimalPlaces?: number;
}
export class UpdateUnitDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(24) symbol?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nameFa?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0.0000001) factorToBase?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(6) decimalPlaces?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
