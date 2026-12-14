import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ collection: 'member_accounts', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class MemberAccountRecord {
  @Prop({ required: true, trim: true, maxlength: 160 }) name!: string;
  @Prop({ trim: true, lowercase: true, maxlength: 254 }) email?: string;
  @Prop({ trim: true, maxlength: 24 }) phone?: string;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true }) customerId?: Types.ObjectId | null;
  @Prop({ trim: true, lowercase: true, maxlength: 32, match: /^[a-z][a-z0-9._-]{2,31}$/ }) username?: string;
  @Prop({ required: true, select: false }) passwordHash!: string;
  @Prop({ type: String, enum: ['active', 'pending', 'suspended'], default: 'pending', index: true }) status!: string;
  @Prop({ type: Number, min: 0, default: 0 }) tokenVersion!: number;
  @Prop({ type: Date, default: null }) emailVerifiedAt?: Date | null;
  @Prop({ type: Date, default: null }) phoneVerifiedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) createdBy?: Types.ObjectId | null;
  @Prop({ type: Date, default: null }) lastLoginAt?: Date | null;
  @Prop({ type: Date, default: null }) passwordChangedAt?: Date | null;
}
export const MemberAccountSchema = SchemaFactory.createForClass(MemberAccountRecord);
MemberAccountSchema.index({ email: 1 }, { unique: true, sparse: true, name: 'uniq_member_email' });
MemberAccountSchema.index({ phone: 1 }, { unique: true, sparse: true, name: 'uniq_member_phone' });
MemberAccountSchema.index({ username: 1 }, { unique: true, sparse: true, name: 'uniq_member_username' });
MemberAccountSchema.index({ status: 1, createdAt: -1 }, { name: 'member_status_created' });

@Schema({ collection: 'member_authorization_codes', timestamps: true, versionKey: false, strict: 'throw' })
export class MemberAuthorizationCodeRecord {
  @Prop({ required: true, unique: true, select: false }) codeHash!: string;
  @Prop({ required: true, trim: true }) clientId!: string;
  @Prop({ required: true, trim: true }) audience!: string;
  @Prop({ required: true, trim: true }) redirectUri!: string;
  @Prop({ required: true, trim: true }) codeChallenge!: string;
  @Prop({ required: true, type: MongoSchema.Types.ObjectId, index: true }) memberId!: Types.ObjectId;
  @Prop({ required: true, trim: true }) scope!: string;
  @Prop({ required: true, type: Date, index: true }) expiresAt!: Date;
  @Prop({ type: Date, default: null }) consumedAt?: Date | null;
}
export const MemberAuthorizationCodeSchema = SchemaFactory.createForClass(MemberAuthorizationCodeRecord);
MemberAuthorizationCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });


@Schema({ collection: 'member_phone_otps', timestamps: true, versionKey: false, strict: 'throw' })
export class MemberPhoneOtpRecord {
  @Prop({ required: true, trim: true, index: true }) phone!: string;
  @Prop({ required: true, enum: ['register', 'login'], index: true }) purpose!: 'register' | 'login';
  @Prop({ required: true, select: false }) codeHash!: string;
  @Prop({ required: true, type: Date, index: true }) expiresAt!: Date;
  @Prop({ type: Date, default: null }) consumedAt?: Date | null;
  @Prop({ type: Number, min: 0, default: 0 }) attempts!: number;
  createdAt!: Date;
  updatedAt!: Date;
}
export const MemberPhoneOtpSchema = SchemaFactory.createForClass(MemberPhoneOtpRecord);
MemberPhoneOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
MemberPhoneOtpSchema.index({ phone: 1, purpose: 1, createdAt: -1 }, { name: 'member_phone_otp_cooldown' });

@Schema({ collection: 'capability_grants', timestamps: true, versionKey: false, strict: 'throw' })
export class CapabilityGrantRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) subjectId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true }) organizationId?: Types.ObjectId | null;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 120, match: /^[a-z][a-z0-9._-]{2,119}$/ }) capability!: string;
  @Prop({ required: true, enum: ['global', 'organization', 'resource'] }) scopeType!: string;
  @Prop({ trim: true, maxlength: 120 }) scopeId?: string;
  @Prop({ type: String, enum: ['active', 'revoked', 'expired'], default: 'active', index: true }) status!: string;
  @Prop({ type: Date, default: Date.now }) validFrom!: Date;
  @Prop({ type: Date, default: null }) validUntil?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) grantedBy!: Types.ObjectId;
  @Prop({ trim: true, maxlength: 1000 }) reason?: string;
  @Prop({ type: Date, default: null }) revokedAt?: Date | null;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) revokedBy?: Types.ObjectId | null;
}
export const CapabilityGrantSchema = SchemaFactory.createForClass(CapabilityGrantRecord);
CapabilityGrantSchema.index({ subjectId: 1, organizationId: 1, capability: 1, status: 1, validFrom: 1, validUntil: 1 }, { name: 'capability_grant_lookup' });
