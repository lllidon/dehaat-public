import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';

export function fiscalDate(value: unknown): string {
  const s=String(value??'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s+'T00:00:00Z'))||
      new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)
    throw new BadRequestException('تاریخ معتبر وارد کنید.');
  return s;
}
export function tehranDay(date: Date): string {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const part=(type:string)=>parts.find(p=>p.type===type)?.value;
  return part('year')+'-'+part('month')+'-'+part('day');
}
@Injectable()
export class FiscalYearService {
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  async list(r:TenantRequest) {
    return this.db(r).collection<any>('fiscal_years').find().sort({startDate:-1}).toArray();
  }
  async locked<T>(r:TenantRequest,work:()=>Promise<T>):Promise<T> {
    const locks=this.db(r).collection<any>('finance_locks'),token=randomUUID(),now=new Date();
    try { await locks.insertOne({_id:'fiscal-year',token,expiresAt:new Date(+now+30000)}); }
    catch(e:any) {
      if(e?.code!==11000)throw e;
      const acquired=await locks.findOneAndUpdate({_id:'fiscal-year',expiresAt:{$lt:now}},
        {$set:{token,expiresAt:new Date(+now+30000)}},{returnDocument:'after'});
      if(!acquired)throw new ConflictException('عملیات مالی دیگری در حال انجام است؛ دوباره تلاش کنید.');
    }
    try{return await work();}finally{await locks.deleteOne({_id:'fiscal-year',token});}
  }
  async create(r:TenantRequest,input:any) {
    const startDate=fiscalDate(input.startDate),endDate=fiscalDate(input.endDate),name=String(input.name||'').trim();
    if(!name||name.length>120||startDate>endDate)throw new BadRequestException('نام و بازه سال مالی معتبر نیست.');
    return this.locked(r,async()=>{
      const c=this.db(r).collection<any>('fiscal_years');
      if(await c.findOne({startDate:{$lte:endDate},endDate:{$gte:startDate}}))
        throw new ConflictException('بازه با سال مالی دیگری هم‌پوشانی دارد.');
      const doc={_id:new Types.ObjectId(),name,startDate,endDate,status:'open',isCurrent:!!input.isCurrent,
        createdAt:new Date(),createdBy:r.actor.id};
      if(doc.isCurrent)await c.updateMany({isCurrent:true},{$set:{isCurrent:false}});
      await c.insertOne(doc);
      return doc;
    });
  }
  async change(r:TenantRequest,id:string,action:'current'|'close'|'reopen') {
    if(!/^[a-f0-9]{24}$/i.test(id))throw new BadRequestException('شناسه معتبر نیست.');
    return this.locked(r,async()=>{
      const c=this.db(r).collection<any>('fiscal_years'),_id=new Types.ObjectId(id),doc=await c.findOne({_id});
      if(!doc)throw new NotFoundException('سال مالی پیدا نشد.');
      if(action==='current'){
        if(doc.status!=='open')throw new ConflictException('سال بسته نمی‌تواند جاری باشد.');
        await c.updateMany({isCurrent:true},{$set:{isCurrent:false}});
        await c.updateOne({_id},{$set:{isCurrent:true}});
      }else if(action==='close'){
        await c.updateOne({_id},{$set:{status:'closed',isCurrent:false,closedAt:new Date(),closedBy:r.actor.id}});
      }else{
        await c.updateOne({_id},{$set:{status:'open',reopenedAt:new Date(),reopenedBy:r.actor.id}});
      }
      return c.findOne({_id});
    });
  }
  async assertOpen(r:TenantRequest,date=new Date()) {
    const c=this.db(r).collection<any>('fiscal_years'),day=tehranDay(date);
    const year=await c.findOne({startDate:{$lte:day},endDate:{$gte:day}});
    if(!year && await c.countDocuments())throw new ConflictException('برای تاریخ سند سال مالی تعریف نشده است.');
    if(year?.status==='closed')throw new ConflictException('سال مالی این سند بسته است.');
  }
  async withPosting<T>(r:TenantRequest,date:Date,work:()=>Promise<T>):Promise<T> {
    return this.locked(r,async()=>{await this.assertOpen(r,date);return work();});
  }
}
