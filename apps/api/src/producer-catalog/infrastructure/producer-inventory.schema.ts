import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema } from 'mongoose';

export type ProducerStockMovementType =
  | 'opening'
  | 'receipt'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'damage'
  | 'return_in'
  | 'order_reservation'
  | 'reservation_release'
  | 'order_dispatch';

@Schema({ collection: 'producer_stock_movements', timestamps: true, versionKey: false, strict: 'throw' })
export class ProducerStockMovementRecord {
  @Prop({ required: true, trim: true, index: true }) subjectId!: string;
  @Prop({ required: true, trim: true, index: true }) organizationId!: string;
  @Prop({ required: true, trim: true, index: true }) offerId!: string;
  @Prop({ required: true, trim: true, index: true }) coreProductId!: string;
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 1, match: /^[A-Z0-9]$/, default: '0' }) qualityCode!: string;
  @Prop({ required: true, trim: true, maxlength: 40, default: 'طبقه‌بندی‌نشده' }) qualityLabel!: string;
  @Prop({ required: true, min: 0, default: 0 }) qualityPhysicalBefore!: number;
  @Prop({ required: true, min: 0, default: 0 }) qualityPhysicalAfter!: number;
  @Prop({ required: true, min: 0, default: 0 }) qualityReservedBefore!: number;
  @Prop({ required: true, min: 0, default: 0 }) qualityReservedAfter!: number;
  @Prop({ required: true, trim: true, maxlength: 180 }) productName!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30 }) unitCode!: string;
  @Prop({ required: true, enum: ['opening', 'receipt', 'adjustment_in', 'adjustment_out', 'damage', 'return_in', 'order_reservation', 'reservation_release', 'order_dispatch'] }) movementType!: ProducerStockMovementType;
  @Prop({ required: true, min: 0 }) quantity!: number;
  @Prop({ required: true, min: 0, default: 0 }) physicalBefore!: number;
  @Prop({ required: true, min: 0, default: 0 }) physicalAfter!: number;
  @Prop({ required: true, min: 0, default: 0 }) reservedBefore!: number;
  @Prop({ required: true, min: 0, default: 0 }) reservedAfter!: number;
  @Prop({ required: true, enum: ['pending', 'completed', 'failed'], default: 'pending', index: true }) status!: 'pending' | 'completed' | 'failed';
  @Prop({ required: true, trim: true, unique: true, maxlength: 160 }) idempotencyKey!: string;
  @Prop({ required: true, trim: true, maxlength: 64 }) requestFingerprint!: string;
  @Prop({ trim: true, maxlength: 1000 }) reason?: string;
  @Prop({ trim: true, maxlength: 20 }) orderCode?: string;
  @Prop({ min: 1, max: 500 }) lineNo?: number;
  @Prop({ trim: true, maxlength: 1000 }) errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}
export const ProducerStockMovementSchema = SchemaFactory.createForClass(ProducerStockMovementRecord);
ProducerStockMovementSchema.index({ organizationId: 1, coreProductId: 1, qualityCode: 1, createdAt: -1 }, { name: 'producer_stock_product_quality_history' });
ProducerStockMovementSchema.index({ organizationId: 1, createdAt: -1 }, { name: 'producer_stock_org_history' });

@Schema({ collection: 'producer_price_batches', timestamps: true, versionKey: false, strict: 'throw' })
export class ProducerPriceBatchRecord {
  @Prop({ required: true, trim: true, index: true }) subjectId!: string;
  @Prop({ required: true, trim: true, index: true }) organizationId!: string;
  @Prop({ required: true, min: 1000, max: 50000 }) factorBps!: number;
  @Prop({ required: true, trim: true, unique: true, maxlength: 160 }) idempotencyKey!: string;
  @Prop({ required: true, trim: true, maxlength: 64 }) requestFingerprint!: string;
  @Prop({ required: true, enum: ['pending', 'completed', 'failed'], default: 'pending', index: true }) status!: 'pending' | 'completed' | 'failed';
  @Prop({ type: [MongoSchema.Types.Mixed], default: [] }) changes!: Array<Record<string, unknown>>;
  @Prop({ required: true, min: 0, default: 0 }) affectedCount!: number;
  @Prop({ trim: true, maxlength: 1000 }) errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}
export const ProducerPriceBatchSchema = SchemaFactory.createForClass(ProducerPriceBatchRecord);
ProducerPriceBatchSchema.index({ organizationId: 1, createdAt: -1 }, { name: 'producer_price_batch_history' });
ProducerPriceBatchSchema.index(
  { subjectId: 1, organizationId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' }, name: 'uniq_pending_producer_price_batch' },
);
