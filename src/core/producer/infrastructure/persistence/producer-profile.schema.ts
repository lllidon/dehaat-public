import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ _id: false, strict: 'throw' })
export class ProducerSiteRecord {
  @Prop({ required: true, trim: true, maxlength: 120 }) name!: string;
  @Prop({ trim: true, maxlength: 10 }) provinceCode?: string;
  @Prop({ trim: true, maxlength: 10 }) cityCode?: string;
  @Prop({ trim: true, maxlength: 500 }) address?: string;
  @Prop({ min: -90, max: 90 }) latitude?: number;
  @Prop({ min: -180, max: 180 }) longitude?: number;
  @Prop({ min: 0, max: 10000000 }) areaHectares?: number;
}
const producerSiteSchema = SchemaFactory.createForClass(ProducerSiteRecord);

@Schema({ _id: false, strict: 'throw' })
export class ProducerCertificationRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) title!: string;
  @Prop({ trim: true, maxlength: 160 }) issuer?: string;
  @Prop({ trim: true, maxlength: 80 }) certificateNumber?: string;
  @Prop({ type: Date, default: null }) issuedAt?: Date | null;
  @Prop({ type: Date, default: null }) expiresAt?: Date | null;
  @Prop({ trim: true, maxlength: 300 }) storageKey?: string;
}
const certificationSchema = SchemaFactory.createForClass(ProducerCertificationRecord);

@Schema({ collection: 'producer_profiles', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class ProducerProfileRecord {
  @Prop({ type: Date, default: null, select: false })
  notificationProjectedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, unique: true, index: true }) organizationId!: Types.ObjectId;
  @Prop({ required: true, enum: ['farm', 'orchard', 'livestock', 'poultry', 'aquaculture', 'greenhouse', 'processing', 'cooperative', 'other'] }) producerKind!: string;
  @Prop({ type: [String], default: [] }) productCategoryCodes!: string[];
  @Prop({ type: [String], default: [] }) productionMethods!: string[];
  @Prop({ trim: true, maxlength: 10000 }) description?: string;
  @Prop({ min: 0, max: 1000000000000 }) annualCapacity?: number;
  @Prop({ trim: true, lowercase: true, maxlength: 30 }) capacityUnitCode?: string;
  @Prop({ type: [producerSiteSchema], default: [] }) sites!: ProducerSiteRecord[];
  @Prop({ type: [certificationSchema], default: [] }) certifications!: ProducerCertificationRecord[];
  @Prop({ type: String, enum: ['draft', 'pending_review', 'approved', 'rejected', 'suspended'], default: 'draft', index: true }) status!: string;
  @Prop({ type: Date, default: null }) submittedAt?: Date | null;
  @Prop({ type: Date, default: null }) reviewedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) reviewedBy?: Types.ObjectId | null;
  @Prop({ trim: true, maxlength: 1200 }) reviewNote?: string;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) createdBy!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) updatedBy!: Types.ObjectId;
}
export const ProducerProfileSchema = SchemaFactory.createForClass(ProducerProfileRecord);
ProducerProfileSchema.index({ notificationProjectedAt: 1, submittedAt: 1 });
ProducerProfileSchema.index({ status: 1, submittedAt: 1 }, { name: 'producer_profile_review_queue' });
