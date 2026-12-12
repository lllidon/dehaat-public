import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ collection: 'zones', timestamps: true, versionKey: false, strict: 'throw' })
export class ZoneRecord {
  @Prop({ required: true, trim: true, uppercase: true, match: /^[A-Z0-9_-]{2,24}$/ })
  code!: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ required: true, trim: true, match: /^\d{1,10}$/ })
  provinceCode!: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  provinceName!: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'PlatformUserRecord', default: null })
  managerUserId?: Types.ObjectId | null;

  @Prop({ trim: true, maxlength: 1000 })
  description?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  createdBy!: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  updatedBy!: Types.ObjectId;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;
}
export const ZoneSchema = SchemaFactory.createForClass(ZoneRecord);
ZoneSchema.index({ code: 1 }, { unique: true, name: 'uniq_zone_code' });
ZoneSchema.index({ provinceCode: 1 }, { unique: true, name: 'uniq_zone_per_province' });
ZoneSchema.index({ isActive: 1, name: 1 }, { name: 'zone_active_name' });

@Schema({ collection: 'branches', timestamps: true, versionKey: false, strict: 'throw' })
export class BranchRecord {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true })
  zoneId!: Types.ObjectId;

  @Prop({ required: true, trim: true, uppercase: true, match: /^[A-Z0-9_-]{2,24}$/ })
  code!: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ trim: true, match: /^\d{1,10}$/ })
  cityCode?: string;

  @Prop({ trim: true, maxlength: 100 })
  cityName?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'PlatformUserRecord', default: null })
  managerUserId?: Types.ObjectId | null;

  @Prop({ trim: true, match: /^\+?[1-9]\d{7,14}$/ })
  phone?: string;

  @Prop({ trim: true, maxlength: 500 })
  address?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  createdBy!: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, required: true })
  updatedBy!: Types.ObjectId;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;
}
export const BranchSchema = SchemaFactory.createForClass(BranchRecord);
BranchSchema.index({ code: 1 }, { unique: true, name: 'uniq_branch_code' });
BranchSchema.index({ zoneId: 1, isActive: 1, name: 1 }, { name: 'branch_zone_active_name' });
BranchSchema.index({ zoneId: 1, cityCode: 1 }, { name: 'branch_zone_city' });
