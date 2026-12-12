import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEmail, IsIn, IsMongoId, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateZoneDto {
  @ApiProperty({ example: '29' }) @IsString() @Matches(/^\\d{1,10}$/) provinceCode!: string;
  @ApiPropertyOptional({ example: 'MAZ' }) @IsOptional() @IsString() @Matches(/^[A-Za-z0-9_-]{2,24}$/) code?: string;
  @ApiPropertyOptional({ example: 'زون مازندران' }) @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
}
export class UpdateZoneDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CreateBranchDto {
  @ApiProperty({ example: 'SARI' }) @IsString() @Matches(/^[A-Za-z0-9_-]{2,24}$/) code!: string;
  @ApiProperty({ example: 'شعبه ساری' }) @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @ApiPropertyOptional({ example: '615' }) @IsOptional() @IsString() @Matches(/^\\d{1,10}$/) cityCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) cityName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\+?[1-9]\\d{7,14}$/) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
}
export class UpdateBranchDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\+?[1-9]\\d{7,14}$/) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export const STAFF_ROLE_CODES = ['zone_manager','branch_manager','sales','warehouse','finance','branch_staff'] as const;
export class CreateStaffDto {
  @ApiProperty({ example: 'manager@dehaat.ir' }) @IsEmail() email!: string;
  @ApiProperty({ example: 'sari.manager' }) @IsString() @Matches(/^[a-z][a-z0-9._-]{2,31}$/) username!: string;
  @ApiProperty({ minLength: 12, writeOnly: true }) @IsString() @MinLength(12) @MaxLength(128) password!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\+?[1-9]\\d{7,14}$/) phone?: string;
  @ApiProperty() @IsMongoId() zoneId!: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() branchId?: string;
  @ApiProperty({ enum: STAFF_ROLE_CODES }) @IsIn(STAFF_ROLE_CODES) roleCode!: typeof STAFF_ROLE_CODES[number];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
}
export class UpdateStaffDto {
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
