import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

export const PRODUCT_REVIEW_STATUSES = ['pending_review', 'approved', 'rejected', 'hidden'] as const;
export type ProductReviewStatus = (typeof PRODUCT_REVIEW_STATUSES)[number];
export type ProductReviewSellerType = 'producer' | 'business';

@Schema({ collection: 'product_reviews', timestamps: true, versionKey: 'revision', optimisticConcurrency: true, strict: 'throw' })
export class ProductReviewRecord {
  @Prop({ type: Date, default: null, select: false })
  notificationProjectedAt?: Date | null;
  _id: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true, index: true })
  customerId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true })
  orderId!: Types.ObjectId;
  @Prop({ required: true, trim: true, immutable: true, match: /^D\d{10}$/ })
  orderCode!: string;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true })
  orderItemId!: Types.ObjectId;
  @Prop({ required: true, min: 1, max: 500, immutable: true })
  lineNo!: number;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true, index: true })
  productId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true })
  purchasedProductId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 240, immutable: true })
  productName!: string;
  @Prop({ trim: true, maxlength: 180, immutable: true })
  productSlug?: string;
  @Prop({ type: String, trim: true, maxlength: 80, immutable: true })
  productSku?: string | null;
  @Prop({ type: String, trim: true, maxlength: 600, immutable: true })
  productImageUrl?: string | null;
  @Prop({ required: true, enum: ['producer', 'business'], immutable: true })
  sellerType!: ProductReviewSellerType;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true, index: true })
  sellerId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, immutable: true })
  sellerOrganizationId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null, immutable: true })
  sellerTenantId?: Types.ObjectId | null;
  @Prop({ required: true, trim: true, maxlength: 160, immutable: true })
  sellerName!: string;
  @Prop({ type: String, trim: true, maxlength: 80, immutable: true })
  sellerCode?: string | null;
  @Prop({ required: true, min: 1, max: 5 })
  rating!: number;
  @Prop({ required: true, trim: true, minlength: 3, maxlength: 120 })
  title!: string;
  @Prop({ required: true, trim: true, minlength: 20, maxlength: 3000 })
  body!: string;
  @Prop({ type: [String], default: [] })
  pros!: string[];
  @Prop({ type: [String], default: [] })
  cons!: string[];
  @Prop({ type: Boolean, default: null })
  recommended?: boolean | null;
  @Prop({ type: Boolean, default: false })
  anonymous!: boolean;
  // Deliberately null for anonymous reviews; customerId remains private for purchase verification.
  @Prop({ type: String, trim: true, maxlength: 160, default: null })
  reviewerNameSnapshot?: string | null;
  @Prop({ type: String, enum: PRODUCT_REVIEW_STATUSES, default: 'pending_review', index: true })
  status!: ProductReviewStatus;
  @Prop({ type: String, trim: true, maxlength: 1200, default: null })
  moderationNote?: string | null;
  @Prop({ type: String, default: null })
  moderatedBy?: string | null;
  @Prop({ type: Date, default: null })
  moderatedAt?: Date | null;
  @Prop({ type: [MongoSchema.Types.Mixed], default: [] })
  moderationHistory!: Array<Record<string, unknown>>;
  @Prop({ type: [MongoSchema.Types.Mixed], default: [] })
  editHistory!: Array<Record<string, unknown>>;
  @Prop({ type: String, default: null })
  adminEditedBy?: string | null;
  @Prop({ type: Date, default: null })
  adminEditedAt?: Date | null;
  @Prop({ type: String, trim: true, maxlength: 1000, default: null })
  adminEditNote?: string | null;
  createdAt: Date;
  updatedAt: Date;
  revision?: number;
}

export const ProductReviewSchema = SchemaFactory.createForClass(ProductReviewRecord);
ProductReviewSchema.index({ notificationProjectedAt: 1, createdAt: 1 });
ProductReviewSchema.index({ orderItemId: 1 }, { unique: true, name: 'uniq_product_review_per_order_line' });
ProductReviewSchema.index({ productId: 1, status: 1, createdAt: -1 }, { name: 'product_review_public_feed' });
ProductReviewSchema.index({ sellerType: 1, sellerId: 1, status: 1, createdAt: -1 }, { name: 'seller_review_public_feed' });
ProductReviewSchema.index({ customerId: 1, createdAt: -1 }, { name: 'customer_review_history' });
ProductReviewSchema.index({ status: 1, createdAt: -1 }, { name: 'product_review_moderation_queue' });
