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
  @Prop({ required: true, trim: true, lowercase: true, unique: true, index: true })
  email: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({
    type: [String],
    enum: Object.values(PlatformRole),
    default: [PlatformRole.PLATFORM_ADMIN],
    required: true,
  })
  roles: PlatformRole[];

  @Prop({ type: Boolean, default: true, required: true })
  isActive: boolean;

  createdAt: Date;
}
export const PlatformUserSchema = SchemaFactory.createForClass(PlatformUserRecord);
