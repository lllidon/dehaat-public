import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { normalizeMobile } from '../../domain/customer';
import { CustomerStatus } from '../../domain/customer-status';

export type CustomerDocument = HydratedDocument<CustomerRecord>;

@Schema({
  collection: 'customers',
  timestamps: true,
  versionKey: false,
})
export class CustomerRecord {
  @Prop({ required: true, trim: true, maxlength: 80 })
  firstName: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  lastName: string;

  @Prop({ required: true, trim: true, set: normalizeMobile })
  mobile: string;

  @Prop({ trim: true, match: /^\d{10}$/ })
  nationalId?: string;

  @Prop({ type: String, trim: true, lowercase: true, default: null })
  email: string | null;

  // General profile fields retained from the legacy member profile.
  // Delivery-address books remain owned by the B2C application.
  @Prop({ trim: true, maxlength: 160 }) organization?: string;
  @Prop({ trim: true, match: /^\d{1,10}$/ }) provinceCode?: string;
  @Prop({ type: require('mongoose').Schema.Types.ObjectId, default: null, index: true }) zoneId?: import('mongoose').Types.ObjectId | null;
  @Prop({ trim: true, match: /^\d{1,10}$/ }) cityCode?: string;
  @Prop({ trim: true, maxlength: 100 }) province?: string;
  @Prop({ trim: true, maxlength: 100 }) city?: string;
  @Prop({ trim: true, maxlength: 500 }) address?: string;
  @Prop({ trim: true, maxlength: 20 }) postalCode?: string;
  @Prop({ trim: true, maxlength: 1000 }) notes?: string;
  @Prop({ type: Number, min: -90, max: 90 }) latitude?: number;
  @Prop({ type: Number, min: -180, max: 180 }) longitude?: number;

  @Prop({
    type: String,
    enum: Object.values(CustomerStatus),
    default: CustomerStatus.ACTIVE,
    required: true,
  })
  status: CustomerStatus;

  @Prop({ required: true })
  createdBy: string;

  @Prop({ required: true })
  updatedBy: string;

  @Prop({ type: Date, default: null })
  archivedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export const CustomerSchema = SchemaFactory.createForClass(CustomerRecord);
CustomerSchema.index({ mobile: 1 }, { unique: true, name: 'uniq_customer_mobile' });
CustomerSchema.index({ nationalId: 1 }, { unique: true, partialFilterExpression: { nationalId: { $type: 'string' } }, name: 'uniq_customer_national_id' });
CustomerSchema.index({ status: 1, createdAt: -1 }, { name: 'customer_status_created_at' });
CustomerSchema.index({ provinceCode: 1, cityCode: 1, status: 1 }, { name: 'customer_location_status' });
CustomerSchema.index({ zoneId: 1, status: 1, createdAt: -1 }, { name: 'customer_zone_status_created' });
