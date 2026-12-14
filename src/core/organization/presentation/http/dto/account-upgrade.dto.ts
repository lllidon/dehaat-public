import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsMongoId, IsObject,
  IsOptional, IsString, Length, MaxLength, Matches,
} from 'class-validator';

export const requestedRoleCodes = ['producer', 'business_owner', 'service_provider', 'driver', 'inspector'];
export const accountUpgradeDocumentTypes = [
  'vehicle_card_front', 'vehicle_card_back', 'driver_license_front', 'driver_license_back',
  'vehicle_insurance', 'vehicle_technical_inspection', 'vehicle_ownership',
  'land_ownership', 'land_lease', 'farm_permit', 'site_photo', 'production_certificate',
  'national_id_front', 'national_id_back', 'education_certificate', 'professional_license',
  'resume', 'course_certificate', 'work_sample', 'company_registration', 'latest_gazette',
  'business_license', 'tax_certificate', 'representative_identity', 'premises_evidence',
  'other_supporting_document',
];

export class CreateAccountUpgradeDto {
  @ApiProperty({ type: [String], enum: requestedRoleCodes, example: ['producer'] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1) @ArrayUnique() @IsIn(requestedRoleCodes, { each: true })
  requestedRoles!: string[];

  @ApiProperty({ maxLength: 160 })
  @IsString() @Length(2, 160)
  organizationName!: string;

  @ApiPropertyOptional({ enum: ['company', 'sole_proprietor', 'cooperative'] })
  @IsOptional() @IsIn(['company', 'sole_proprietor', 'cooperative'])
  organizationType?: string;

  @ApiPropertyOptional({ example: 'EAGL', description: 'Customer-proposed four-letter English business code; final assignment is confirmed by a platform administrator.' })
  @IsOptional() @IsString() @Matches(/^[A-Za-z]{4}$/)
  requestedBusinessCode?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(32) @Matches(/^[0-9A-Za-z-]*$/)
  nationalId?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^\d{0,10}$/)
  provinceCode?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(10) @Matches(/^\d{0,10}$/)
  cityCode?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(500)
  address?: string;

  @ApiProperty({ maxLength: 4000 })
  @IsString() @Length(10, 4000)
  activityDescription!: string;

  @ApiProperty({ type: Object, description: 'Role-specific structured application fields.' })
  @IsObject()
  details!: Record<string, unknown>;

  @ApiPropertyOptional({ type: [String], description: 'IDs of uploaded evidence documents.' })
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ArrayUnique() @IsMongoId({ each: true })
  documentIds?: string[];

  @ApiPropertyOptional({ description: 'Approved request ID when submitting an amendment.' })
  @IsOptional() @IsMongoId()
  amendsRequestId?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional() @IsString() @MaxLength(2000)
  applicantNote?: string;
}

export class UploadAccountUpgradeDocumentDto {
  @ApiProperty({ enum: requestedRoleCodes })
  @IsIn(requestedRoleCodes)
  roleCode!: string;

  @ApiProperty({ enum: accountUpgradeDocumentTypes })
  @IsIn(accountUpgradeDocumentTypes)
  documentType!: string;
}

export class ReviewAccountUpgradeDto {
  @ApiProperty({ enum: ['approved', 'rejected', 'changes_requested'] })
  @IsIn(['approved', 'rejected', 'changes_requested'])
  decision!: 'approved' | 'rejected' | 'changes_requested';

  @ApiPropertyOptional({ maxLength: 1500 })
  @IsOptional() @IsString() @MaxLength(1500)
  reviewNote?: string;

  @ApiPropertyOptional({ example: 'EAGL', description: 'Final business code assigned by the platform administrator.' })
  @IsOptional() @IsString() @Matches(/^[A-Za-z]{4}$/)
  businessCode?: string;
}
