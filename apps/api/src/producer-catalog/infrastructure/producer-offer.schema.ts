import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema } from 'mongoose';

@Schema({ _id: false, strict: 'throw' })
export class ProducerOrderReservation {
  @Prop({ required: true, trim: true, maxlength: 160 }) idempotencyKey!: string;
  @Prop({ required: true, trim: true, maxlength: 20 }) orderCode!: string;
  @Prop({ required: true, min: 1, max: 500 }) lineNo!: number;
  @Prop({ required: true, type: Number, min: 0.000001, max: 1000000000000 }) quantity!: number;
  @Prop({ required: true, enum: ['reserved', 'released', 'dispatched'], default: 'reserved' }) status!: 'reserved' | 'released' | 'dispatched';
  @Prop({ type: Date, default: Date.now }) reservedAt!: Date;
  @Prop({ type: Date, default: null }) completedAt?: Date | null;
}
const ProducerOrderReservationSchema = SchemaFactory.createForClass(ProducerOrderReservation);

@Schema({ _id: false, strict: 'throw' })
export class ProducerStockOperation {
  @Prop({ required: true, trim: true, maxlength: 160 }) idempotencyKey!: string;
  @Prop({ required: true, trim: true, maxlength: 40 }) movementType!: string;
  @Prop({ required: true, min: 0 }) quantity!: number;
  @Prop({ required: true, min: 0 }) physicalBefore!: number;
  @Prop({ required: true, min: 0 }) physicalAfter!: number;
  @Prop({ required: true, min: 0 }) reservedBefore!: number;
  @Prop({ required: true, min: 0 }) reservedAfter!: number;
}
const ProducerStockOperationSchema = SchemaFactory.createForClass(ProducerStockOperation);

@Schema({ collection: 'producer_product_offers', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class ProducerProductOfferRecord {
  @Prop({ required: true, trim: true, index: true }) subjectId!: string;
  @Prop({ required: true, trim: true, index: true }) organizationId!: string;
  @Prop({ required: true, trim: true, index: true }) coreProductId!: string;
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 64 }) productSku!: string;
  @Prop({ required: true, trim: true, maxlength: 180 }) productName!: string;
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 40 }) categoryCode!: string;
  @Prop({ required: true, trim: true, maxlength: 160 }) categoryName!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30 }) unitCode!: string;
  @Prop({ required: true, type: Number, min: 1, validate: Number.isSafeInteger }) priceAmount!: number;
  @Prop({ required: true, trim: true, uppercase: true, default: 'IRR', match: /^[A-Z]{3}$/ }) currencyCode!: string;
  @Prop({ required: true, type: Number, min: 0, default: 0 }) physicalQuantity!: number;
  @Prop({ required: true, type: Number, min: 0, default: 0 }) reservedQuantity!: number;
  @Prop({ type: [ProducerOrderReservationSchema], default: [] }) reservations!: ProducerOrderReservation[];
  @Prop({ type: [ProducerStockOperationSchema], default: [] }) stockOperations!: ProducerStockOperation[];
  @Prop({ type: Boolean, default: true, index: true }) isActive!: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export const ProducerProductOfferSchema = SchemaFactory.createForClass(ProducerProductOfferRecord);
ProducerProductOfferSchema.index(
  { subjectId: 1, organizationId: 1, coreProductId: 1 },
  { unique: true, name: 'uniq_producer_org_core_product_offer' },
);
ProducerProductOfferSchema.index({ organizationId: 1, isActive: 1, updatedAt: -1 }, { name: 'producer_offer_org_active' });
