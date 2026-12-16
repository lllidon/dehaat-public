import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { normalizeStoredMediaReference } from '../../../../platform/media/media-reference';

export const MEDIA_CATEGORIES = ['product', 'customer', 'business', 'category', 'brand', 'homepage'] as const;
export type MediaCategory = typeof MEDIA_CATEGORIES[number];

@Schema({ collection: 'media_files', timestamps: true, versionKey: false, strict: 'throw' })
export class MediaFileRecord {
  @Prop({ required: true, type: String, enum: MEDIA_CATEGORIES, index: true })
  category!: MediaCategory;

  @Prop({ required: true, trim: true, maxlength: 180 })
  fileName!: string;

  @Prop({ required: true, trim: true, maxlength: 300 })
  originalName!: string;

  @Prop({ required: true, trim: true, maxlength: 500 })
  relativePath!: string;

  @Prop({ type: String, default: null, maxlength: 2048, set: normalizeStoredMediaReference })
  publicUrl!: string | null;

  @Prop({ required: true, trim: true, maxlength: 80 })
  mimeType!: string;

  @Prop({ required: true, type: Number, min: 1, max: 5242880 })
  size!: number;

  @Prop({ required: true, trim: true, match: /^[a-f0-9]{64}$/ })
  sha256!: string;

  @Prop({ type: Boolean, default: false, index: true })
  isPublic!: boolean;

  @Prop({ required: true, type: MongoSchema.Types.ObjectId })
  uploadedBy!: Types.ObjectId;

  createdAt!: Date;
  updatedAt!: Date;
}
export const MediaFileSchema = SchemaFactory.createForClass(MediaFileRecord);
MediaFileSchema.index({ category: 1, createdAt: -1 }, { name: 'media_category_created' });
MediaFileSchema.index({ relativePath: 1 }, { unique: true, name: 'uniq_media_relative_path' });
