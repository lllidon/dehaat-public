import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ _id: false, strict: 'throw' })
export class DirectoryOfferingRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) title!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80 }) categoryKey!: string;
  @Prop({ trim: true, lowercase: true, maxlength: 80 }) subcategoryKey?: string;
  @Prop({ trim: true, maxlength: 100 }) brand?: string;
  @Prop({ trim: true, maxlength: 1000 }) description?: string;
  @Prop({ trim: true, maxlength: 2048 }) imageUrl?: string;
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
  @Prop({ type: Number, min: 0, max: 100, default: 0 }) priority!: number;
}
const offeringSchema = SchemaFactory.createForClass(DirectoryOfferingRecord);

@Schema({ _id: false, strict: 'throw' })
export class DirectoryAssetRecord {
  @Prop({ required: true, trim: true, maxlength: 300 }) storageKey!: string;
  @Prop({ required: true, trim: true, maxlength: 180 }) fileName!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) mimeType!: string;
  @Prop({ trim: true, maxlength: 128 }) checksum?: string;
}
const assetSchema = SchemaFactory.createForClass(DirectoryAssetRecord);

@Schema({ collection: 'public_directory_entries', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class DirectoryEntryRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) name!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 180, match: /^[a-z0-9][a-z0-9-]{0,179}$/ })
  slug!: string;
  @Prop({ required: true, enum: ['supplier', 'producer', 'service_provider', 'logistics_provider'] })
  type!: string;
  @Prop({ trim: true, maxlength: 120 }) contactName?: string;
  @Prop({ required: true, trim: true, match: /^\+?[0-9]{7,15}$/ }) phone!: string;
  @Prop({ trim: true, match: /^\+?[0-9]{7,15}$/ }) alternatePhone?: string;
  @Prop({ trim: true, lowercase: true, maxlength: 254 }) email?: string;
  @Prop({ trim: true, maxlength: 2048 }) website?: string;
  @Prop({ trim: true, match: /^\d{1,10}$/ }) provinceCode?: string;
  @Prop({ trim: true, match: /^\d{1,10}$/ }) cityCode?: string;
  @Prop({ trim: true, maxlength: 100 }) province?: string;
  @Prop({ trim: true, maxlength: 100 }) city?: string;
  @Prop({ trim: true, maxlength: 500 }) address?: string;
  @Prop({ trim: true, maxlength: 20 }) postalCode?: string;
  @Prop({ type: Number, min: -90, max: 90 }) latitude?: number;
  @Prop({ type: Number, min: -180, max: 180 }) longitude?: number;
  @Prop({ trim: true, maxlength: 180 }) businessHours?: string;
  @Prop({ trim: true, maxlength: 3000 }) description?: string;
  @Prop({ type: assetSchema, default: null }) catalogAsset?: DirectoryAssetRecord | null;
  @Prop({ type: [MongoSchema.Types.ObjectId], default: [] }) tagIds!: Types.ObjectId[];
  @Prop({ type: [offeringSchema], default: [] }) offerings!: DirectoryOfferingRecord[];
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) sourceOrganizationId?: Types.ObjectId | null;
  @Prop({ required: true, enum: ['draft', 'pending_review', 'published', 'suspended', 'archived'], default: 'draft' })
  status!: string;
  @Prop({ type: Boolean, default: false }) isActive!: boolean;
  @Prop({ type: Number, min: 0, max: 100, default: 0 }) priority!: number;
  @Prop({ type: Number, min: 0, default: 0 }) feedbackCount!: number;
  @Prop({ type: Number, min: 0, default: 0 }) positiveFeedbackCount!: number;
  @Prop({ type: Number, min: 0, max: 1, default: 0.5 }) feedbackScore!: number;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) createdBy!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) updatedBy!: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
export const DirectoryEntrySchema = SchemaFactory.createForClass(DirectoryEntryRecord);
DirectoryEntrySchema.index({ slug: 1 }, { unique: true, name: 'uniq_directory_slug' });
DirectoryEntrySchema.index({ type: 1, status: 1, isActive: 1, priority: -1, feedbackScore: -1 }, { name: 'directory_public_ranking' });
DirectoryEntrySchema.index({ provinceCode: 1, cityCode: 1, status: 1 }, { name: 'directory_geography' });
DirectoryEntrySchema.index({ tagIds: 1, status: 1 }, { name: 'directory_tags' });
DirectoryEntrySchema.index({ sourceOrganizationId: 1 }, { sparse: true, name: 'directory_source_organization' });
