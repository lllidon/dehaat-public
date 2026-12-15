import { ArrayMaxSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class CustomerWeeklyBasketMutationDto {
  @IsMongoId()
  productId!: string;

  @IsIn(['add', 'set', 'remove'])
  operation!: 'add' | 'set' | 'remove';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9999)
  quantity?: number;
}

export class CustomerWeeklySubscriptionDto {
  @IsIn(['daily', 'weekly', 'twice_weekly'])
  frequency!: 'daily' | 'weekly' | 'twice_weekly';

  @IsArray()
  @ArrayMaxSize(2)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays!: number[];

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  deliveryTime!: string;

  @IsMongoId()
  addressId!: string;

  @IsIn(['economy', 'standard', 'express', 'urgent'])
  deliveryMethod!: 'economy' | 'standard' | 'express' | 'urgent';

  @IsIn(['morning', 'afternoon', 'evening'])
  deliverySlot!: 'morning' | 'afternoon' | 'evening';
}
