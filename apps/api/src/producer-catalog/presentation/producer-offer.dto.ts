import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsMongoId, IsNumber, IsInt, Max, Min } from 'class-validator';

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

  @ApiProperty({ description: 'Physical stock quantity in the product base unit.', minimum: 0, maximum: 1000000000000, example: 250 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(1000000000000)
  physicalQuantity!: number;
}
