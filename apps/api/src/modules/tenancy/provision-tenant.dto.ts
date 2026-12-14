import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsInt, IsMongoId, IsOptional, IsString, Length, Matches, Max, Min, ValidateNested } from 'class-validator';

export class ProvisionTenantBusinessDto {
  @ApiProperty() @IsMongoId() coreMemberId!: string;
  @ApiProperty() @IsString() @Length(2, 180) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(8, 24) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
}

export class ProvisionTenantDto {
  @ApiProperty() @IsMongoId() tenantId!: string;
  @ApiProperty() @IsMongoId() businessId!: string;
  @ApiProperty({ example: 'EAGL' }) @IsString() @Matches(/^[A-Z]{4}$/) businessCode!: string;
  @ApiProperty() @IsString() @Length(1, 80) clusterId!: string;
  @ApiProperty({ example: 'dehaat_eagl' }) @IsString() @Matches(/^dehaat_[a-z]{4}$/) databaseName!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) schemaVersion?: number;
  @ApiProperty({ type: ProvisionTenantBusinessDto }) @ValidateNested() @Type(() => ProvisionTenantBusinessDto) business!: ProvisionTenantBusinessDto;
}
