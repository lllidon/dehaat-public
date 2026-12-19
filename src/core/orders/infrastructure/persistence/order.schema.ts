import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import {
  OrderBuyerType,
  OrderChannel,
  OrderCreationStatus,
  OrderCreationJobStatus,
  OrderFulfillmentStatus,
  OrderFulfillmentMode,
  OrderItemStatus,
  OrderPaymentMethod,
  OrderPaymentTerms,
  OrderShippingMethod,
  OrderMetaProcessingStatus,
  OrderMetaRecordType,
  OrderMetaScope,
  OrderPaymentStatus,
  OrderRefundStatus,
  OrderShipmentStatus,
  OrderSourceSystem,
  OrderStatus,
} from '../../domain/order.enums';

@Schema({ _id: false, strict: 'throw' })
export class OrderQuantityTotal {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 30 })
  unitCode!: string;

  @Prop({ required: true, min: 1, max: Number.MAX_SAFE_INTEGER })
  quantityMilli!: number;
}
const orderQuantityTotalSchema = SchemaFactory.createForClass(OrderQuantityTotal);

@Schema({
  collection: 'orders',
  timestamps: true,
  versionKey: 'revision',
  optimisticConcurrency: true,
  strict: 'throw',
})
export class OrderRecord {
  @Prop({ type: Date, default: null, select: false })
  notificationProjectedAt?: Date | null;
  _id: Types.ObjectId;
  @Prop({ required: true, trim: true, immutable: true, match: /^D\d{10}$/ })
  orderCode!: string;

  @Prop({ required: true, trim: true, immutable: true, maxlength: 160 })
  idempotencyKey!: string;

  @Prop({ required: true, trim: true, immutable: true, match: /^[a-f0-9]{64}$/ })
  requestFingerprint!: string;

  @Prop({ required: true, enum: Object.values(OrderChannel) })
  channel!: OrderChannel;

  @Prop({ required: true, enum: Object.values(OrderSourceSystem) })
  sourceSystem!: OrderSourceSystem;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  sourceOrderId?: string;

  @Prop({ trim: true, maxlength: 80 })
  businessOrderCode?: string;

  @Prop({ trim: true, maxlength: 120 })
  businessSourceOrderId?: string;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  checkoutGroupId?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  sellerTenantId?: Types.ObjectId | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  sellerOrganizationId?: Types.ObjectId | null;

  @Prop({ required: true, enum: Object.values(OrderBuyerType), immutable: true })
  buyerType!: OrderBuyerType;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, immutable: true })
  buyerId?: Types.ObjectId | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true })
  zoneId?: Types.ObjectId | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true })
  branchId?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  branchAssignedAt?: Date | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  branchAssignedBy?: Types.ObjectId | null;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  sourceBuyerId?: string;

  @Prop({ trim: true, maxlength: 120 })
  businessSourceBuyerId?: string;

  @Prop({ type: MongoSchema.Types.Mixed, required: true, immutable: true })
  buyerSnapshot!: Record<string, unknown>;

  @Prop({ type: MongoSchema.Types.Mixed, default: null, immutable: true })
  sellerSnapshot?: Record<string, unknown> | null;

  @Prop({ type: MongoSchema.Types.Mixed, default: null, immutable: true })
  deliverySnapshot?: Record<string, unknown> | null;

  @Prop({ type: String, enum: Object.values(OrderPaymentMethod), default: null, immutable: true })
  paymentMethod?: OrderPaymentMethod | null;

  @Prop({ type: String, enum: Object.values(OrderPaymentTerms), default: null, immutable: true })
  paymentTerms?: OrderPaymentTerms | null;

  @Prop({ type: String, enum: Object.values(OrderFulfillmentMode), default: null, immutable: true })
  fulfillmentMode?: OrderFulfillmentMode | null;

  @Prop({ type: String, enum: Object.values(OrderShippingMethod), default: null, immutable: true })
  shippingMethod?: OrderShippingMethod | null;

  @Prop({ type: Date, default: null, immutable: true })
  requestedDeliveryAt?: Date | null;

  @Prop({ type: Date, default: null, immutable: true })
  promisedDeliveryAt?: Date | null;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  buyerReference?: string;

  @Prop({ trim: true, maxlength: 80, immutable: true })
  couponCode?: string;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  shippingQuoteId?: string;

  @Prop({ required: true, uppercase: true, trim: true, match: /^[A-Z][A-Z0-9]{1,11}$/ })
  currencyCode!: string;

  @Prop({ required: true, min: 1, max: 500 })
  itemsCount!: number;

  @Prop({ type: [orderQuantityTotalSchema], default: [] })
  quantityTotals!: OrderQuantityTotal[];

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER })
  sellerSubtotalMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER })
  customerSubtotalMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  discountMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  taxMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  shippingMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  platformFeeMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER })
  grandTotalMinor!: number;

  @Prop({ required: true, enum: Object.values(OrderCreationStatus), default: OrderCreationStatus.CREATING })
  creationStatus!: OrderCreationStatus;

  @Prop({ type: Date, required: true, immutable: true })
  placedAt!: Date;

  @Prop({ type: Date, default: null })
  readyAt?: Date | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  createdBy?: Types.ObjectId | null;

  @Prop({ required: true, enum: ['user', 'service', 'system'], default: 'service' })
  actorType!: 'user' | 'service' | 'system';

  @Prop({ trim: true, maxlength: 1000 })
  note?: string;

  createdAt: Date;
  updatedAt: Date;
  revision?: number;
}
export const OrderSchema = SchemaFactory.createForClass(OrderRecord);
OrderSchema.index({ notificationProjectedAt: 1, readyAt: 1 });
OrderSchema.index({ orderCode: 1 }, { unique: true, name: 'uniq_dehaat_order_code' });
OrderSchema.index({ sourceSystem: 1, idempotencyKey: 1 }, { unique: true, name: 'uniq_order_idempotency_per_source' });
OrderSchema.index(
  { sellerTenantId: 1, businessOrderCode: 1 },
  {
    unique: true,
    name: 'uniq_business_order_code_per_tenant',
    partialFilterExpression: { businessOrderCode: { $type: 'string' } },
  },
);
OrderSchema.index(
  { sourceSystem: 1, sellerTenantId: 1, sourceOrderId: 1 },
  {
    unique: true,
    name: 'uniq_source_order_per_system',
    partialFilterExpression: { sourceOrderId: { $type: 'string' } },
  },
);
OrderSchema.index({ channel: 1, creationStatus: 1, placedAt: -1 });
OrderSchema.index({ sellerTenantId: 1, placedAt: -1 });
OrderSchema.index({ checkoutGroupId: 1, placedAt: -1 });
OrderSchema.index(
  { sellerTenantId: 1, businessSourceOrderId: 1 },
  { unique: true, name: 'uniq_business_source_order_per_tenant', partialFilterExpression: { businessSourceOrderId: { $type: 'string' } } },
);
OrderSchema.index({ buyerId: 1, placedAt: -1 });
OrderSchema.index({ zoneId: 1, placedAt: -1 }, { name: 'order_zone_placed' });
OrderSchema.index({ branchId: 1, placedAt: -1 }, { name: 'order_branch_placed' });
OrderSchema.index({ branchId: 1, buyerId: 1 }, { name: 'order_branch_buyer' });

@Schema({
  collection: 'order_items',
  timestamps: true,
  versionKey: false,
  strict: 'throw',
})
export class OrderItemRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true })
  orderId!: Types.ObjectId;

  @Prop({ required: true, trim: true, immutable: true, match: /^D\d{10}$/ })
  orderCode!: string;

  @Prop({ required: true, min: 1, max: 500 })
  lineNo!: number;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  sourceItemId?: string;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  sourceProductId?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, immutable: true })
  productId?: Types.ObjectId | null;

  @Prop({ trim: true, maxlength: 80, immutable: true })
  productSku?: string;

  @Prop({ trim: true, maxlength: 80, immutable: true })
  lineSku?: string;

  @Prop({ type: String, trim: true, uppercase: true, maxlength: 1, match: /^[A-Z0-9]$/, default: '0', immutable: true })
  qualityCode!: string;

  @Prop({ trim: true, maxlength: 40, default: 'طبقه‌بندی‌نشده', immutable: true })
  qualityLabel!: string;

  @Prop({ required: true, trim: true, maxlength: 240, immutable: true })
  productName!: string;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, immutable: true })
  brandId?: Types.ObjectId | null;

  @Prop({ trim: true, maxlength: 160, immutable: true })
  brandName?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, immutable: true })
  categoryId?: Types.ObjectId | null;

  @Prop({ trim: true, maxlength: 160, immutable: true })
  categoryName?: string;

  @Prop({ type: MongoSchema.Types.Mixed, default: null, immutable: true })
  variantSnapshot?: Record<string, unknown> | null;

  @Prop({ type: MongoSchema.Types.Mixed, default: null, immutable: true })
  productSnapshot?: Record<string, unknown> | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, immutable: true })
  sellerTenantId?: Types.ObjectId | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null, immutable: true })
  sellerOrganizationId?: Types.ObjectId | null;

  @Prop({ required: true, min: 1, max: Number.MAX_SAFE_INTEGER, immutable: true })
  quantityMilli!: number;

  @Prop({ required: true, enum: Object.values(OrderItemStatus), default: OrderItemStatus.PENDING })
  lineStatus!: OrderItemStatus;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  acceptedQuantityMilli!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  preparedQuantityMilli!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  shippedQuantityMilli!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  deliveredQuantityMilli!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  cancelledQuantityMilli!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0 })
  returnedQuantityMilli!: number;

  @Prop({ trim: true, maxlength: 60, immutable: true })
  taxCode?: string;

  @Prop({ min: 0, max: 10000, immutable: true })
  taxRateBps?: number;

  @Prop({ trim: true, maxlength: 80, immutable: true })
  discountCode?: string;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0, immutable: true })
  shippingAllocationMinor!: number;

  @Prop({ trim: true, maxlength: 120, immutable: true })
  offerId?: string;

  @Prop({ required: true, trim: true, uppercase: true, maxlength: 30, immutable: true })
  unitCode!: string;

  @Prop({ required: true, trim: true, maxlength: 80, immutable: true })
  unitName!: string;

  @Prop({ required: true, trim: true, uppercase: true, maxlength: 30, immutable: true })
  baseUnitCode!: string;

  @Prop({ required: true, min: 1, max: Number.MAX_SAFE_INTEGER, default: 1, immutable: true })
  unitConversionNumerator!: number;

  @Prop({ required: true, min: 1, max: Number.MAX_SAFE_INTEGER, default: 1, immutable: true })
  unitConversionDenominator!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, immutable: true })
  sellerUnitPriceMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, immutable: true })
  customerUnitPriceMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, immutable: true })
  lineSellerSubtotalMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, immutable: true })
  lineCustomerSubtotalMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0, immutable: true })
  lineDiscountMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, default: 0, immutable: true })
  lineTaxMinor!: number;

  @Prop({ required: true, min: 0, max: Number.MAX_SAFE_INTEGER, immutable: true })
  lineTotalMinor!: number;

  @Prop({ trim: true, maxlength: 600, immutable: true })
  imageUrl?: string;

  @Prop({ trim: true, maxlength: 1000 })
  note?: string;

  createdAt: Date;
  updatedAt: Date;
}
export const OrderItemSchema = SchemaFactory.createForClass(OrderItemRecord);
OrderItemSchema.index({ orderCode: 1, lineNo: 1 }, { unique: true, name: 'uniq_order_line_number' });
OrderItemSchema.index({ orderId: 1, lineNo: 1 });
OrderItemSchema.index({ productId: 1, createdAt: -1 });
OrderItemSchema.index({ sellerTenantId: 1, createdAt: -1 });
OrderItemSchema.index({ sellerOrganizationId: 1, createdAt: -1 }, { name: 'order_item_seller_org_created' });

@Schema({ collection: 'order_counters', timestamps: false, versionKey: false, strict: 'throw' })
export class OrderCounterRecord {
  @Prop({ required: true, trim: true })
  key!: string;

  @Prop({ required: true, min: 0, max: 999999 })
  value!: number;

  @Prop({ required: true, min: 1300, max: 1599 })
  jalaliYear!: number;

  @Prop({ required: true, min: 1, max: 12 })
  jalaliMonth!: number;

  @Prop({ required: true, trim: true, uppercase: true, match: /^[A-Z]$/ })
  prefix!: string;
}
export const OrderCounterSchema = SchemaFactory.createForClass(OrderCounterRecord);
OrderCounterSchema.index({ key: 1 }, { unique: true, name: 'uniq_order_counter_period' });

@Schema({
  collection: 'order_creation_jobs',
  timestamps: true,
  versionKey: false,
  strict: 'throw',
})
export class OrderCreationJobRecord {
  @Prop({ required: true, enum: Object.values(OrderSourceSystem), immutable: true })
  sourceSystem!: OrderSourceSystem;

  @Prop({ required: true, trim: true, maxlength: 160 })
  idempotencyKey!: string;

  @Prop({ required: true, trim: true, immutable: true, match: /^D\d{10}$/ })
  orderCode!: string;

  @Prop({ required: true, trim: true, immutable: true, match: /^[a-f0-9]{64}$/ })
  requestFingerprint!: string;

  @Prop({ type: MongoSchema.Types.Mixed, default: null })
  payload?: Record<string, unknown> | null;

  @Prop({ required: true, enum: Object.values(OrderCreationJobStatus), default: OrderCreationJobStatus.PENDING })
  status!: OrderCreationJobStatus;

  @Prop({ required: true, min: 0, default: 0 })
  attempts!: number;

  @Prop({ trim: true, maxlength: 1000 })
  lastError?: string;

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;
}
export const OrderCreationJobSchema = SchemaFactory.createForClass(OrderCreationJobRecord);
OrderCreationJobSchema.index({ sourceSystem: 1, idempotencyKey: 1 }, { unique: true, name: 'uniq_order_creation_job_idempotency_per_source' });
OrderCreationJobSchema.index({ orderCode: 1 }, { unique: true, name: 'uniq_order_creation_job_code' });
OrderCreationJobSchema.index({ status: 1, createdAt: 1 });

@Schema({
  collection: 'orderMeta',
  timestamps: true,
  versionKey: false,
  strict: 'throw',
})
export class OrderMetaRecord {
  @Prop({ type: Date, default: null, select: false })
  notificationProjectedAt?: Date | null;
  @Prop({ required: true, enum: Object.values(OrderMetaRecordType) })
  recordType!: OrderMetaRecordType;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true })
  orderId!: Types.ObjectId;

  @Prop({ required: true, trim: true, immutable: true, match: /^D\d{10}$/ })
  orderCode!: string;

  // State snapshot fields; populated only on recordType=state.
  @Prop({ type: String, enum: Object.values(OrderStatus) })
  orderStatus?: OrderStatus;

  @Prop({ type: String, enum: Object.values(OrderPaymentStatus) })
  paymentStatus?: OrderPaymentStatus;

  // Durable producer settlement marker, independent of physical delivery.
  @Prop({ type: String, enum: ['pending', 'posted', 'not_applicable'], default: null })
  producerSettlementStatus?: 'pending' | 'posted' | 'not_applicable' | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  producerSettlementLockId?: Types.ObjectId | null;
  @Prop({ type: Date, default: null })
  producerSettlementLockAt?: Date | null;
  @Prop({ type: Date, default: null })
  producerSettlementAttemptAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  producerSettlementDocumentId?: Types.ObjectId | null;
  @Prop({ type: String, maxlength: 500, default: null })
  producerSettlementError?: string | null;

  // Short-lived lock serializes payment reviews for one order without requiring MongoDB transactions.
  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  paymentReviewLockId?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  paymentReviewLockAt?: Date | null;

  @Prop({ type: String, default: null, maxlength: 180 })
  walletPaymentAttemptKey?: string | null;

  @Prop({ type: String, default: null, maxlength: 180 })
  walletPaymentCaptureKey?: string | null;

  @Prop({ type: String, enum: Object.values(OrderFulfillmentStatus) })
  fulfillmentStatus?: OrderFulfillmentStatus;

  @Prop({ type: String, enum: Object.values(OrderShipmentStatus) })
  shipmentStatus?: OrderShipmentStatus;

  @Prop({ type: String, enum: Object.values(OrderRefundStatus) })
  refundStatus?: OrderRefundStatus;

  @Prop({ type: String, enum: Object.values(OrderMetaScope) })
  scope?: OrderMetaScope;

  @Prop({ trim: true, maxlength: 100 })
  eventType?: string;

  @Prop({ trim: true, maxlength: 80 })
  fromStatus?: string;

  @Prop({ trim: true, maxlength: 80 })
  toStatus?: string;

  @Prop({ trim: true, maxlength: 160 })
  idempotencyKey?: string;

  @Prop({ trim: true, maxlength: 64 })
  eventFingerprint?: string;

  @Prop({ type: String, enum: Object.values(OrderMetaProcessingStatus) })
  processingStatus?: OrderMetaProcessingStatus;

  @Prop({ required: true, enum: ['user', 'service', 'system'], default: 'service' })
  actorType!: 'user' | 'service' | 'system';

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  actorId?: Types.ObjectId | null;

  @Prop({ type: String, enum: Object.values(OrderSourceSystem), default: OrderSourceSystem.CORE_PANEL })
  sourceSystem!: OrderSourceSystem;

  @Prop({ trim: true, maxlength: 1000 })
  reason?: string;

  @Prop({ type: MongoSchema.Types.Mixed, default: null })
  metadata?: Record<string, unknown> | null;

  @Prop({ trim: true, maxlength: 120 })
  correlationId?: string;

  @Prop({ type: Date, required: true })
  occurredAt!: Date;

  @Prop({ type: Date, default: null })
  appliedAt?: Date | null;

  @Prop({ trim: true, maxlength: 500 })
  rejectionReason?: string;
}
export const OrderMetaSchema = SchemaFactory.createForClass(OrderMetaRecord);
OrderMetaSchema.index({ notificationProjectedAt: 1, appliedAt: 1 });
OrderMetaSchema.index({ recordType: 1, producerSettlementStatus: 1, producerSettlementAttemptAt: 1 });
OrderMetaSchema.index(
  { orderCode: 1 },
  {
    unique: true,
    name: 'uniq_order_meta_state',
    partialFilterExpression: { recordType: OrderMetaRecordType.STATE },
  },
);
OrderMetaSchema.index(
  { sourceSystem: 1, idempotencyKey: 1 },
  {
    unique: true,
    name: 'uniq_order_meta_event_idempotency_per_source',
    partialFilterExpression: { recordType: OrderMetaRecordType.EVENT },
  },
);
OrderMetaSchema.index({ orderCode: 1, recordType: 1, occurredAt: -1 });
OrderMetaSchema.index({ scope: 1, toStatus: 1, occurredAt: -1 });



@Schema({ collection: 'order_payment_transactions', timestamps: true, versionKey: false, strict: 'throw' })
export class OrderPaymentTransactionRecord {
  @Prop({ type: Date, default: null, select: false })
  notificationProjectedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true })
  orderId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 20, index: true })
  orderCode!: string;

  @Prop({ required: true, enum: Object.values(OrderPaymentMethod) })
  paymentMethod!: OrderPaymentMethod;

  @Prop({ required: true, min: 1, max: Number.MAX_SAFE_INTEGER })
  amountMinor!: number;

  @Prop({ required: true, uppercase: true, trim: true, match: /^[A-Z][A-Z0-9]{1,11}$/ })
  currencyCode!: string;

  @Prop({ required: true, trim: true, maxlength: 160 })
  transactionReference!: string;

  @Prop({ trim: true, maxlength: 120 })
  bankName?: string;

  @Prop({ trim: true, maxlength: 160 })
  payerName?: string;

  @Prop({ type: Date, default: Date.now })
  occurredAt!: Date;

  @Prop({ trim: true, maxlength: 1000 })
  evidenceUrl?: string;

  @Prop({ trim: true, maxlength: 1000 })
  note?: string;

  @Prop({ required: true, trim: true, unique: true, maxlength: 160 })
  idempotencyKey!: string;

  @Prop({ required: true, trim: true, match: /^[a-f0-9]{64}$/ })
  requestFingerprint!: string;

  @Prop({ required: true, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true })
  status!: 'pending' | 'approved' | 'rejected';

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  submittedBy?: Types.ObjectId | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  reviewedBy?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reviewedAt?: Date | null;

  @Prop({ trim: true, maxlength: 1000 })
  reviewNote?: string;
}
export const OrderPaymentTransactionSchema = SchemaFactory.createForClass(OrderPaymentTransactionRecord);
OrderPaymentTransactionSchema.index({ notificationProjectedAt: 1, createdAt: 1 });
OrderPaymentTransactionSchema.index({ orderCode: 1, createdAt: -1 }, { name: 'order_payment_transactions_timeline' });
OrderPaymentTransactionSchema.index({ paymentMethod: 1, bankName: 1, transactionReference: 1 }, { unique: true, name: 'uniq_payment_method_bank_reference' });

@Schema({ collection: 'order_branch_assignments', timestamps: true, versionKey: false, strict: 'throw' })
export class OrderBranchAssignmentRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true })
  orderId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 20, index: true })
  orderCode!: string;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true })
  zoneId!: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  previousBranchId?: Types.ObjectId | null;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  branchId!: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  assignedBy!: Types.ObjectId;

  @Prop({ trim: true, maxlength: 500 })
  note?: string;
}
export const OrderBranchAssignmentSchema = SchemaFactory.createForClass(OrderBranchAssignmentRecord);
OrderBranchAssignmentSchema.index({ orderCode: 1, createdAt: -1 }, { name: 'order_branch_assignment_history' });
