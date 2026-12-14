import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, Length, MaxLength, Matches } from 'class-validator';

const requestedRoleCodes = ['producer', 'business_owner', 'service_provider', 'driver', 'inspector'];

export class CreateAccountUpgradeDto {
  @ApiProperty({ type: [String], enum: requestedRoleCodes, example: ['producer'] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @ArrayUnique() @IsIn(requestedRoleCodes, { each: true })
  requestedRoles!: string[];

  @ApiProperty({ maxLength: 160 })
  @IsString() @Length(2, 160)
  organizationName!: string;

  @ApiPropertyOptional({ enum: ['company', 'sole_proprietor', 'cooperative'] })
  @IsOptional() @IsIn(['company', 'sole_proprietor', 'cooperative'])
  organizationType?: string;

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

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional() @IsString() @MaxLength(2000)
  applicantNote?: string;
}

export class ReviewAccountUpgradeDto {
  @ApiProperty({ enum: ['approved', 'rejected'] })
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @ApiPropertyOptional({ maxLength: 1500 })
  @IsOptional() @IsString() @MaxLength(1500)
  reviewNote?: string;
}
