import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsMongoId, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class ServiceRequestLocationDto {
  @ApiProperty() @IsString() @Length(2, 160) label!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) cityCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude!: number;
}
export class CreateServiceRequestIntegrationDto {
  @ApiProperty() @IsString() @Matches(/^[a-z][a-z0-9._-]{1,79}$/) serviceCode!: string;
  @ApiProperty() @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiProperty() @IsString() @IsMongoId() requesterOrganizationId!: string;
  @ApiProperty() @IsString() @Length(2, 40) sourceSystem!: string;
  @ApiProperty() @IsString() @Length(2, 120) sourceReference!: string;
  @ApiProperty() @IsString() @Length(12, 120) idempotencyKey!: string;
  @ApiProperty({ type: ServiceRequestLocationDto }) @ValidateNested() @Type(() => ServiceRequestLocationDto) location!: ServiceRequestLocationDto;
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledTo?: string;
}
export class ServiceProofDto {
  @ApiProperty() @IsString() @Length(10, 300) storageKey!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class UpdateServiceJobDto {
  @ApiProperty({ enum: ['in_progress', 'completed'] }) @IsIn(['in_progress', 'completed']) status!: string;
  @ApiPropertyOptional({ type: [ServiceProofDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ServiceProofDto) proofs?: ServiceProofDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) providerNote?: string;
}
