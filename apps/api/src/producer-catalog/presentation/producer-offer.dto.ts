import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsMongoId, IsNumber, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const idempotencyPattern = /^[A-Za-z0-9:_-]{12,160}$/;

export class ProducerOfferScopeDto {
  @ApiProperty({ description: 'Core organization ObjectId.', example: '665f1a2b3c4d5e6f708192a4' })
  @IsMongoId()
  organizationId!: string;
}

export class ProducerQualityOfferDto {
  @ApiProperty({ enum: ['1', '2', '3', '4'], description: 'Fixed Dehaat quality level.' })
  @IsString()
  @IsIn(['1', '2', '3', '4'])
  qualityCode!: string;

  @ApiProperty({ description: 'Price for this quality and base unit in IRR.', minimum: 1, maximum: Number.MAX_SAFE_INTEGER })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  priceAmount!: number;

  @ApiPropertyOptional({ description: 'Discount percentage for orders from the first wholesale threshold (default 10%).', minimum: 0, maximum: 80 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(80)
  bulkDiscount100Percent?: number;

  @ApiPropertyOptional({ description: 'Discount percentage for orders from the second wholesale threshold (default 20%).', minimum: 0, maximum: 80 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(80)
  bulkDiscount1000Percent?: number;

  @ApiPropertyOptional({ description: 'Opening physical stock for a quality bucket that has not been created before.', minimum: 0, maximum: 1000000000000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(1000000000000)
  physicalQuantity?: number;
}

export class SaveProducerOfferDto extends ProducerOfferScopeDto {
  @ApiProperty({ description: 'Published Core product ObjectId from an approved producer category.', example: '665f1a2b3c4d5e6f708192a5' })
  @IsMongoId()
  coreProductId!: string;

  @ApiPropertyOptional({ maxLength: 40, description: 'Producer-defined secondary selling unit name. The canonical base unit remains controlled by Core.' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  secondaryUnitCode?: string;

  @ApiPropertyOptional({ description: 'Number of canonical base units contained in one secondary selling unit.', minimum: 0.000001, maximum: 1000000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0.000001)
  @Max(1000000)
  secondaryToBaseRatio?: number;

  @ApiPropertyOptional({ description: 'Explicitly remove the optional secondary selling unit.' })
  @IsOptional()
  @IsBoolean()
  clearSecondaryUnit?: boolean;

  @ApiPropertyOptional({ type: [ProducerQualityOfferDto], description: 'Independent price and optional opening stock for each fixed quality level.' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => ProducerQualityOfferDto)
  qualityOffers?: ProducerQualityOfferDto[];

  // Backward-compatible single-quality payload for older deployed panels.
  @ApiPropertyOptional({ description: 'Legacy single-quality unit price in IRR.', minimum: 1, maximum: Number.MAX_SAFE_INTEGER })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  priceAmount?: number;

  @ApiPropertyOptional({ description: 'Legacy opening physical stock quantity.', minimum: 0, maximum: 1000000000000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(1000000000000)
  physicalQuantity?: number;

  @ApiPropertyOptional({ example: '1', description: 'Legacy quality code; new payloads must use qualityOffers with one of the four fixed levels.' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9]$/i)
  qualityCode?: string;
}

export class ApplyProducerPriceMultiplierDto extends ProducerOfferScopeDto {
  @ApiProperty({ description: 'Multiplier in basis points. 10500 means 1.05x; prices are rounded up to the next integer rial.', minimum: 1000, maximum: 50000, example: 10500 })
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(50000)
  factorBps!: number;

  @ApiProperty({ example: 'producer:prices:organization:batch:20261215-01' })
  @IsString()
  @Matches(idempotencyPattern)
  idempotencyKey!: string;
}

export class CreateProducerStockMovementDto extends ProducerOfferScopeDto {
  @ApiProperty()
  @IsMongoId()
  coreProductId!: string;

  @ApiProperty({ enum: ['receipt', 'adjustment_in', 'adjustment_out', 'damage', 'return_in'] })
  @IsIn(['receipt', 'adjustment_in', 'adjustment_out', 'damage', 'return_in'])
  movementType!: 'receipt' | 'adjustment_in' | 'adjustment_out' | 'damage' | 'return_in';

  @ApiProperty({ minimum: 0.000001, maximum: 1000000000000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0.000001)
  @Max(1000000000000)
  quantity!: number;

  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @MaxLength(1000)
  reason!: string;

  @ApiProperty({ example: '1', description: 'One of the four fixed quality codes for new stock; legacy codes are accepted only to adjust existing stock out.' })
  @IsString()
  @Matches(/^[A-Z0-9]$/i)
  qualityCode!: string;

  @ApiProperty({ example: 'producer:stock:receipt:20261215-001' })
  @IsString()
  @Matches(idempotencyPattern)
  idempotencyKey!: string;
}

export class ProducerInventoryHistoryQueryDto extends ProducerOfferScopeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  coreProductId?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9]$/i)
  qualityCode?: string;

  @ApiPropertyOptional({ default: 100, minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class ProducerOrderScopeDto extends ProducerOfferScopeDto {}

export class ProducerShipmentHandoverDto {
  @ApiProperty({ description: 'Core organization ObjectId.', example: '665f1a2b3c4d5e6f708192a4' })
  @IsMongoId()
  organizationId!: string;
}

export class UpdateProducerOrderStatusDto extends ProducerOfferScopeDto {
  @ApiProperty({ enum: ['accepted', 'rejected', 'preparing', 'ready_for_dispatch'] })
  @IsIn(['accepted', 'rejected', 'preparing', 'ready_for_dispatch'])
  toStatus!: 'accepted' | 'rejected' | 'preparing' | 'ready_for_dispatch';

  @ApiProperty({ example: 'dehaat-service:order:D0509000001:accepted:7c8f' })
  @IsString()
  @Matches(idempotencyPattern)
  idempotencyKey!: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class ProducerWalletWithdrawalDto extends ProducerOfferScopeDto {
  @ApiProperty({ example: 'IRR', description: 'Explicit rial denomination; legacy KARSA wallets are preserved.' })
  @IsIn(['IRR'])
  currencyCode!: 'IRR';

  @ApiProperty({ minimum: 1, description: 'Amount in IRR minor units.' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountMinor!: number;

  @ApiProperty({ example: 'producer:withdrawal:20261215:01' })
  @IsString()
  @Matches(idempotencyPattern)
  idempotencyKey!: string;

  @ApiPropertyOptional({ description: 'Masked or tokenized settlement destination. Never submit full card credentials.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  destination?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  customerNote?: string;
}
