import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

export class RequestCustomerOtpDto {
  @ApiProperty({ example: '09123456789' })
  @IsString()
  @Matches(/^\+?[0-9۰-۹٠-٩\s().-]{8,20}$/)
  phone!: string;

  @ApiProperty({ enum: ['register', 'login'] })
  @IsIn(['register', 'login'])
  purpose!: 'register' | 'login';
}

export class RegisterCustomerAccountDto {
  @ApiProperty({ example: 'علی', minLength: 2, maxLength: 80 })
  @IsString() @MinLength(2) @MaxLength(80)
  firstName!: string;

  @ApiProperty({ example: 'محمدی', minLength: 2, maxLength: 80 })
  @IsString() @MinLength(2) @MaxLength(80)
  lastName!: string;

  @ApiProperty({ example: '09123456789' })
  @IsString() @Matches(/^\+?[0-9۰-۹٠-٩\s().-]{8,20}$/)
  phone!: string;

  @ApiPropertyOptional({ example: 'user@example.com' })
  @IsOptional() @IsEmail() @MaxLength(254)
  email?: string;

  @ApiProperty({ format: 'password', minLength: 12 })
  @IsString() @Length(12, 128)
  password!: string;

  @ApiProperty({ example: '123456' })
  @IsString() @Matches(/^\d{6}$/)
  code!: string;
}

export class CustomerPasswordLoginDto {
  @ApiProperty({ example: '09123456789' })
  @IsString() @Matches(/^\+?[0-9۰-۹٠-٩\s().-]{8,20}$/)
  phone!: string;

  @ApiProperty({ format: 'password' })
  @IsString() @Length(1, 128)
  password!: string;
}

export class CustomerOtpLoginDto {
  @ApiProperty({ example: '09123456789' })
  @IsString() @Matches(/^\+?[0-9۰-۹٠-٩\s().-]{8,20}$/)
  phone!: string;

  @ApiProperty({ example: '123456' })
  @IsString() @Matches(/^\d{6}$/)
  code!: string;
}
