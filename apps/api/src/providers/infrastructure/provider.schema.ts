import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ _id: false, strict: 'throw' })
export class ProviderServiceAreaRecord {
  @Prop({ trim: true, maxlength: 10 }) provinceCode?: string;
  @Prop({ trim: true, maxlength: 10 }) cityCode?: string;
  @Prop({ trim: true, maxlength: 80 }) zoneCode?: string;
  @Prop({ min: -90, max: 90 }) latitude?: number;
  @Prop({ min: -180, max: 180 }) longitude?: number;
  @Prop({ min: 0, max: 1000 }) radiusKm?: number;
}
const serviceAreaSchema = SchemaFactory.createForClass(ProviderServiceAreaRecord);

@Schema({ _id: false, strict: 'throw' })
export class ProviderCredentialRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) title!: string;
  @Prop({ trim: true, maxlength: 160 }) issuer?: string;
  @Prop({ trim: true, maxlength: 100 }) credentialNumber?: string;
  @Prop({ type: Date, default: null }) expiresAt?: Date | null;
  @Prop({ trim: true, maxlength: 300 }) storageKey?: string;
}
const credentialSchema = SchemaFactory.createForClass(ProviderCredentialRecord);

@Schema({ collection: 'service_provider_profiles', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class ProviderProfileRecord {
  @Prop({ required: true, trim: true, index: true }) subjectId!: string;
  @Prop({ type: String, trim: true, lowercase: true, maxlength: 60, default: 'general' }) providerCategory!: string;
  @Prop({ type: MongoSchema.Types.Mixed, default: {} }) qualificationData!: Record<string, unknown>;
  @Prop({ type: Number, min: 0, default: 0 }) activeAssignmentCount!: number;
  @Prop({ type: String, default: null, index: true }) organizationId?: string | null;
  @Prop({ required: true, trim: true, maxlength: 160 }) displayName!: string;
  @Prop({ required: true, enum: ['person', 'organization'] }) providerKind!: string;
  @Prop({ type: [String], default: [] }) serviceTypes!: string[];
  @Prop({ type: [String], default: [] }) skills!: string[];
  @Prop({ trim: true, maxlength: 10000 }) biography?: string;
  @Prop({ type: [serviceAreaSchema], default: [] }) serviceAreas!: ProviderServiceAreaRecord[];
  @Prop({ min: 0, max: 1000000, default: 1 }) capacity!: number;
  @Prop({ type: [credentialSchema], default: [] }) credentials!: ProviderCredentialRecord[];
  @Prop({ type: Date, default: null }) credentialsVerifiedAt?: Date | null;
  @Prop({ type: String, default: null }) credentialsVerifiedBy?: string | null;
  @Prop({ type: String, enum: ['draft', 'pending_review', 'approved', 'rejected', 'suspended'], default: 'draft', index: true }) status!: string;
  @Prop({ type: Date, default: null }) submittedAt?: Date | null;
  @Prop({ type: Date, default: null }) reviewedAt?: Date | null;
  @Prop({ trim: true, maxlength: 1200 }) reviewNote?: string;
  @Prop({ type: String, default: null }) reviewedBy?: string | null;
}
export const ProviderProfileSchema = SchemaFactory.createForClass(ProviderProfileRecord);
ProviderProfileSchema.index({ subjectId: 1, organizationId: 1 }, { unique: true, name: 'uniq_provider_subject_org' });
ProviderProfileSchema.index({ status: 1, serviceTypes: 1 }, { name: 'provider_matching_index' });

@Schema({ collection: 'service_listings', timestamps: true, versionKey: false, strict: 'throw' })
export class ServiceListingRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'ProviderProfileRecord', required: true, index: true }) providerProfileId!: Types.ObjectId;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80, match: /^[a-z][a-z0-9._-]{1,79}$/ }) serviceCode!: string;
  @Prop({ required: true, trim: true, maxlength: 160 }) title!: string;
  @Prop({ trim: true, maxlength: 4000 }) description?: string;
  @Prop({ required: true, enum: ['fixed', 'hourly', 'daily', 'per_km', 'per_ton', 'per_volume', 'per_hectare', 'per_job', 'negotiable'] }) pricingModel!: string;
  @Prop({ type: Number, min: 0, validate: Number.isSafeInteger, default: null }) amountMinor?: number | null;
  @Prop({ required: true, trim: true, uppercase: true, match: /^[A-Z]{3}$/ }) currencyCode!: string;
  @Prop({ trim: true, lowercase: true, maxlength: 30 }) unitCode?: string;
  @Prop({ type: Number, min: 0, validate: Number.isSafeInteger, default: null }) minimumAmountMinor?: number | null;
  @Prop({ type: Number, min: 0, default: null }) minimumQuantity?: number | null;
  @Prop({ type: Number, min: 0, default: null }) maximumQuantity?: number | null;
  @Prop({ type: Date, default: null }) effectiveFrom?: Date | null;
  @Prop({ type: Date, default: null }) effectiveTo?: Date | null;
  @Prop({ type: Date, default: null }) archivedAt?: Date | null;
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
}
export const ServiceListingSchema = SchemaFactory.createForClass(ServiceListingRecord);
ServiceListingSchema.index({ providerProfileId: 1, serviceCode: 1 }, { unique: true, name: 'uniq_provider_service_listing' });
ServiceListingSchema.index({ serviceCode: 1, isActive: 1, effectiveFrom: 1, effectiveTo: 1 }, { name: 'service_listing_search' });
