import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

export const CART_DELIVERY_METHODS = ['platform_logistics', 'platform_express', 'platform_shared', 'platform_weekly', 'unselected', 'delivery', 'customer_pickup'] as const;
export const CART_PAYMENT_METHODS = ['wallet', 'online', 'pay_on_delivery'] as const;

@Schema({ _id: false, strict: 'throw' })
export class CustomerCartItemRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  productId!: Types.ObjectId;

  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30 })
  unitCode!: string;

  @Prop({ required: true, type: Number, min: 0.001, max: 9999 })
  quantity!: number;

  @Prop({ type: String, trim: true, uppercase: true, maxlength: 1, match: /^[A-Z0-9]$/, default: '0' })
  qualityCode!: string;

  @Prop({ type: String, enum: ['producer', 'business'], default: null })
  sellerType?: 'producer' | 'business' | null;

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  sellerId?: Types.ObjectId | null;

  @Prop({ type: String, trim: true, maxlength: 120, default: null })
  offerId?: string | null;

  @Prop({ type: String, trim: true, maxlength: 180, default: null })
  sellerName?: string | null;

  @Prop({ type: String, trim: true, maxlength: 40, default: null })
  sellerCode?: string | null;
}
export const CustomerCartItemSchema = SchemaFactory.createForClass(CustomerCartItemRecord);

@Schema({ collection: 'customer_carts', timestamps: true, versionKey: 'revision', optimisticConcurrency: true, strict: 'throw' })
export class CustomerCartRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  customerId!: Types.ObjectId;

  @Prop({ type: [CustomerCartItemSchema], default: [] })
  items!: CustomerCartItemRecord[];

  @Prop({ type: String, enum: [...CART_DELIVERY_METHODS], default: 'unselected' })
  deliveryMethod!: typeof CART_DELIVERY_METHODS[number];

  @Prop({ type: String, enum: [...CART_PAYMENT_METHODS], default: 'wallet' })
  paymentMethod!: typeof CART_PAYMENT_METHODS[number];

  @Prop({ type: String, trim: true, maxlength: 1000, default: '' })
  note!: string;

  @Prop({ type: [String], default: [] })
  processedMergeIds!: string[];

  createdAt!: Date;
  updatedAt!: Date;
}
export const CustomerCartSchema = SchemaFactory.createForClass(CustomerCartRecord);
CustomerCartSchema.index({ customerId: 1 }, { unique: true, name: 'uniq_customer_cart_owner' });
