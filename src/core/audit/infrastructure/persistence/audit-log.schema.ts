import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ collection: 'audit_logs', versionKey: false, strict: 'throw' })
export class AuditLogRecord {
  @Prop({ required: true, enum: ['user', 'service', 'system'] }) actorType!: string;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) actorId?: Types.ObjectId | null;
  @Prop({ required: true, trim: true, maxlength: 120 }) action!: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) resourceType!: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) resourceId!: string;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null }) organizationId?: Types.ObjectId | null;
  @Prop({ trim: true, maxlength: 100 }) tenantKey?: string;
  @Prop({ trim: true, maxlength: 120 }) requestId?: string;
  @Prop({ trim: true, maxlength: 120 }) correlationId?: string;
  @Prop({ trim: true, maxlength: 64 }) ipAddress?: string;
  @Prop({ trim: true, maxlength: 500 }) userAgent?: string;
  @Prop({ type: MongoSchema.Types.Mixed, default: null }) changes?: Record<string, unknown> | null;
  @Prop({ type: MongoSchema.Types.Mixed, default: null }) metadata?: Record<string, unknown> | null;
  @Prop({ type: Date, required: true, default: Date.now, immutable: true }) occurredAt!: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLogRecord);
AuditLogSchema.index({ occurredAt: -1 }, { name: 'audit_occurred_at' });
AuditLogSchema.index({ actorType: 1, actorId: 1, occurredAt: -1 }, { name: 'audit_actor_time' });
AuditLogSchema.index({ resourceType: 1, resourceId: 1, occurredAt: -1 }, { name: 'audit_resource_time' });
AuditLogSchema.index({ organizationId: 1, occurredAt: -1 }, { name: 'audit_organization_time' });
AuditLogSchema.index({ correlationId: 1 }, { sparse: true, name: 'audit_correlation' });
