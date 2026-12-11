import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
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

  @Prop({ required: true, trim: true })
  mobile: string;

  @Prop({ type: String, trim: true, lowercase: true, default: null })
  email: string | null;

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
CustomerSchema.index({ status: 1, createdAt: -1 }, { name: 'customer_status_created_at' });
