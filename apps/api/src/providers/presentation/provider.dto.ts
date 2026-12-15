import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsMongoId, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested, IsObject } from 'class-validator';

export class ProviderServiceAreaDto {
  @ApiPropertyOptional({ description: 'Iranian province code.', example: '01' }) @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  @ApiPropertyOptional({ description: 'City code within the selected province.', example: '0102' }) @IsOptional() @IsString() @MaxLength(10) cityCode?: string;
  @ApiPropertyOptional({ description: 'Optional operational zone identifier.', example: 'north-qom' }) @IsOptional() @IsString() @MaxLength(80) zoneCode?: string;
  @ApiPropertyOptional({ description: 'Latitude of the service-area center.', minimum: -90, maximum: 90, example: 34.6416 }) @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @ApiPropertyOptional({ description: 'Longitude of the service-area center.', minimum: -180, maximum: 180, example: 50.8746 }) @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @ApiPropertyOptional({ description: 'Service radius in kilometers.', minimum: 0, maximum: 1000, example: 25 }) @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1000) radiusKm?: number;
}

export class ProviderCredentialDto {
  @ApiProperty({ description: 'Credential or certificate title.', example: 'گواهی مهارت فنی' }) @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional({ description: 'Issuing organization.', example: 'سازمان آموزش فنی و حرفه‌ای' }) @IsOptional() @IsString() @MaxLength(160) issuer?: string;
  @ApiPropertyOptional({ description: 'Credential reference number.', example: 'TVTO-1405-00125' }) @IsOptional() @IsString() @MaxLength(100) credentialNumber?: string;
  @ApiPropertyOptional({ description: 'Credential expiry date.' }) @IsOptional() @Type(() => Date) expiresAt?: Date;
  @ApiPropertyOptional({ description: 'Private storage key of the uploaded credential. Do not send a public URL.', example: 'provider-credentials/member-id/document-id' }) @IsOptional() @IsString() @MaxLength(300) storageKey?: string;
}

export class UpdateProviderProfileDto {
  @ApiPropertyOptional({ description: 'Provider qualification category.', example: 'transport' }) @IsOptional() @IsString() @Matches(/^[a-z][a-z0-9._-]{1,59}$/) providerCategory?: string;
  @ApiPropertyOptional({ description: 'Validated category-specific qualification fields. Sensitive document bytes must remain in private object storage.' }) @IsOptional() @IsObject() qualificationData?: Record<string, unknown>;
  @ApiPropertyOptional({ description: 'Core organization ObjectId. Omit for an individual provider profile.', example: '665f1a2b3c4d5e6f708192a4' }) @IsOptional() @IsMongoId() organizationId?: string;
  @ApiProperty({ description: 'Public display name of the provider.', example: 'خدمات کشاورزی دشت سبز' }) @IsString() @Length(2, 160) displayName!: string;
  @ApiProperty({ enum: ['person', 'organization'], description: 'Whether the provider is an individual or an organization.', example: 'organization' }) @IsIn(['person', 'organization']) providerKind!: string;
  @ApiProperty({ type: [String], description: 'Service type codes the provider is qualified to perform.', example: ['farm.mechanization', 'irrigation.repair'] }) @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) serviceTypes!: string[];
  @ApiPropertyOptional({ type: [String], description: 'Provider skills and specializations.', example: ['تعمیر تراکتور', 'آبیاری قطره‌ای'] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) skills?: string[];
  @ApiPropertyOptional({ description: 'Provider biography and additional information.', example: 'ارائه خدمات مکانیزاسیون کشاورزی در سطح استان قم.' }) @IsOptional() @IsString() @MaxLength(10000) biography?: string;
  @ApiProperty({ type: [ProviderServiceAreaDto], description: 'Geographic areas served by the provider.' }) @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ProviderServiceAreaDto) serviceAreas!: ProviderServiceAreaDto[];
  @ApiPropertyOptional({ description: 'Maximum number of concurrent assignments supported by the provider.', minimum: 1, maximum: 1000000, example: 5 }) @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(1000000) capacity?: number;
  @ApiPropertyOptional({ type: [ProviderCredentialDto], description: 'Professional credentials and supporting documents.' }) @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ProviderCredentialDto) credentials?: ProviderCredentialDto[];
}

export class CreateServiceListingDto {
  @ApiProperty({ description: 'Approved provider profile ObjectId owned by the authenticated member.', example: '665f1a2b3c4d5e6f708192a3' }) @IsMongoId() profileId!: string;
  @ApiProperty({ description: 'Stable service code used for matching incoming service requests.', example: 'farm.mechanization' }) @IsString() @Matches(/^[a-z][a-z0-9._-]{1,79}$/) serviceCode!: string;
  @ApiProperty({ description: 'Service title shown to customers and the platform.', example: 'شخم و آماده‌سازی زمین کشاورزی' }) @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional({ description: 'Detailed service description.', example: 'ارائه خدمات شخم با تراکتور و ادوات متناسب با نوع زمین.' }) @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @ApiProperty({ enum: ['fixed', 'hourly', 'daily', 'negotiable'], description: 'Pricing model for this service.', example: 'hourly' }) @IsIn(['fixed', 'hourly', 'daily', 'negotiable']) pricingModel!: string;
  @ApiPropertyOptional({ description: 'Price in minor currency units. Required unless pricingModel is negotiable.', minimum: 0, maximum: Number.MAX_SAFE_INTEGER, example: 2500000 }) @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(Number.MAX_SAFE_INTEGER) amountMinor?: number;
  @ApiProperty({ description: 'ISO 4217 currency code.', pattern: '^[A-Z]{3}$', example: 'IRR' }) @IsString() @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiPropertyOptional({ description: 'Unit code used for pricing.', example: 'hour' }) @IsOptional() @IsString() @MaxLength(30) unitCode?: string;
  @ApiPropertyOptional({ description: 'Minimum payable amount in minor currency units.' }) @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(Number.MAX_SAFE_INTEGER) minimumAmountMinor?: number;
  @ApiPropertyOptional({ description: 'Minimum billable quantity.' }) @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minimumQuantity?: number;
  @ApiPropertyOptional({ description: 'Maximum billable quantity.' }) @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maximumQuantity?: number;
  @ApiPropertyOptional({ description: 'Price validity start in ISO 8601.' }) @IsOptional() @IsString() effectiveFrom?: string;
  @ApiPropertyOptional({ description: 'Price validity end in ISO 8601.' }) @IsOptional() @IsString() effectiveTo?: string;
}

export class ReviewProviderProfileDto {
  @ApiProperty({ enum: ['approved', 'rejected'], description: 'Review decision.', example: 'approved' }) @IsIn(['approved', 'rejected']) decision!: string;
  @ApiPropertyOptional({ description: 'Review note. Required when decision is rejected.', example: 'مدرک صلاحیت حرفه‌ای خوانا نیست؛ لطفاً نسخه جدید بارگذاری شود.' }) @IsOptional() @IsString() @MaxLength(1200) note?: string;
}
