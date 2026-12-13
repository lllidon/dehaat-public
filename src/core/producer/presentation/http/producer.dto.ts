import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class ProducerSiteDto {
  @ApiProperty() @IsString() @Length(2, 120) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) cityCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10000000) areaHectares?: number;
}
export class ProducerCertificationDto {
  @ApiProperty() @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) issuer?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) certificateNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() issuedAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) storageKey?: string;
}
export class UpdateProducerProfileDto {
  @ApiProperty({ enum: ['farm', 'orchard', 'livestock', 'poultry', 'aquaculture', 'greenhouse', 'processing', 'cooperative', 'other'] })
  @IsIn(['farm', 'orchard', 'livestock', 'poultry', 'aquaculture', 'greenhouse', 'processing', 'cooperative', 'other']) producerKind!: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) productCategoryCodes?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) productionMethods?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1000000000000) annualCapacity?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[a-z0-9][a-z0-9-]{0,29}$/) capacityUnitCode?: string;
  @ApiPropertyOptional({ type: [ProducerSiteDto] }) @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ProducerSiteDto) sites?: ProducerSiteDto[];
  @ApiPropertyOptional({ type: [ProducerCertificationDto] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ProducerCertificationDto) certifications?: ProducerCertificationDto[];
}
export class ReviewProducerProfileDto {
  @ApiProperty({ enum: ['approved', 'rejected', 'changes_requested'] }) @IsIn(['approved', 'rejected', 'changes_requested']) decision!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1200) note?: string;
}
