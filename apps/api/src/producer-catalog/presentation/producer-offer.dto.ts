import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsMongoId, IsNumber, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const idempotencyPattern = /^[A-Za-z0-9:_-]{12,160}$/;

export class ProducerOfferScopeDto {
  @ApiProperty({ description: 'Core organization ObjectId.', example: '665f1a2b3c4d5e6f708192a4' })
  @IsMongoId()
  organizationId!: string;
}

export class SaveProducerOfferDto extends ProducerOfferScopeDto {
  @ApiProperty({ description: 'Published Core product ObjectId from an approved producer category.', example: '665f1a2b3c4d5e6f708192a5' })
  @IsMongoId()
  coreProductId!: string;

  @ApiProperty({ description: 'Unit price in IRR.', minimum: 1, maximum: Number.MAX_SAFE_INTEGER, example: 1250000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  priceAmount!: number;

  @ApiProperty({ description: 'Initial physical stock quantity. Existing stock changes must use inventory movement endpoints.', minimum: 0, maximum: 1000000000000, example: 250 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(1000000000000)
  physicalQuantity!: number;

  @ApiProperty({ enum: ['1', '2', '3', '4'], description: 'Fixed Dehaat quality level: 1 excellent, 2 good, 3 medium, 4 juicing.' })
  @IsString()
  @IsIn(['1', '2', '3', '4'])
  qualityCode!: string;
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

  @ApiProperty({ enum: ['0', '1', '2', '3', '4'], description: 'Fixed Dehaat quality code. 0 is accepted only for legacy unclassified stock adjustments.' })
  @IsString()
  @IsIn(['0', '1', '2', '3', '4'])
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
  @ApiProperty({ minimum: 1, description: 'Amount in KARSA minor units.' })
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
