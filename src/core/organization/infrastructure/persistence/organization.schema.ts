import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import {
  MembershipStatus,
  OrganizationMemberRole,
  OrganizationStatus,
  OrganizationType,
  TenantStatus,
} from '../../domain/organization-status';

@Schema({ _id: false, strict: 'throw' })
export class OrganizationContact {
  @Prop({ trim: true, maxlength: 160 }) contactName?: string;
  @Prop({ trim: true, maxlength: 20, match: /^\+?[0-9]{8,15}$/ }) phone?: string;
  @Prop({ trim: true, lowercase: true, maxlength: 254 }) email?: string;
  @Prop({ trim: true, maxlength: 2048 }) website?: string;
}

@Schema({ _id: false, strict: 'throw' })
export class OrganizationAddress {
  @Prop({ required: true, enum: ['registered', 'headquarters', 'warehouse', 'branch', 'other'] })
  type!: string;
  @Prop({ trim: true, match: /^\d{1,10}$/ }) provinceCode?: string;
  @Prop({ trim: true, match: /^\d{1,10}$/ }) cityCode?: string;
  @Prop({ trim: true, maxlength: 100 }) province?: string;
  @Prop({ trim: true, maxlength: 100 }) city?: string;
  @Prop({ trim: true, maxlength: 500 }) address?: string;
  @Prop({ trim: true, maxlength: 20 }) postalCode?: string;
  @Prop({ min: -90, max: 90 }) latitude?: number;
  @Prop({ min: -180, max: 180 }) longitude?: number;
  @Prop({ default: false }) isPrimary!: boolean;
}

@Schema({ _id: false, strict: 'throw' })
export class OrganizationDocument {
  @Prop({ required: true, enum: ['national_id', 'registration_notice', 'business_license', 'tax_certificate', 'identity_document', 'other'] })
  type!: string;
  @Prop({ required: true, trim: true, maxlength: 300 }) storageKey!: string;
  @Prop({ required: true, trim: true, maxlength: 180 }) fileName!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) mimeType!: string;
  @Prop({ trim: true, maxlength: 128 }) checksum?: string;
  @Prop({ required: true, type: MongoSchema.Types.ObjectId }) uploadedBy!: Types.ObjectId;
  @Prop({ default: Date.now }) uploadedAt!: Date;
  @Prop({ type: Date, default: null }) expiresAt?: Date | null;
}

const contactSchema = SchemaFactory.createForClass(OrganizationContact);
const addressSchema = SchemaFactory.createForClass(OrganizationAddress);
const documentSchema = SchemaFactory.createForClass(OrganizationDocument);

@Schema({ collection: 'organizations', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class OrganizationRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) name!: string;
  @Prop({ trim: true, maxlength: 180 }) legalName?: string;
  @Prop({ trim: true, maxlength: 20000 }) description?: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 40, match: /^[a-z0-9][a-z0-9-]{0,39}$/ })
  code!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80, match: /^[a-z0-9][a-z0-9-]{0,79}$/ })
  slug!: string;
  @Prop({ required: true, enum: Object.values(OrganizationType) }) type!: OrganizationType;
  @Prop({ trim: true, maxlength: 32 }) nationalId?: string;
  @Prop({ trim: true, maxlength: 32 }) registrationNumber?: string;
  @Prop({ trim: true, maxlength: 32 }) economicCode?: string;
  @Prop({ type: contactSchema, default: {} }) contact!: OrganizationContact;
  @Prop({ type: [addressSchema], default: [] }) addresses!: OrganizationAddress[];
  @Prop({ trim: true, maxlength: 2048 }) logoStorageKey?: string;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) ownerUserId!: Types.ObjectId;
  @Prop({ type: String, enum: Object.values(OrganizationStatus), default: OrganizationStatus.DRAFT, required: true })
  status!: OrganizationStatus;
  @Prop({ type: [documentSchema], default: [] }) documents!: OrganizationDocument[];
  @Prop({ type: Date, default: null }) submittedAt?: Date | null;
  @Prop({ type: Date, default: null }) approvedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) approvedBy?: Types.ObjectId | null;
  @Prop({ type: Date, default: null }) rejectedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) rejectedBy?: Types.ObjectId | null;
  @Prop({ type: String, trim: true, maxlength: 1000, default: null }) rejectionReason?: string | null;
  @Prop({ type: Date, default: null }) suspendedAt?: Date | null;
  @Prop({ type: String, trim: true, maxlength: 1000, default: null }) suspensionReason?: string | null;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) createdBy!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) updatedBy!: Types.ObjectId;
  @Prop({ type: Date, default: null }) archivedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const OrganizationSchema = SchemaFactory.createForClass(OrganizationRecord);
OrganizationSchema.index({ code: 1 }, { unique: true, name: 'uniq_organization_code' });
OrganizationSchema.index({ slug: 1 }, { unique: true, name: 'uniq_organization_slug' });
OrganizationSchema.index(
  { nationalId: 1 },
  { unique: true, sparse: true, name: 'uniq_organization_national_id' },
);
OrganizationSchema.index({ status: 1, createdAt: -1 }, { name: 'organization_status_created' });
OrganizationSchema.index({ ownerUserId: 1, status: 1 }, { name: 'organization_owner_status' });

@Schema({ collection: 'organization_memberships', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class OrganizationMembershipRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) organizationId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) userId!: Types.ObjectId;
  @Prop({ type: [String], enum: Object.values(OrganizationMemberRole), default: [OrganizationMemberRole.VIEWER], required: true })
  roles!: OrganizationMemberRole[];
  @Prop({ type: String, enum: Object.values(MembershipStatus), default: MembershipStatus.INVITED, required: true })
  status!: MembershipStatus;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) invitedBy?: Types.ObjectId | null;
  @Prop({ type: Date, default: null }) acceptedAt?: Date | null;
  @Prop({ type: Date, default: null }) expiresAt?: Date | null;
  @Prop({ default: false }) isDefault!: boolean;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) createdBy!: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
export const OrganizationMembershipSchema = SchemaFactory.createForClass(OrganizationMembershipRecord);
OrganizationMembershipSchema.index(
  { organizationId: 1, userId: 1 },
  { unique: true, name: 'uniq_organization_membership' },
);
OrganizationMembershipSchema.index({ userId: 1, status: 1 }, { name: 'membership_user_status' });
OrganizationMembershipSchema.index({ organizationId: 1, status: 1, createdAt: -1 }, { name: 'membership_org_status' });

@Schema({ collection: 'tenant_registry', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class TenantRegistryRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, unique: true }) organizationId!: Types.ObjectId;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80, match: /^[a-z0-9][a-z0-9-]{0,79}$/ })
  tenantKey!: string;
  @Prop({ required: true, trim: true, maxlength: 40 }) region!: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) databaseAlias!: string;
  @Prop({ required: true, trim: true, maxlength: 32, default: '1' }) schemaVersion!: string;
  @Prop({ type: String, enum: Object.values(TenantStatus), default: TenantStatus.PROVISIONING, required: true })
  status!: TenantStatus;
  @Prop({ type: Date, default: null }) provisionedAt?: Date | null;
  @Prop({ type: Date, default: null }) suspendedAt?: Date | null;
  @Prop({ type: Date, default: null }) decommissionedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) createdBy!: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
export const TenantRegistrySchema = SchemaFactory.createForClass(TenantRegistryRecord);
TenantRegistrySchema.index({ tenantKey: 1 }, { unique: true, name: 'uniq_tenant_key' });
TenantRegistrySchema.index({ databaseAlias: 1 }, { unique: true, name: 'uniq_tenant_database_alias' });
TenantRegistrySchema.index({ status: 1, region: 1 }, { name: 'tenant_status_region' });

@Schema({ collection: 'organization_reviews', timestamps: true, versionKey: false, strict: 'throw' })
export class OrganizationReviewRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) organizationId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) submittedBy!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) reviewerId?: Types.ObjectId | null;
  @Prop({ required: true, enum: ['submitted', 'approved', 'rejected', 'changes_requested'] })
  decision!: string;
  @Prop({ type: String, trim: true, maxlength: 1500, default: null }) reason?: string | null;
  @Prop({ type: [String], default: [] }) documentStorageKeys!: string[];
  @Prop({ type: Date, default: Date.now }) occurredAt!: Date;
}
export const OrganizationReviewSchema = SchemaFactory.createForClass(OrganizationReviewRecord);
OrganizationReviewSchema.index({ organizationId: 1, occurredAt: -1 }, { name: 'organization_review_history' });
