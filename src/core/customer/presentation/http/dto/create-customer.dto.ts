import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsLatitude,
  IsOptional,
  IsNumber,
  Min,
  Max,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCustomerDto {
  @ApiProperty({ example: 'Sara', minLength: 2, maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  firstName: string;

  @ApiProperty({ example: 'Ahmadi', minLength: 2, maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  lastName: string;

  @ApiProperty({ example: '+989121234567' })
  @IsString()
  @Matches(/^\+?[0-9۰-۹٠-٩\s().-]{8,20}$/)
  mobile: string;

  @ApiPropertyOptional({ example: '1234567890', description: 'Iranian national ID (10 digits)' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9۰-۹٠-٩]{10}$/)
  nationalId?: string;

  @ApiPropertyOptional({ example: 'sara@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional() @IsString() @MaxLength(160)
  organization?: string;

  @ApiPropertyOptional({ example: '20' })
  @IsOptional() @IsString() @Matches(/^\d{1,10}$/)
  provinceCode?: string;

  @ApiPropertyOptional({ example: '615' })
  @IsOptional() @IsString() @Matches(/^\d{1,10}$/)
  cityCode?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional() @IsString() @MaxLength(100)
  province?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional() @IsString() @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional() @IsString() @MaxLength(500)
  address?: string;

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional() @IsString() @MaxLength(20)
  postalCode?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional({ minimum: -90, maximum: 90 })
  @IsOptional() @IsNumber() @Min(-90) @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180 })
  @IsOptional() @IsNumber() @Min(-180) @Max(180)
  longitude?: number;
}
