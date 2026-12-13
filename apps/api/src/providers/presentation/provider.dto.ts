import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsMongoId, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class ProviderServiceAreaDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) cityCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) zoneCode?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1000) radiusKm?: number;
}
export class ProviderCredentialDto {
  @ApiProperty() @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) issuer?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) credentialNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) storageKey?: string;
}
export class UpdateProviderProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() organizationId?: string;
  @ApiProperty() @IsString() @Length(2, 160) displayName!: string;
  @ApiProperty({ enum: ['person', 'organization'] }) @IsIn(['person', 'organization']) providerKind!: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) serviceTypes!: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) skills?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10000) biography?: string;
  @ApiProperty({ type: [ProviderServiceAreaDto] }) @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ProviderServiceAreaDto) serviceAreas!: ProviderServiceAreaDto[];
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(1000000) capacity?: number;
  @ApiPropertyOptional({ type: [ProviderCredentialDto] }) @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ProviderCredentialDto) credentials?: ProviderCredentialDto[];
}
export class CreateServiceListingDto {
  @ApiProperty() @IsMongoId() profileId!: string;
  @ApiProperty() @IsString() @Matches(/^[a-z][a-z0-9._-]{1,79}$/) serviceCode!: string;
  @ApiProperty() @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @ApiProperty({ enum: ['fixed', 'hourly', 'daily', 'negotiable'] }) @IsIn(['fixed', 'hourly', 'daily', 'negotiable']) pricingModel!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(Number.MAX_SAFE_INTEGER) amountMinor?: number;
  @ApiProperty() @IsString() @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) unitCode?: string;
}
export class ReviewProviderProfileDto {
  @ApiProperty({ enum: ['approved', 'rejected'] }) @IsIn(['approved', 'rejected']) decision!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1200) note?: string;
}
