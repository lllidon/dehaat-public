import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsMongoId, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CART_DELIVERY_METHODS, CART_PAYMENT_METHODS } from '../../../infrastructure/persistence/customer-cart.schema';

export class CustomerCartItemDto {
  @ApiProperty({ description: 'Core catalog product ObjectId.' })
  @IsMongoId()
  productId!: string;

  @ApiProperty({ example: 'kg' })
  @IsString()
  @Matches(/^[a-z0-9\u0600-\u06FF][a-z0-9\u0600-\u06FF-]{0,29}$/i)
  unitCode!: string;

  @ApiProperty({ minimum: 0.001, maximum: 9999, description: 'Supports up to three decimal places for safe unit conversions.' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(9999)
  quantity!: number;

  @ApiPropertyOptional({ example: '1', description: 'New selections use fixed global quality codes 1-4; one-character legacy codes remain readable for existing cart lines.' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9]$/i)
  qualityCode?: string;

  @ApiPropertyOptional({ enum: ['producer', 'business'] })
  @IsOptional()
  @IsIn(['producer', 'business'])
  sellerType?: 'producer' | 'business';

  @ApiPropertyOptional({ description: 'Seller organization ObjectId.' })
  @IsOptional()
  @IsMongoId()
  sellerId?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  offerId?: string;

  @ApiPropertyOptional({ maxLength: 180, description: 'Display snapshot only; not an authorization source.' })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  sellerName?: string;

  @ApiPropertyOptional({ maxLength: 40, description: 'Display snapshot only; not an authorization source.' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sellerCode?: string;
}

export class CustomerCartDto {
  @ApiProperty({ type: [CustomerCartItemDto], maxItems: 100 })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CustomerCartItemDto)
  items!: CustomerCartItemDto[];

  @ApiPropertyOptional({ enum: [...CART_DELIVERY_METHODS] })
  @IsOptional()
  @IsIn([...CART_DELIVERY_METHODS])
  deliveryMethod?: typeof CART_DELIVERY_METHODS[number];

  @ApiPropertyOptional({ enum: [...CART_PAYMENT_METHODS] })
  @IsOptional()
  @IsIn([...CART_PAYMENT_METHODS])
  paymentMethod?: typeof CART_PAYMENT_METHODS[number];

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class MergeCustomerCartDto extends CustomerCartDto {
  @ApiProperty({ description: 'Stable guest-cart identifier. Makes a merge request idempotent.' })
  @IsString()
  @Matches(/^[a-zA-Z0-9._:-]{16,100}$/)
  mergeId!: string;
}
