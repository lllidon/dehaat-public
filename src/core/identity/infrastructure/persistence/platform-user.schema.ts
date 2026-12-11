import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { PlatformRole } from '../../domain/platform-role';

export type PlatformUserDocument = HydratedDocument<PlatformUserRecord>;

@Schema({
  collection: 'platform_users',
  timestamps: true,
  versionKey: false,
})
export class PlatformUserRecord {
  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @Prop({ trim: true, maxlength: 80 }) firstName?: string;
  @Prop({ trim: true, maxlength: 80 }) lastName?: string;
  @Prop({ trim: true, match: /^\+?[1-9]\d{7,14}$/ }) phone?: string;
  @Prop({ trim: true, lowercase: true, maxlength: 32, match: /^[a-z][a-z0-9._-]{2,31}$/ })
  username?: string;
  @Prop({ type: Date, default: null }) emailVerifiedAt?: Date | null;
  @Prop({ type: Date, default: null }) phoneVerifiedAt?: Date | null;
  @Prop({ type: Date, default: null }) lastLoginAt?: Date | null;
  @Prop({ type: Date, default: null }) passwordChangedAt?: Date | null;

  @Prop({ type: [String], default: [] }) access!: string[];
  @Prop({ type: { displayName: String, avatarUrl: String, locale: String }, _id: false, default: {} }) profile!: { displayName?: string; avatarUrl?: string; locale?: string };

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({
    type: [String],
    enum: Object.values(PlatformRole),
    default: [],
    required: true,
  })
  roles: PlatformRole[];

  @Prop({ type: Boolean, default: true, required: true })
  isActive: boolean;

  createdAt: Date;
}
export const PlatformUserSchema = SchemaFactory.createForClass(PlatformUserRecord);
PlatformUserSchema.index({ email: 1 }, { unique: true, name: 'uniq_platform_user_email' });
PlatformUserSchema.index({ phone: 1 }, { unique: true, sparse: true, name: 'uniq_platform_user_phone' });
PlatformUserSchema.index({ username: 1 }, { unique: true, sparse: true, name: 'uniq_platform_user_username' });
PlatformUserSchema.index({ isActive: 1, createdAt: -1 }, { name: 'platform_user_active_created' });
