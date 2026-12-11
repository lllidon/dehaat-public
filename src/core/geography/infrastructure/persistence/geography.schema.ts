import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

abstract class GeographicEntry {
  @Prop({ required: true, trim: true, match: /^\d{1,10}$/ }) code!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) name!: string;
  @Prop({ type: Number, min: -90, max: 90, default: null }) latitude?: number | null;
  @Prop({ type: Number, min: -180, max: 180, default: null }) longitude?: number | null;
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
}

@Schema({ collection: 'provinces', versionKey: false, strict: 'throw' })
export class ProvinceRecord extends GeographicEntry {}

export const ProvinceSchema = SchemaFactory.createForClass(ProvinceRecord);
ProvinceSchema.index({ code: 1 }, { unique: true, name: 'uniq_province_code' });
ProvinceSchema.index({ name: 1 }, { name: 'province_name' });

@Schema({ collection: 'cities', versionKey: false, strict: 'throw' })
export class CityRecord extends GeographicEntry {
  @Prop({ required: true, trim: true, match: /^\d{1,10}$/ }) provinceCode!: string;
}

export const CitySchema = SchemaFactory.createForClass(CityRecord);
CitySchema.index({ code: 1 }, { unique: true, name: 'uniq_city_code' });
CitySchema.index({ provinceCode: 1, name: 1, code: 1 }, { name: 'city_province_name' });
