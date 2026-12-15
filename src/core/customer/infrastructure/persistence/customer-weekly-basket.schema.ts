import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

export const WEEKLY_FREQUENCIES = ['daily', 'weekly', 'twice_weekly'] as const;
export const WEEKLY_SUBSCRIPTION_STATUSES = ['active', 'paused', 'cancelled'] as const;
export const WEEKLY_OCCURRENCE_STATUSES = ['scheduled', 'processing', 'order_created', 'cancelled', 'skipped', 'blocked', 'failed'] as const;

@Schema({ _id: false, strict: 'throw' })
export class CustomerWeeklyBasketItemRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) productId!: Types.ObjectId;
  @Prop({ type: Number, required: true, min: 1, max: 9999 }) quantity!: number;
}
const weeklyBasketItemSchema = SchemaFactory.createForClass(CustomerWeeklyBasketItemRecord);

@Schema({ collection: 'customer_weekly_baskets', timestamps: true, versionKey: false, strict: 'throw' })
export class CustomerWeeklyBasketRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) customerId!: Types.ObjectId;
  @Prop({ type: [weeklyBasketItemSchema], default: [] }) items!: CustomerWeeklyBasketItemRecord[];
  @Prop({ type: Number, min: 0, default: 0 }) revision!: number;
  createdAt!: Date;
  updatedAt!: Date;
}
export const CustomerWeeklyBasketSchema = SchemaFactory.createForClass(CustomerWeeklyBasketRecord);
CustomerWeeklyBasketSchema.index({ customerId: 1 }, { unique: true, name: 'uniq_customer_weekly_basket_owner' });

@Schema({ collection: 'customer_weekly_subscriptions', timestamps: true, versionKey: false, strict: 'throw' })
export class CustomerWeeklySubscriptionRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) customerId!: Types.ObjectId;
  @Prop({ type: String, enum: [...WEEKLY_SUBSCRIPTION_STATUSES], required: true }) status!: typeof WEEKLY_SUBSCRIPTION_STATUSES[number];
  @Prop({ type: MongoSchema.Types.Mixed, required: true }) schedule!: {
    frequency: typeof WEEKLY_FREQUENCIES[number]; weekdays: number[]; deliveryTime: string; timezone: string;
  };
  @Prop({ type: MongoSchema.Types.Mixed, required: true }) delivery!: {
    addressId: string; method: 'economy' | 'standard' | 'express' | 'urgent'; slot: 'morning' | 'afternoon' | 'evening';
  };
  @Prop({ type: MongoSchema.Types.Mixed, default: { firstOrderCompleted: false, rate: 10 } }) discount!: { firstOrderCompleted: boolean; rate: number };
  @Prop({ type: MongoSchema.Types.Mixed, default: { enabled: false, state: 'not_configured' } }) automation!: { enabled: boolean; state: string };
  @Prop({ type: Number, min: 0, default: 0 }) basketRevision!: number;
  @Prop({ type: Date, default: null }) nextDeliveryAt!: Date | null;
  @Prop({ type: Date, default: null }) startedAt!: Date | null;
  @Prop({ type: Date, default: null }) pausedAt!: Date | null;
  @Prop({ type: Date, default: null }) cancelledAt!: Date | null;
  @Prop({ type: Number, default: 1 }) schemaVersion!: number;
  createdAt!: Date;
  updatedAt!: Date;
}
export const CustomerWeeklySubscriptionSchema = SchemaFactory.createForClass(CustomerWeeklySubscriptionRecord);
CustomerWeeklySubscriptionSchema.index({ customerId: 1 }, { unique: true, partialFilterExpression: { status: 'active' }, name: 'uniq_customer_weekly_subscription_active_owner' });
CustomerWeeklySubscriptionSchema.index({ status: 1, nextDeliveryAt: 1 }, { name: 'weekly_subscription_next_delivery' });

@Schema({ collection: 'customer_weekly_occurrences', timestamps: true, versionKey: false, strict: 'throw' })
export class CustomerWeeklyOccurrenceRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) subscriptionId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) customerId!: Types.ObjectId;
  @Prop({ type: Number, required: true, min: 1 }) sequence!: number;
  @Prop({ type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }) deliveryDate!: string;
  @Prop({ type: Date, required: true }) deliveryAt!: Date;
  @Prop({ type: MongoSchema.Types.Mixed, required: true }) scheduleSnapshot!: Record<string, unknown>;
  @Prop({ type: MongoSchema.Types.Mixed, required: true }) deliverySnapshot!: Record<string, unknown>;
  @Prop({ type: Number, min: 0, default: 0 }) basketRevision!: number;
  @Prop({ type: Date, required: true }) cancellationDeadline!: Date;
  @Prop({ type: Date, required: true }) orderGenerationAt!: Date;
  @Prop({ type: String, enum: [...WEEKLY_OCCURRENCE_STATUSES], default: 'scheduled' }) status!: typeof WEEKLY_OCCURRENCE_STATUSES[number];
  @Prop({ type: String, default: null }) skipReason?: string | null;
  @Prop({ type: String, default: null }) cancellationReason?: string | null;
  @Prop({ type: String, default: null }) orderId?: string | null;
  @Prop({ type: String, default: null }) lastError?: string | null;
  @Prop({ type: Boolean, default: false }) manuallyPlanned!: boolean;
  @Prop({ type: Date, default: null }) manuallyPlannedAt?: Date | null;
  @Prop({ type: Number, default: 0 }) attempts!: number;
  @Prop({ type: String, default: null }) leaseOwner?: string | null;
  @Prop({ type: Date, default: null }) leaseUntil?: Date | null;
  createdAt!: Date;
  updatedAt!: Date;
}
export const CustomerWeeklyOccurrenceSchema = SchemaFactory.createForClass(CustomerWeeklyOccurrenceRecord);
CustomerWeeklyOccurrenceSchema.index({ subscriptionId: 1, deliveryAt: 1 }, { unique: true, name: 'uniq_weekly_occurrence_subscription_delivery' });
CustomerWeeklyOccurrenceSchema.index({ subscriptionId: 1, sequence: 1 }, { unique: true, name: 'uniq_weekly_occurrence_subscription_sequence' });
CustomerWeeklyOccurrenceSchema.index({ customerId: 1, deliveryAt: 1 }, { name: 'weekly_occurrence_customer_delivery' });
CustomerWeeklyOccurrenceSchema.index({ status: 1, cancellationDeadline: 1 }, { name: 'weekly_occurrence_status_deadline' });
