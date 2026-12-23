import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';
import { InventoryService } from '../inventory/inventory.service';

function oid(value:unknown) {
  const s=String(value||'');
  if(!/^[a-f0-9]{24}$/i.test(s))throw new BadRequestException('شناسه معتبر نیست.');
  return new Types.ObjectId(s);
}
function quantity(value:unknown) {
  if(value===null||value===undefined||value==='')throw new BadRequestException('مقدار لازم است.');
  const n=Number(value);
  if(!Number.isFinite(n)||n<0||n>1e9||Math.abs(n*1e6-Math.round(n*1e6))>0.001)
    throw new BadRequestException('مقدار باید نامنفی و حداکثر شش رقم اعشار باشد.');
  return n;
}
const round=(n:number)=>Math.round(n*1e6)/1e6;

@Injectable()
export class InventoryControlService {
  constructor(private readonly inventory:InventoryService) {}
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  private async refs(r:TenantRequest,productId:string,warehouseId:string) {
    const db=this.db(r);
    const [product,warehouse]=await Promise.all([
      db.collection<any>('business_products').findOne({_id:oid(productId),isActive:true,archivedAt:null}),
      db.collection<any>('warehouses').findOne({_id:oid(warehouseId),isActive:true,archivedAt:null})]);
    if(!product||!warehouse)throw new NotFoundException('کالا یا انبار فعال پیدا نشد.');
    return {product,warehouse};
  }
  async setAlert(r:TenantRequest,input:any) {
    const {product,warehouse}=await this.refs(r,input.productId,input.warehouseId);
    const minimum=quantity(input.minimum), critical=quantity(input.critical??0);
    if(critical>minimum)throw new BadRequestException('حد بحرانی نمی‌تواند از حد هشدار بیشتر باشد.');
    const c=this.db(r).collection<any>('inventory_alert_rules');
    await c.createIndex({productId:1,warehouseId:1},{unique:true});
    return c.findOneAndUpdate({productId:product._id,warehouseId:warehouse._id},
      {$set:{minimum,critical,isActive:input.isActive!==false,updatedAt:new Date(),updatedBy:r.actor.id},
       $setOnInsert:{productId:product._id,warehouseId:warehouse._id,createdAt:new Date()}},
      {upsert:true,returnDocument:'after'});
  }
  async alerts(r:TenantRequest) {
    const db=this.db(r);
    const rules=await db.collection<any>('inventory_alert_rules').find().toArray();
    const balances=await db.collection<any>('inventory_balances').find({productId:{$in:rules.map(x=>x.productId)}}).toArray();
    const [products,warehouses]=await Promise.all([
      db.collection<any>('business_products').find({_id:{$in:rules.map(x=>x.productId)}},{projection:{name:1,sku:1,baseUnitCode:1}}).toArray(),
      db.collection<any>('warehouses').find({_id:{$in:rules.map(x=>x.warehouseId)}},{projection:{name:1}}).toArray()]);
    const pm=new Map(products.map(x=>[String(x._id),x])),wm=new Map(warehouses.map(x=>[String(x._id),x]));
    const bm=new Map(balances.map(x=>[String(x.productId)+':'+String(x.warehouseId),x]));
    return rules.map(rule=>{
      const b=bm.get(String(rule.productId)+':'+String(rule.warehouseId)),p=pm.get(String(rule.productId));
      const available=round(Number(b?.quantityBase||0)-Number(b?.reservedQuantityBase||0));
      const level=!rule.isActive?'disabled':available<=rule.critical?'critical':available<=rule.minimum?'low':'ok';
      return {...rule,productName:p?.name||'—',sku:p?.sku,unit:p?.baseUnitCode,warehouseName:wm.get(String(rule.warehouseId))?.name||'—',available,level};
    }).sort((a,b)=>['critical','low','ok','disabled'].indexOf(a.level)-['critical','low','ok','disabled'].indexOf(b.level));
  }
  private async snapshot(r:TenantRequest,productId:string,warehouseId:string) {
    const {product}=await this.refs(r,productId,warehouseId);
    const b=await this.db(r).collection<any>('inventory_balances').findOne({productId:oid(productId),warehouseId:oid(warehouseId)});
    return {productId:oid(productId),name:product.name,sku:product.sku,unit:product.baseUnitCode,
      expected:Number(b?.quantityBase||0),version:Number(b?.version||0),costMinor:Number(b?.averageCostMinor||0),
      counted:null,applied:false};
  }
  async createCount(r:TenantRequest,input:any) {
    const warehouseId=oid(input.warehouseId), db=this.db(r);
    const warehouse=await db.collection<any>('warehouses').findOne({_id:warehouseId,isActive:true,archivedAt:null});
    if(!warehouse)throw new NotFoundException('انبار فعال پیدا نشد.');
    const existing=await db.collection<any>('inventory_balances').find({warehouseId}).toArray();
    const requested=(Array.isArray(input.productIds)?input.productIds:[]).map((v:unknown)=>String(v));
    const ids=[...new Set<string>([...existing.map(x=>String(x.productId)),...requested])];
    const products=await db.collection<any>('business_products').find({_id:{$in:ids.map(oid)},isActive:true,archivedAt:null}).toArray();
    const active=new Set(products.map(p=>String(p._id)));
    if(requested.some((id:string)=>!active.has(id)))throw new NotFoundException('کالای انتخاب‌شده فعال نیست.');
    const included=ids.filter(id=>active.has(id));
    if(!included.length||included.length>1000)throw new BadRequestException('انبارگردانی باید بین ۱ تا ۱۰۰۰ قلم فعال داشته باشد.');
    const bm=new Map(existing.map(b=>[String(b.productId),b]));
    const lines=products.map(p=>{const b=bm.get(String(p._id));return {productId:p._id,name:p.name,sku:p.sku,unit:p.baseUnitCode,
      expected:Number(b?.quantityBase||0),version:Number(b?.version||0),costMinor:Number(b?.averageCostMinor||0),counted:null,applied:false};});
    const doc={_id:new Types.ObjectId(),warehouseId,warehouseName:warehouse.name,title:String(input.title||'انبارگردانی').trim().slice(0,120),
      status:'counting',lines,createdAt:new Date(),createdBy:r.actor.id,revision:0,lockUntil:null};
    await db.collection<any>('inventory_counts').insertOne(doc);
    return doc;
  }
  async listCounts(r:TenantRequest,page=1,limit=20) {
    const p=Math.max(1,Math.floor(page)||1),n=Math.min(100,Math.max(1,Math.floor(limit)||20));
    const c=this.db(r).collection<any>('inventory_counts');
    const [items,total]=await Promise.all([c.find({},{projection:{lines:0}}).sort({createdAt:-1}).skip((p-1)*n).limit(n).toArray(),c.countDocuments()]);
    return {items,total,page:p,limit:n};
  }
  async getCount(r:TenantRequest,id:string) {
    const doc=await this.db(r).collection<any>('inventory_counts').findOne({_id:oid(id)});
    if(!doc)throw new NotFoundException('انبارگردانی پیدا نشد.');
    return doc;
  }
  async editLine(r:TenantRequest,id:string,productId:string,input:any) {
    const c=this.db(r).collection<any>('inventory_counts'),doc=await this.getCount(r,id);
    const row=doc.lines.find((x:any)=>String(x.productId)===productId);
    if(!row||row.applied)throw new ConflictException('قلم قابل ویرایش نیست.');
    const key='stocktake:'+id+':'+productId;
    if(await this.db(r).collection<any>('inventory_movements').findOne({idempotencyKey:key}))
      throw new ConflictException('گردش این قلم قبلاً ثبت شده است.');
    let update:any;
    if(input.rebase===true) {
      const fresh=await this.snapshot(r,productId,String(doc.warehouseId));
      update={expected:fresh.expected,version:fresh.version,costMinor:fresh.costMinor,counted:null};
    } else {
      const counted=quantity(input.counted);
      const cost=input.costMinor==null||input.costMinor===''?row.costMinor:Number(input.costMinor);
      if(!Number.isSafeInteger(cost)||cost<0)throw new BadRequestException('بهای واحد معتبر نیست.');
      update={counted,costMinor:cost};
    }
    const set=Object.fromEntries(Object.entries(update).map(([k,v])=>['lines.$.'+k,v]));
    const result=await c.updateOne({_id:doc._id,status:'counting',revision:doc.revision,
      lines:{$elemMatch:{productId:oid(productId),applied:false}}},{$set:set,$inc:{revision:1}});
    if(!result.modifiedCount)throw new ConflictException('انبارگردانی تغییر کرده است؛ تازه‌سازی کنید.');
    return this.getCount(r,id);
  }
  async addLine(r:TenantRequest,id:string,productId:string) {
    const c=this.db(r).collection<any>('inventory_counts'),doc=await this.getCount(r,id);
    if(doc.lines.length>=1000||doc.lines.some((x:any)=>String(x.productId)===productId))throw new ConflictException('قلم تکراری یا ظرفیت تکمیل است.');
    const row=await this.snapshot(r,productId,String(doc.warehouseId));
    const result=await c.updateOne({_id:doc._id,status:'counting',revision:doc.revision},{$push:{lines:row} as any,$inc:{revision:1}});
    if(!result.modifiedCount)throw new ConflictException('انبارگردانی تغییر کرده است.');
    return this.getCount(r,id);
  }
  async finalize(r:TenantRequest,id:string) {
    const c=this.db(r).collection<any>('inventory_counts'), token=randomUUID(), now=new Date();
    const doc=await c.findOneAndUpdate({_id:oid(id),status:'counting',lockUntil:null},
      {$set:{status:'posting',lockToken:token,lockUntil:new Date(+now+120000)},$inc:{revision:1}},{returnDocument:'after'});
    if(!doc) {
      const current=await this.getCount(r,id);
      if(current.status==='completed')return current;
      if(current.status==='posting'&&new Date(current.lockUntil).getTime()<=Date.now())
        await c.updateOne({_id:current._id,status:'posting',lockUntil:current.lockUntil},{$set:{status:'counting',lockUntil:null},$unset:{lockToken:''}});
      throw new ConflictException('انبارگردانی در حال ثبت است؛ دوباره تلاش کنید.');
    }
    try {
      if(doc.lines.some((x:any)=>!x.applied&&x.counted==null))throw new BadRequestException('شمارش همه اقلام لازم است.');
      for(const row of doc.lines) {
        if(row.applied)continue;
        const renewed=await c.updateOne({_id:doc._id,lockToken:token},{$set:{lockUntil:new Date(Date.now()+120000)}});
        if(!renewed.modifiedCount)throw new ConflictException('قفل انبارگردانی از دست رفت.');
        const delta=round(Number(row.counted)-Number(row.expected));
        if(delta) {
          if(delta>0&&row.costMinor<=0)throw new BadRequestException('برای مازاد بدون بها، بهای واحد را وارد کنید.');
          await this.inventory.postMovement(r,{productId:String(row.productId),warehouseId:String(doc.warehouseId),
            type:'adjustment',quantityDeltaBase:delta,unitCostMinor:delta>0?row.costMinor:0,
            idempotencyKey:'stocktake:'+id+':'+String(row.productId),referenceType:'stocktake',referenceId:id,
            reason:'اختلاف انبارگردانی '+doc.title,actorId:r.actor.id,localOnly:true,expectedVersion:row.version});
        } else {
          const b=await this.db(r).collection<any>('inventory_balances').findOne({productId:row.productId,warehouseId:doc.warehouseId});
          if(Number(b?.version||0)!==row.version)throw new ConflictException('موجودی تغییر کرده است؛ قلم را دوباره شمارش کنید.');
        }
        await c.updateOne({_id:doc._id,lockToken:token,'lines.productId':row.productId},{$set:{'lines.$.applied':true}});
      }
      await c.updateOne({_id:doc._id,lockToken:token},{$set:{status:'completed',completedAt:new Date(),completedBy:r.actor.id,lockUntil:null},$unset:{lockToken:''},$inc:{revision:1}});
      return this.getCount(r,id);
    } catch(e) {
      await c.updateOne({_id:doc._id,lockToken:token},{$set:{status:'counting',lockUntil:null},$unset:{lockToken:''},$inc:{revision:1}});
      throw e;
    }
  }
}
