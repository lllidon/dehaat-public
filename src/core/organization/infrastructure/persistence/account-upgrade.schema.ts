import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ _id: false, strict: 'throw' })
export class AccountUpgradeOrganizationInfoRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) name!: string;
  @Prop({ required: true, enum: ['company', 'sole_proprietor', 'cooperative', 'producer', 'logistics_provider'] }) type!: string;
  @Prop({ trim: true, maxlength: 32 }) nationalId?: string;
  @Prop({ trim: true, maxlength: 10 }) provinceCode?: string;
  @Prop({ trim: true, maxlength: 10 }) cityCode?: string;
  @Prop({ trim: true, maxlength: 500 }) address?: string;
}
const organizationInfoSchema = SchemaFactory.createForClass(AccountUpgradeOrganizationInfoRecord);

@Schema({ collection: 'account_upgrade_requests', timestamps: true, versionKey: false, strict: 'throw' })
export class AccountUpgradeRequestRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) memberId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) customerId!: Types.ObjectId;
  @Prop({ type: [String], required: true, enum: ['producer', 'business_owner', 'service_provider', 'driver', 'inspector'] }) requestedRoles!: string[];
  @Prop({ type: organizationInfoSchema, required: true }) organization!: AccountUpgradeOrganizationInfoRecord;
  @Prop({ trim: true, maxlength: 4000 }) activityDescription!: string;
  @Prop({ trim: true, maxlength: 2000 }) applicantNote?: string;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true }) organizationId?: Types.ObjectId | null;
  @Prop({ required: true, enum: ['submitted', 'under_review', 'approved', 'rejected'], default: 'submitted', index: true }) status!: string;
  @Prop({ type: String, trim: true, select: false }) activeRequestKey?: string;
  @Prop({ type: [String], default: undefined, select: false }) activeRoleKeys?: string[];
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) reviewedBy?: Types.ObjectId | null;
  @Prop({ type: Date, default: null }) reviewedAt?: Date | null;
  @Prop({ trim: true, maxlength: 1500 }) reviewNote?: string;
  @Prop({ type: Date, required: true, default: Date.now, index: true }) submittedAt!: Date;
  createdAt!: Date;
  updatedAt!: Date;
}

export const AccountUpgradeRequestSchema = SchemaFactory.createForClass(AccountUpgradeRequestRecord);
AccountUpgradeRequestSchema.index({ customerId: 1, createdAt: -1 }, { name: 'account_upgrade_customer_history' });
AccountUpgradeRequestSchema.index({ activeRequestKey: 1 }, { unique: true, sparse: true, name: 'uniq_active_account_upgrade_request' });
AccountUpgradeRequestSchema.index({ activeRoleKeys: 1 }, { unique: true, sparse: true, name: 'uniq_active_account_upgrade_role_request' });
