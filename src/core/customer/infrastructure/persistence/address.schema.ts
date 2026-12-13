import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose'; import { Schema as MongoSchema, Types } from 'mongoose';

@Schema({ _id: false, versionKey: false })
export class AddressLocationRecord {
 @Prop({ type: String, required: true, enum: ['Point'] }) type!: 'Point';
 @Prop({ type: [Number], required: true, validate: { validator: (value: number[]) => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && value[0] >= -180 && value[0] <= 180 && value[1] >= -90 && value[1] <= 90, message: 'GeoJSON Point coordinates must be [longitude, latitude] within valid geographic ranges.' } }) coordinates!: [number, number];
}
export const AddressLocationSchema = SchemaFactory.createForClass(AddressLocationRecord);

@Schema({collection:'addresses',timestamps:true,versionKey:false,strict:'throw'})
export class AddressRecord {
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) customerId!:Types.ObjectId;
 @Prop({required:true,trim:true,maxlength:80}) title!:string;
 @Prop({required:true,enum:['home','work','farm','garden','warehouse','shop','factory','other']}) type!:string;
 @Prop({trim:true,maxlength:10}) provinceCode?:string; @Prop({trim:true,maxlength:10}) cityCode?:string;
 @Prop({trim:true,maxlength:80}) province?:string; @Prop({trim:true,maxlength:80}) county?:string; @Prop({trim:true,maxlength:80}) city?:string; @Prop({trim:true,maxlength:80}) village?:string;
 @Prop({trim:true,maxlength:120}) district?:string; @Prop({trim:true,maxlength:160}) street?:string; @Prop({trim:true,maxlength:160}) alley?:string; @Prop({trim:true,maxlength:30}) plaque?:string; @Prop({trim:true,maxlength:30}) unit?:string; @Prop({trim:true,maxlength:20}) postalCode?:string;
 @Prop({required:true,trim:true,maxlength:1000}) fullAddress!:string;
 @Prop({ type: AddressLocationSchema, required: true }) location!: AddressLocationRecord;
 @Prop({trim:true,maxlength:100}) recipientName?:string; @Prop({trim:true,maxlength:20}) recipientMobile?:string; @Prop({trim:true,maxlength:500}) deliveryInstructions?:string;
 @Prop({type:Boolean,default:false}) isDefault!:boolean; @Prop({type:Boolean,default:true}) isActive!:boolean; @Prop({type:Date,default:null}) deletedAt?:Date|null;
 createdAt!:Date;updatedAt!:Date;
}
export const AddressSchema=SchemaFactory.createForClass(AddressRecord);
AddressSchema.index({location:'2dsphere'}); AddressSchema.index({customerId:1},{unique:true,partialFilterExpression:{isDefault:true,isActive:true,deletedAt:null},name:'one_active_default_address_per_customer'}); AddressSchema.index({customerId:1,isActive:1,createdAt:-1});
