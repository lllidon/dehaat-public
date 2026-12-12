import {Prop,Schema,SchemaFactory} from '@nestjs/mongoose';import {Schema as MongoSchema,Types} from 'mongoose';
@Schema({collection:'roles',timestamps:true,versionKey:false,strict:'throw'}) export class RoleRecord{@Prop({required:true,trim:true,lowercase:true,match:/^[a-z][a-z0-9._-]{1,63}$/})code!:string;@Prop({required:true,trim:true,maxlength:100})name!:string;@Prop({trim:true,maxlength:500})description?:string;@Prop({type:Boolean,default:false})isSystem!:boolean;@Prop({type:Boolean,default:true})isActive!:boolean;@Prop({type:Boolean,default:true})requiresApproval!:boolean;@Prop({type:[String],default:['self']})allowedScopeTypes!:string[];}
export const RoleSchema=SchemaFactory.createForClass(RoleRecord);RoleSchema.index({code:1},{unique:true});
@Schema({collection:'permissions',timestamps:true,versionKey:false,strict:'throw'})export class PermissionRecord{@Prop({required:true,trim:true,lowercase:true,match:/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/})code!:string;@Prop({required:true,trim:true,maxlength:120})name!:string;@Prop({trim:true,maxlength:500})description?:string;@Prop({type:Boolean,default:true})isActive!:boolean;}
export const PermissionSchema=SchemaFactory.createForClass(PermissionRecord);PermissionSchema.index({code:1},{unique:true});
@Schema({collection:'role_permissions',timestamps:true,versionKey:false,strict:'throw'})export class RolePermissionRecord{@Prop({type:MongoSchema.Types.ObjectId,required:true})roleId!:Types.ObjectId;@Prop({type:MongoSchema.Types.ObjectId,required:true})permissionId!:Types.ObjectId;}
export const RolePermissionSchema=SchemaFactory.createForClass(RolePermissionRecord);RolePermissionSchema.index({roleId:1,permissionId:1},{unique:true});
@Schema({collection:'customer_roles',timestamps:true,versionKey:false,strict:'throw'})export class CustomerRoleRecord{@Prop({type:MongoSchema.Types.ObjectId,required:true,index:true})customerId!:Types.ObjectId;@Prop({type:MongoSchema.Types.ObjectId,required:true})roleId!:Types.ObjectId;@Prop({required:true,enum:['global','self','business','province','county','city','village','resource']})scopeType!:string;@Prop({type:MongoSchema.Types.ObjectId,default:null})scopeId?:Types.ObjectId|null;@Prop({required:true,enum:['pending','active','rejected','revoked','expired'],default:'pending'})status!:string;@Prop({type:MongoSchema.Types.ObjectId,default:null})assignedBy?:Types.ObjectId|null;@Prop({type:MongoSchema.Types.ObjectId,default:null})approvedBy?:Types.ObjectId|null;@Prop({type:Date,default:null})approvedAt?:Date|null;@Prop({type:Date,default:null})validFrom?:Date|null;@Prop({type:Date,default:null})validUntil?:Date|null;@Prop({type:Date,default:null})revokedAt?:Date|null;@Prop({trim:true,maxlength:500})revocationReason?:string;}
export const CustomerRoleSchema=SchemaFactory.createForClass(CustomerRoleRecord);CustomerRoleSchema.index({customerId:1,roleId:1,scopeType:1,scopeId:1},{unique:true});
@Schema({collection:'role_requests',timestamps:true,versionKey:false,strict:'throw'})export class RoleRequestRecord{@Prop({type:MongoSchema.Types.ObjectId,required:true,index:true})customerId!:Types.ObjectId;@Prop({type:MongoSchema.Types.ObjectId,required:true})roleId!:Types.ObjectId;@Prop({required:true,enum:['global','self','business','province','county','city','village','resource']})scopeType!:string;@Prop({type:MongoSchema.Types.ObjectId,default:null})scopeId?:Types.ObjectId|null;@Prop({type:String,enum:['pending','approved','rejected','cancelled'],default:'pending'})status!:string;@Prop({trim:true,maxlength:2000})applicantNote?:string;@Prop({type:MongoSchema.Types.ObjectId,default:null})reviewedBy?:Types.ObjectId|null;@Prop({type:Date,default:null})reviewedAt?:Date|null;@Prop({trim:true,maxlength:1000})reviewNote?:string;@Prop({type:String,trim:true,select:false})requestKey?:string;}
export const RoleRequestSchema=SchemaFactory.createForClass(RoleRequestRecord);RoleRequestSchema.index({customerId:1,status:1,createdAt:-1});RoleRequestSchema.index({requestKey:1},{unique:true,sparse:true,name:'uniq_role_request_key'});


@Schema({collection:'staff_assignments',timestamps:true,versionKey:false,strict:'throw'})
export class StaffAssignmentRecord {
  @Prop({type:MongoSchema.Types.ObjectId,required:true,ref:'PlatformUserRecord',index:true}) userId!:Types.ObjectId;
  @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) zoneId!:Types.ObjectId;
  @Prop({type:MongoSchema.Types.ObjectId,default:null,index:true}) branchId?:Types.ObjectId|null;
  @Prop({required:true,trim:true,lowercase:true,match:/^[a-z][a-z0-9._-]{1,63}$/}) roleCode!:string;
  @Prop({type:[String],default:[]}) permissions!:string[];
  @Prop({type:String,enum:['active','inactive'],default:'active',index:true}) status!:string;
  @Prop({type:MongoSchema.Types.ObjectId,default:null}) assignedBy?:Types.ObjectId|null;
  @Prop({type:Date,default:Date.now}) effectiveFrom!:Date;
  @Prop({type:Date,default:null}) effectiveUntil?:Date|null;
}
export const StaffAssignmentSchema=SchemaFactory.createForClass(StaffAssignmentRecord);
StaffAssignmentSchema.index({userId:1,status:1,effectiveFrom:1,effectiveUntil:1},{name:'staff_assignment_user_active'});
StaffAssignmentSchema.index({userId:1},{unique:true,partialFilterExpression:{status:'active'},name:'uniq_active_staff_assignment_per_user'});
StaffAssignmentSchema.index({zoneId:1,branchId:1,status:1,roleCode:1},{name:'staff_assignment_scope_role'});
