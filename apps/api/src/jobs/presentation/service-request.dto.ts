import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsMongoId, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class ServiceRequestLocationDto {
  @ApiProperty({ description: 'Human-readable service location label.', example: 'مزرعه نمونه، قم' }) @IsString() @Length(2, 160) label!: string;
  @ApiPropertyOptional({ description: 'Province code.', example: '01' }) @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  @ApiPropertyOptional({ description: 'City code.', example: '0102' }) @IsOptional() @IsString() @MaxLength(10) cityCode?: string;
  @ApiPropertyOptional({ description: 'Street address or additional location details.', example: 'جاده جعفریه، کیلومتر ۵' }) @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiProperty({ description: 'Latitude in decimal degrees.', minimum: -90, maximum: 90, example: 34.6416 }) @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty({ description: 'Longitude in decimal degrees.', minimum: -180, maximum: 180, example: 50.8746 }) @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude!: number;
}

export class CreateServiceRequestIntegrationDto {
  @ApiProperty({ description: 'Service code used to find eligible providers.', example: 'farm.mechanization' }) @IsString() @Matches(/^[a-z][a-z0-9._-]{1,79}$/) serviceCode!: string;
  @ApiProperty({ description: 'Short title of the requested service.', example: 'آماده‌سازی زمین برای کشت برنج' }) @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional({ description: 'Detailed description and customer requirements.', example: 'آماده‌سازی ۳ هکتار زمین؛ دسترسی از مسیر روستایی.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiProperty({ description: 'Core organization ObjectId that owns the request.', example: '665f1a2b3c4d5e6f708192a4' }) @IsString() @IsMongoId() requesterOrganizationId!: string;
  @ApiProperty({ description: 'Originating platform identifier.', example: 'dehaat-business' }) @IsString() @Length(2, 40) sourceSystem!: string;
  @ApiProperty({ description: 'Reference of the originating order or workflow.', example: 'ORD-1405-000125' }) @IsString() @Length(2, 120) sourceReference!: string;
  @ApiProperty({ description: 'Unique idempotency key for safe retries. Use the same key when retrying the same request.', example: 'business-order-125-service-1' }) @IsString() @Length(12, 120) idempotencyKey!: string;
  @ApiProperty({ type: ServiceRequestLocationDto, description: 'Geographic location where the service is required.' }) @ValidateNested() @Type(() => ServiceRequestLocationDto) location!: ServiceRequestLocationDto;
  @ApiPropertyOptional({ description: 'Requested service start time in ISO 8601 format.', example: '2026-12-20T08:00:00.000Z' }) @IsOptional() @IsDateString() scheduledFrom?: string;
  @ApiPropertyOptional({ description: 'Requested service end time in ISO 8601 format. Must be later than scheduledFrom.', example: '2026-12-20T16:00:00.000Z' }) @IsOptional() @IsDateString() scheduledTo?: string;
}

export class SubmitServiceQuoteDto {
  @ApiProperty({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountMinor!: number;

  @ApiProperty({ pattern: '^[A-Z]{3}$', example: 'IRR' })
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currencyCode!: string;

  @ApiPropertyOptional({ example: 'ton' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  unitCode?: string;

  @ApiPropertyOptional({ example: 'هزینه سوخت و بارگیری در مبلغ لحاظ شده است.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ description: 'Quote expiry in ISO 8601 format.' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class AcceptServiceQuoteDto {
  @ApiProperty({ description: 'Assignment ObjectId containing the selected provider quote.' })
  @IsMongoId()
  assignmentId!: string;

  @ApiProperty({ description: 'Requester organization ObjectId from the trusted integration context.' })
  @IsMongoId()
  requesterOrganizationId!: string;
}

export class ServiceProofDto {
  @ApiProperty({ description: 'Private object-storage key owned by the authenticated provider. Public URLs are not accepted.', example: 'service-proofs/member-id/proof-123.jpg' }) @IsString() @Length(10, 300) storageKey!: string;
  @ApiPropertyOptional({ description: 'Optional note describing the proof.', example: 'تصویر پایان عملیات و تحویل زمین' }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class UpdateServiceJobDto {
  @ApiProperty({ enum: ['in_progress', 'completed'], description: 'New assignment status. Only accepted -> in_progress -> completed is supported.', example: 'in_progress' }) @IsIn(['in_progress', 'completed']) status!: string;
  @ApiPropertyOptional({ type: [ServiceProofDto], description: 'Proofs are required when completing an assignment.' }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ServiceProofDto) proofs?: ServiceProofDto[];
  @ApiPropertyOptional({ description: 'Provider note for the assignment timeline.', example: 'عملیات طبق برنامه آغاز شد.' }) @IsOptional() @IsString() @MaxLength(1000) providerNote?: string;
}
