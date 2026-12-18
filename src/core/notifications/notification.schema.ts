import { Schema } from 'mongoose';

// Deterministic string IDs make retries and concurrent projector instances idempotent.
export const NotificationSchema = new Schema({
  _id: { type: String, required: true },
  audience: { type: String, required: true },
  kind: { type: String, required: true },
  target: { type: String, required: true },
  reference: { type: String, required: true },
  summary: { type: String, maxlength: 240 },
  occurredAt: { type: Date, required: true },
  readBy: { type: [String], default: [] },
}, { collection: 'notifications', timestamps: true, versionKey: false, strict: 'throw' });
NotificationSchema.index({ audience: 1, occurredAt: -1, _id: -1 });

export const NotificationPreferenceSchema = new Schema({
  _id: { type: String, required: true },
  sms: { type: Boolean, default: false },
  push: { type: Boolean, default: false },
  social: { type: Boolean, default: false },
}, { collection: 'notification_preferences', timestamps: true, versionKey: false, strict: 'throw' });

export const NotificationActivationSchema = new Schema({
  _id: { type: String, required: true },
  since: { type: Date, required: true },
}, { collection: 'notification_activation', versionKey: false, strict: 'throw' });
