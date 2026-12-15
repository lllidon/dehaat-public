import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsMongoId, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class BusinessServiceLocationDto {
  @ApiProperty() @IsString() @Length(2, 160) label!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) provinceCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) cityCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude!: number;
}
export class CreateBusinessServiceRequestDto {
  @ApiProperty() @IsString() @Matches(/^[a-z][a-z0-9._-]{1,79}$/) serviceCode!: string;
  @ApiProperty() @IsString() @Length(2, 160) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiProperty() @IsString() @Length(12, 100) idempotencyKey!: string;
  @ApiProperty() @IsString() @Length(2, 120) sourceReference!: string;
  @ApiProperty({ type: BusinessServiceLocationDto }) @ValidateNested() @Type(() => BusinessServiceLocationDto) location!: BusinessServiceLocationDto;
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledTo?: string;
}

export class AcceptBusinessServiceQuoteDto {
  @ApiProperty({ description: 'Assignment ObjectId containing the selected provider quote.' }) @IsMongoId() assignmentId!: string;
}
