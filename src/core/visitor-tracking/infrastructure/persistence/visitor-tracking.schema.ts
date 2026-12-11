import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

const retentionMilliseconds = 183 * 24 * 60 * 60 * 1000;

@Schema({ collection: 'visitor_sessions', timestamps: true, versionKey: false, strict: 'throw' })
export class VisitorSessionRecord {
  @Prop({ required: true, trim: true, lowercase: true, match: /^[0-9a-f-]{36}$/i }) visitorId!: string;
  @Prop({ required: true, trim: true, lowercase: true, match: /^[0-9a-f-]{36}$/i }) sessionId!: string;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) userId?: Types.ObjectId | null;
  @Prop({ type: Date, required: true, default: Date.now }) startedAt!: Date;
  @Prop({ type: Date, required: true, default: Date.now }) lastSeenAt!: Date;
  @Prop({ type: Date, default: null }) endedAt?: Date | null;
  @Prop({ trim: true, maxlength: 300, match: /^\/[^?#\s]{0,299}$/ }) entryPath?: string;
  @Prop({ trim: true, maxlength: 2048 }) referrer?: string;
  @Prop({ trim: true, maxlength: 40 }) deviceType?: string;
  @Prop({ trim: true, maxlength: 80 }) browser?: string;
  @Prop({ trim: true, maxlength: 80 }) operatingSystem?: string;
  @Prop({ trim: true, maxlength: 20 }) language?: string;
  @Prop({ trim: true, maxlength: 80 }) timezone?: string;
  @Prop({ trim: true, maxlength: 128, select: false }) ipHash?: string;
  @Prop({ trim: true, maxlength: 500, select: false }) userAgent?: string;
  @Prop({ type: String, enum: ['unknown', 'essential', 'analytics', 'all'], default: 'essential' })
  consentScope!: string;
  @Prop({ type: Date, required: true, default: () => new Date(Date.now() + retentionMilliseconds), immutable: true })
  expiresAt!: Date;
  createdAt: Date;
  updatedAt: Date;
}
export const VisitorSessionSchema = SchemaFactory.createForClass(VisitorSessionRecord);
VisitorSessionSchema.index({ visitorId: 1, sessionId: 1 }, { unique: true, name: 'uniq_visitor_session' });
VisitorSessionSchema.index({ visitorId: 1, lastSeenAt: -1 }, { name: 'visitor_last_seen' });
VisitorSessionSchema.index({ userId: 1, lastSeenAt: -1 }, { sparse: true, name: 'visitor_user_last_seen' });
VisitorSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'visitor_session_retention' });

@Schema({ collection: 'visitor_events', versionKey: false, strict: 'throw' })
export class VisitorEventRecord {
  @Prop({ required: true, trim: true, lowercase: true, match: /^[0-9a-f-]{36}$/i }) eventId!: string;
  @Prop({ required: true, trim: true, lowercase: true, match: /^[0-9a-f-]{36}$/i }) visitorId!: string;
  @Prop({ required: true, trim: true, lowercase: true, match: /^[0-9a-f-]{36}$/i }) sessionId!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80, match: /^[a-z][a-z0-9_]{1,79}$/ })
  eventName!: string;
  @Prop({ type: Date, required: true, default: Date.now }) occurredAt!: Date;
  @Prop({ trim: true, maxlength: 300, match: /^\/[^?#\s]{0,299}$/ }) pagePath?: string;
  @Prop({ type: Number, min: 0, max: 300000 }) durationMs?: number;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) userId?: Types.ObjectId | null;
  @Prop({ type: MongoSchema.Types.Mixed, default: {} }) properties!: Record<string, unknown>;
  @Prop({ type: Date, required: true, default: () => new Date(Date.now() + retentionMilliseconds), immutable: true })
  expiresAt!: Date;
}
export const VisitorEventSchema = SchemaFactory.createForClass(VisitorEventRecord);
VisitorEventSchema.index({ eventId: 1 }, { unique: true, name: 'uniq_visitor_event_id' });
VisitorEventSchema.index({ visitorId: 1, occurredAt: -1 }, { name: 'visitor_event_timeline' });
VisitorEventSchema.index({ sessionId: 1, occurredAt: -1 }, { name: 'session_event_timeline' });
VisitorEventSchema.index({ eventName: 1, occurredAt: -1 }, { name: 'event_name_timeline' });
VisitorEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'visitor_event_retention' });
