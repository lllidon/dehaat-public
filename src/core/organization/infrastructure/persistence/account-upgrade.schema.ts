import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ _id: false, strict: 'throw' })
export class AccountUpgradeOrganizationInfoRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) name!: string;
  @Prop({ required: true, enum: ['company', 'sole_proprietor', 'cooperative', 'producer', 'logistics_provider'] }) type!: string;
  @Prop({ trim: true, maxlength: 32 }) nationalId?: string;
  @Prop({ trim: true, maxlength: 32 }) registrationNumber?: string;
  @Prop({ trim: true, maxlength: 10 }) provinceCode?: string;
  @Prop({ trim: true, maxlength: 10 }) cityCode?: string;
  @Prop({ trim: true, maxlength: 500 }) address?: string;
  @Prop({ trim: true, uppercase: true, match: /^[A-Z]{4}$/ }) requestedBusinessCode?: string;
}
const organizationInfoSchema = SchemaFactory.createForClass(AccountUpgradeOrganizationInfoRecord);

@Schema({ _id: false, strict: 'throw' })
export class AccountUpgradeDocumentRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) fileId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 80 }) documentType!: string;
  @Prop({ required: true, trim: true, maxlength: 180 }) fileName!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) mimeType!: string;
  @Prop({ required: true, min: 1, max: 10485760 }) size!: number;
  @Prop({ required: true, trim: true, maxlength: 64 }) sha256!: string;
  @Prop({ type: Date, required: true, default: Date.now }) uploadedAt!: Date;
  @Prop({ type: Date, default: null }) verifiedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) verifiedBy?: Types.ObjectId | null;
  @Prop({ type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' }) verificationStatus!: string;
  @Prop({ trim: true, maxlength: 500 }) verificationNote?: string;
}
const accountUpgradeDocumentSchema = SchemaFactory.createForClass(AccountUpgradeDocumentRecord);

@Schema({ collection: 'account_upgrade_requests', timestamps: true, versionKey: false, strict: 'throw' })
export class AccountUpgradeRequestRecord {
  @Prop({ type: Date, default: null, select: false })
  notificationProjectedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) memberId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) customerId!: Types.ObjectId;
  @Prop({ type: [String], required: true, enum: ['producer', 'business_owner', 'service_provider', 'driver', 'inspector'] }) requestedRoles!: string[];
  @Prop({ type: organizationInfoSchema, required: true }) organization!: AccountUpgradeOrganizationInfoRecord;
  @Prop({ type: MongoSchema.Types.Mixed, required: true }) details!: Record<string, unknown>;
  @Prop({ type: [accountUpgradeDocumentSchema], default: [] }) documents!: AccountUpgradeDocumentRecord[];
  @Prop({ trim: true, maxlength: 4000 }) activityDescription!: string;
  @Prop({ trim: true, maxlength: 2000 }) applicantNote?: string;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true }) organizationId?: Types.ObjectId | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true }) amendsRequestId?: Types.ObjectId | null;
  @Prop({ required: true, min: 1, default: 1 }) version!: number;
  @Prop({ required: true, default: false, index: true }) isAmendment!: boolean;
  @Prop({ required: true, enum: ['submitted', 'under_review', 'changes_requested', 'approved', 'rejected'], default: 'submitted', index: true }) status!: string;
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
AccountUpgradeRequestSchema.index({ notificationProjectedAt: 1, submittedAt: 1 });
AccountUpgradeRequestSchema.index({ customerId: 1, createdAt: -1 }, { name: 'account_upgrade_customer_history' });
AccountUpgradeRequestSchema.index({ memberId: 1, requestedRoles: 1, version: -1 }, { name: 'account_upgrade_role_versions' });
AccountUpgradeRequestSchema.index({ activeRequestKey: 1 }, { unique: true, sparse: true, name: 'uniq_active_account_upgrade_request' });
AccountUpgradeRequestSchema.index({ activeRoleKeys: 1 }, { unique: true, sparse: true, name: 'uniq_active_account_upgrade_role_request' });
