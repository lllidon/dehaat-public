import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsMongoId,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  OrderBuyerType,
  OrderChannel,
  OrderMetaScope,
  OrderPaymentMethod,
  OrderPaymentTerms,
  OrderFulfillmentMode,
  OrderShippingMethod,
  OrderSourceSystem,
} from '../../../domain/order.enums';

export class CreateOrderItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceItemId?: string;

  @ApiPropertyOptional({ description: 'Original product identifier in the source channel.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceProductId?: string;

  @ApiPropertyOptional({ description: 'Base catalog SKU without the selected quality suffix.' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  productSku?: string;

  @ApiPropertyOptional({ example: '1', description: 'New selections use fixed global quality codes 1-4; one-character legacy codes remain supported for existing stock/order snapshots.' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9]$/i)
  qualityCode?: string;

  @ApiPropertyOptional({ example: 'عالی' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  qualityLabel?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(240)
  productName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  brandId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  brandName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  categoryName?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  variantSnapshot?: Record<string, unknown>;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  productSnapshot?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  sellerTenantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  sellerOrganizationId?: string;

  @ApiProperty({ description: 'Quantity multiplied by 1000. Example: 1.250 units = 1250.' })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  quantityMilli!: number;

  @ApiProperty({ example: 'KG' })
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/)
  unitCode!: string;

  @ApiProperty({ example: 'کیلوگرم' })
  @IsString()
  @MaxLength(80)
  unitName!: string;

  @ApiProperty({ example: 'G' })
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/)
  baseUnitCode!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  unitConversionNumerator?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  unitConversionDenominator?: number;

  @ApiProperty({ description: 'Seller unit price in integer minor units.' })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  sellerUnitPriceMinor!: number;

  @ApiProperty({ description: 'Customer-facing unit price in integer minor units.' })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  customerUnitPriceMinor!: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  lineDiscountMinor?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  lineTaxMinor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  taxCode?: string;

  @ApiPropertyOptional({ description: 'Tax rate in basis points (100 = 1%).' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  taxRateBps?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  discountCode?: string;

  @ApiPropertyOptional({ description: 'Marketplace offer reference, if applicable.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  offerId?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  shippingAllocationMinor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class CreateOrderDto {
  @ApiProperty({ enum: OrderChannel })
  @IsEnum(OrderChannel)
  channel!: OrderChannel;

  @ApiProperty({ enum: OrderSourceSystem })
  @IsEnum(OrderSourceSystem)
  sourceSystem!: OrderSourceSystem;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceOrderId?: string;

  @ApiProperty({ example: 'dehaat-b2c:checkout:unique-request-id' })
  @IsString()
  @MaxLength(160)
  @Matches(/^[A-Za-z0-9:_-]{12,160}$/)
  idempotencyKey!: string;

  @ApiPropertyOptional({ description: 'Original order number in the Business tenant.' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  businessOrderCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  sellerTenantId?: string;

  @ApiPropertyOptional({ description: 'Groups seller-specific orders from one B2C checkout.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  checkoutGroupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  sellerOrganizationId?: string;

  @ApiProperty({ enum: OrderBuyerType })
  @IsEnum(OrderBuyerType)
  buyerType!: OrderBuyerType;

  @ApiPropertyOptional({ description: 'Core customer/organization ID when the buyer is registered in Core.' })
  @IsOptional()
  @IsMongoId()
  buyerId?: string;

  @ApiPropertyOptional({ description: 'Branch selected at checkout or assigned by the trusted order router.' })
  @IsOptional()
  @IsMongoId()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Buyer ID in the source system, e.g. a Business tenant customer ID.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceBuyerId?: string;

  @ApiProperty({ type: Object })
  @IsObject()
  buyerSnapshot!: Record<string, unknown>;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  sellerSnapshot?: Record<string, unknown>;

  @ApiPropertyOptional({ enum: OrderPaymentMethod })
  @IsOptional()
  @IsEnum(OrderPaymentMethod)
  paymentMethod?: OrderPaymentMethod;

  @ApiPropertyOptional({ enum: OrderPaymentTerms })
  @IsOptional()
  @IsEnum(OrderPaymentTerms)
  paymentTerms?: OrderPaymentTerms;

  @ApiPropertyOptional({ enum: OrderFulfillmentMode })
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;

  @ApiPropertyOptional({ enum: OrderShippingMethod })
  @IsOptional()
  @IsEnum(OrderShippingMethod)
  shippingMethod?: OrderShippingMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  requestedDeliveryAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  promisedDeliveryAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  buyerReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  couponCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  shippingQuoteId?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  deliverySnapshot?: Record<string, unknown>;

  @ApiProperty({ example: 'KARSA' })
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z0-9]{1,11}$/)
  currencyCode!: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  discountMinor?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  taxMinor?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  shippingMinor?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  platformFeeMinor?: number;

  @ApiProperty({ type: [CreateOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  placedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class AttachBusinessOrderReferenceDto {
  @ApiProperty()
  @IsMongoId()
  sellerTenantId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  sellerOrganizationId?: string;

  @ApiProperty({ example: 'BUS-1405-000012' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  businessOrderCode!: string;

  @ApiPropertyOptional({ description: 'Business database order ID.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  businessSourceOrderId?: string;

  @ApiPropertyOptional({ description: 'Customer ID in the Business tenant.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  businessSourceBuyerId?: string;

  @ApiProperty({ example: 'dehaat-business:attach:D0509000001:BUS-1405-000012' })
  @IsString()
  @MaxLength(160)
  @Matches(/^[A-Za-z0-9:_-]{12,160}$/)
  idempotencyKey!: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  correlationId?: string;
}

export class CreateOrderMetaEventDto {
  @ApiProperty({ enum: OrderMetaScope })
  @IsEnum(OrderMetaScope)
  scope!: OrderMetaScope;

  @ApiProperty({ example: 'status_changed' })
  @IsString()
  @MaxLength(100)
  eventType!: string;

  @ApiProperty({ example: 'paid' })
  @IsString()
  @MaxLength(80)
  toStatus!: string;

  @ApiProperty({ example: 'dehaat-business:order:D0509000001:payment:paid' })
  @IsString()
  @MaxLength(160)
  @Matches(/^[A-Za-z0-9:_-]{12,160}$/)
  idempotencyKey!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  correlationId?: string;

  @ApiPropertyOptional({ enum: OrderSourceSystem })
  @IsOptional()
  @IsEnum(OrderSourceSystem)
  sourceSystem?: OrderSourceSystem;
}


export class UpdateSellerOrderStatusDto {
  @ApiProperty({ enum: ['accepted', 'rejected', 'preparing', 'ready_for_dispatch'] })
  @IsIn(['accepted', 'rejected', 'preparing', 'ready_for_dispatch'])
  toStatus!: 'accepted' | 'rejected' | 'preparing' | 'ready_for_dispatch';

  @ApiProperty({ example: 'dehaat-service:order:D0509000001:accepted:7c8f' })
  @IsString()
  @MaxLength(120)
  @Matches(/^[A-Za-z0-9:_-]{12,120}$/)
  idempotencyKey!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class AssignOrderBranchDto {
  @ApiProperty({ description: 'Target branch identifier.' })
  @IsMongoId()
  branchId!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

 
export class CreateOrderPaymentTransactionDto {
  @ApiProperty({ enum: OrderPaymentMethod })
  @IsEnum(OrderPaymentMethod)
  paymentMethod!: OrderPaymentMethod;

  @ApiProperty({ description: 'Payment amount in the order currency minor unit.' })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountMinor!: number;

  @ApiProperty({ example: 'KARSA' })
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z0-9]{1,11}$/)
  currencyCode!: string;

  @ApiProperty({ example: 'BANK-REF-1405-000123' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  transactionReference!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  payerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  occurredAt?: string;

  @ApiPropertyOptional({ description: 'HTTPS/HTTP URL of the uploaded receipt, if available.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Matches(/^https?:\/\/.+/i)
  evidenceUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiProperty({ example: 'D0509000001:payment:unique-reference' })
  @IsString()
  @MaxLength(160)
  @Matches(/^[A-Za-z0-9:_-]{12,160}$/)
  idempotencyKey!: string;
}

export class ReviewOrderPaymentTransactionDto {
  @ApiProperty({ enum: ['approved', 'rejected'] })
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @ApiProperty({ description: 'Mandatory audit note explaining the review decision.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reviewNote!: string;
}


export class CompleteGatewayCheckoutDto {
  @ApiProperty({ example: '65a123456789012345678901', description: 'A gateway payment already verified and credited to the authenticated customer wallet.' })
  @IsMongoId()
  paymentId!: string;
}

export class CreateWalletCheckoutDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{12,120}$/)
  checkoutGroupId!: string;

  @ApiProperty({ type: [CreateOrderDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderDto)
  orders!: CreateOrderDto[];
}
