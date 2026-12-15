import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ _id: false, strict: 'throw' })
export class ServiceJobLocationRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) label!: string;
  @Prop({ trim: true, maxlength: 10 }) provinceCode?: string;
  @Prop({ trim: true, maxlength: 10 }) cityCode?: string;
  @Prop({ trim: true, maxlength: 500 }) address?: string;
  @Prop({ required: true, min: -90, max: 90 }) latitude!: number;
  @Prop({ required: true, min: -180, max: 180 }) longitude!: number;
}
const locationSchema = SchemaFactory.createForClass(ServiceJobLocationRecord);

@Schema({ collection: 'service_requests', timestamps: true, versionKey: false, strict: 'throw' })
export class ServiceRequestRecord {
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80 }) serviceCode!: string;
  @Prop({ required: true, trim: true, maxlength: 160 }) title!: string;
  @Prop({ trim: true, maxlength: 5000 }) description?: string;
  @Prop({ required: true, trim: true, maxlength: 40 }) requesterOrganizationId!: string;
  @Prop({ required: true, trim: true, maxlength: 40 }) sourceSystem!: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) sourceReference!: string;
  @Prop({ required: true, trim: true, maxlength: 120, unique: true }) idempotencyKey!: string;
  @Prop({ type: locationSchema, required: true }) location!: ServiceJobLocationRecord;
  @Prop({ type: Date, default: null }) scheduledFrom?: Date | null;
  @Prop({ type: Date, default: null }) scheduledTo?: Date | null;
  @Prop({ type: String, enum: ['open', 'offered', 'assigned', 'cancelled', 'completed'], default: 'open', index: true }) status!: string;
  @Prop({ type: Number, min: 0, max: 100, default: 0 }) candidateCount!: number;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) selectedAssignmentId?: Types.ObjectId | null;
  @Prop({ type: Number, min: 0, validate: Number.isSafeInteger, default: null }) agreedAmountMinor?: number | null;
  @Prop({ type: String, trim: true, uppercase: true, match: /^[A-Z]{3}$/, default: null }) agreedCurrencyCode?: string | null;
  @Prop({ type: String, trim: true, lowercase: true, maxlength: 30, default: null }) agreedUnitCode?: string | null;
  @Prop({ type: Date, default: null }) agreedAt?: Date | null;
}
export const ServiceRequestSchema = SchemaFactory.createForClass(ServiceRequestRecord);
ServiceRequestSchema.index({ requesterOrganizationId: 1, createdAt: -1 }, { name: 'service_request_org_history' });
ServiceRequestSchema.index({ serviceCode: 1, status: 1, createdAt: -1 }, { name: 'service_request_matching' });

@Schema({ _id: false, strict: 'throw' })
export class ServiceProofRecord {
  @Prop({ required: true, trim: true, maxlength: 300 }) storageKey!: string;
  @Prop({ trim: true, maxlength: 500 }) note?: string;
  @Prop({ type: Date, default: Date.now }) uploadedAt!: Date;
}
const proofSchema = SchemaFactory.createForClass(ServiceProofRecord);

@Schema({ collection: 'service_assignments', timestamps: true, versionKey: false, strict: 'throw' })
export class ServiceAssignmentRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'ServiceRequestRecord', required: true, index: true }) requestId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'ProviderProfileRecord', required: true, index: true }) providerProfileId!: Types.ObjectId;
  @Prop({ type: String, enum: ['offered', 'accepted', 'quoted', 'declined', 'in_progress', 'completed', 'cancelled'], default: 'offered', index: true }) status!: string;
  @Prop({ type: Date, default: null }) respondedAt?: Date | null;
  @Prop({ type: Date, default: null, index: true }) expiresAt?: Date | null;
  @Prop({ type: Number, min: 1, validate: Number.isSafeInteger, default: null }) quotedAmountMinor?: number | null;
  @Prop({ type: String, trim: true, uppercase: true, match: /^[A-Z]{3}$/, default: null }) quoteCurrencyCode?: string | null;
  @Prop({ type: String, trim: true, lowercase: true, maxlength: 30, default: null }) quoteUnitCode?: string | null;
  @Prop({ trim: true, maxlength: 1000 }) quoteNote?: string;
  @Prop({ type: Date, default: null }) quoteSubmittedAt?: Date | null;
  @Prop({ type: Date, default: null }) quoteExpiresAt?: Date | null;
  @Prop({ type: Date, default: null }) selectedAt?: Date | null;
  @Prop({ type: Date, default: null }) startedAt?: Date | null;
  @Prop({ type: Date, default: null }) completedAt?: Date | null;
  @Prop({ type: [proofSchema], default: [] }) proofs!: ServiceProofRecord[];
  @Prop({ trim: true, maxlength: 1000 }) providerNote?: string;
}
export const ServiceAssignmentSchema = SchemaFactory.createForClass(ServiceAssignmentRecord);
ServiceAssignmentSchema.index({ requestId: 1, providerProfileId: 1 }, { unique: true, name: 'uniq_request_provider_assignment' });
ServiceAssignmentSchema.index({ providerProfileId: 1, status: 1, createdAt: -1 }, { name: 'provider_assignment_inbox' });
