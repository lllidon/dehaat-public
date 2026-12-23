import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';
import { InventoryService } from '../inventory/inventory.service';
import { AccountingService } from '../accounting/accounting.service';
import { TreasuryService } from '../accounting/treasury.service';

const oid=(v:unknown)=>{if(!/^[a-f0-9]{24}$/i.test(String(v)))throw new BadRequestException('شناسه معتبر نیست.');return new Types.ObjectId(String(v));};
const quantity=(v:number)=>Math.round(v*1e6)/1e6;
const slice=(total:number,prev:number,next:number,whole:number)=>Math.round(total*next/whole)-Math.round(total*prev/whole);

@Injectable()
export class PurchaseReturnService {
  constructor(private inventory:InventoryService,private accounting:AccountingService,private treasury:TreasuryService){}
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  async list(r:TenantRequest){return this.db(r).collection<any>('purchase_returns').find().sort({_id:-1}).limit(100).toArray();}
  async eligible(r:TenantRequest){
    const posted=await this.db(r).collection<any>('journal_entries').find({sourceType:'purchase_invoice',sourceEvent:'received'},{projection:{sourceId:1}}).toArray();
    return this.db(r).collection<any>('purchase_invoices').find({_id:{$in:posted.filter(x=>Types.ObjectId.isValid(x.sourceId)).map(x=>oid(x.sourceId))},status:'received',currencyCode:'IRR'}).sort({_id:-1}).limit(200).toArray();
  }
  async create(r:TenantRequest,input:any){
    const invoiceId=String(oid(input?.invoiceId)),key=String(input?.key||''),reason=String(input?.reason||'').trim();
    if(!/^[a-zA-Z0-9_-]{16,80}$/.test(key)||!reason||reason.length>300||!Array.isArray(input.items)||!input.items.length||input.items.length>200)
      throw new BadRequestException('اطلاعات برگشت معتبر نیست.');
    const seen=new Set<string>();
    const items=input.items.map((x:any)=>{
      const lineId=String(oid(x.lineId)),q=Number(x.quantity);
      if(seen.has(lineId)||!Number.isFinite(q)||q<=0||q>1e9||Math.abs(quantity(q)-q)>1e-9)throw new BadRequestException('مقدار برگشت معتبر نیست.');
      seen.add(lineId);return {lineId,quantity:q};
    }).sort((a:any,b:any)=>a.lineId.localeCompare(b.lineId));
    const payload={invoiceId,reason,items},c=this.db(r).collection<any>('purchase_returns');
    await c.createIndex({key:1},{unique:true});
    let doc=await c.findOne({key});
    if(!doc){
      try{
        const fresh={_id:new Types.ObjectId(),key,payload,status:'pending',createdAt:new Date(),createdBy:r.actor.id};
        await c.insertOne(fresh);doc=fresh;
      }catch(e:any){if(e?.code!==11000)throw e;doc=await c.findOne({key});}
    }
    if(!doc||JSON.stringify(doc.payload)!==JSON.stringify(payload))throw new ConflictException('شناسه درخواست با اطلاعات متفاوت استفاده شده است.');
    return this.resume(r,String(doc._id));
  }
  async resume(r:TenantRequest,id:string){
    return this.treasury.locked(r,async()=>{
      const db=this.db(r),returns=db.collection<any>('purchase_returns'),invoices=db.collection<any>('purchase_invoices');
      const doc=await returns.findOne({_id:oid(id)});
      if(!doc)throw new NotFoundException('برگشت پیدا نشد.');
      if(doc.status==='completed')return doc;
      if(doc.status==='rejected')throw new ConflictException('Rejected request.');
      const invoiceId=oid(doc.payload.invoiceId);
      await invoices.updateOne({_id:invoiceId,status:'received',$or:[{returnLock:null},{returnLock:id}]},{$set:{returnLock:id}});
      const inv=await invoices.findOne({_id:invoiceId});
      if(!inv||inv.returnLock!==id||inv.currencyCode!=='IRR')throw new ConflictException('خرید ریالی دریافت‌شده در دسترس نیست یا برگشت دیگری در جریان است.');
      if(inv.returnAppliedIds?.includes(id)){
        await invoices.updateOne({_id:invoiceId,returnLock:id},{$unset:{returnLock:''}});
        await returns.updateOne({_id:doc._id},{$set:{status:'completed',completedAt:new Date()}});
        return returns.findOne({_id:doc._id});
      }
      let plan=doc.plan;
      if(!plan){
        try{
          const journal=await db.collection<any>('journal_entries').findOne({sourceType:'purchase_invoice',sourceId:String(invoiceId),sourceEvent:'received'});
          if(!journal)throw new ConflictException('سند مالی خرید هنوز ثبت نشده است.');
          await this.accounting.assertLocalPosting(r);
          const payable=(await this.treasury.payables(r)).find(x=>x.invoiceId===String(invoiceId));
          const lines=doc.payload.items.map((x:any)=>{
            const item=inv.items.find((i:any)=>String(i._id)===x.lineId);
            if(!item||!Number.isSafeInteger(item.lineTotalMinor)||item.lineTotalMinor<=0)throw new BadRequestException('ردیف خرید قیمت‌دار پیدا نشد.');
            const prev=Number(inv.returnedQuantities?.[x.lineId]||0),next=quantity(prev+x.quantity),whole=Number(item.quantity);
            if(next>whole+1e-7)throw new BadRequestException('مقدار برگشت از مانده خرید بیشتر است.');
            const base=slice(Math.round(Number(item.baseQuantity)*1e6),Math.round(prev*1e6),Math.round(next*1e6),Math.round(whole*1e6))/1e6;
            const amount=slice(Number(item.lineTotalMinor),prev,next,whole);
            if(base<=0||amount<=0)throw new BadRequestException('مقدار یا مبلغ برگشت بسیار کم است.');
            return {lineId:x.lineId,productId:String(item.productId),base,amount,next};
          });
          const total=lines.reduce((s:number,l:any)=>s+l.amount,0);
          if(!Number.isSafeInteger(total)||!payable||total>payable.amountMinor)throw new ConflictException('برگشت از بدهی باز بیشتر است؛ خرید تسویه‌شده نیازمند ثبت بازپرداخت جداگانه است.');
          plan={lines,total,supplierId:payable.supplierId,effectiveAt:new Date()};
          await returns.updateOne({_id:doc._id},{$set:{plan}});
        }catch(e){await returns.updateOne({_id:doc._id},{$set:{status:'rejected',rejectedAt:new Date()}});await invoices.updateOne({_id:invoiceId,returnLock:id},{$unset:{returnLock:''}});throw e;}
      }
      let value=0;
      for(const line of plan.lines){
        const m=await this.inventory.postMovement(r,{productId:line.productId,warehouseId:String(inv.warehouseId),type:'reversal',
          quantityDeltaBase:-line.base,unitCostMinor:0,idempotencyKey:'purchase-return:'+id+':'+line.lineId,
          referenceType:'purchase_return',referenceId:id,reason:doc.payload.reason,actorId:r.actor.id,localOnly:true});
        if(!m||Number(m.unitCostMinor)<=0)throw new ConflictException('بهای خروج معتبر نیست؛ برگشت در انتظار بررسی است.');
        value+=Math.round(line.base*Number(m.unitCostMinor));
      }
      if(!Number.isSafeInteger(value))throw new ConflictException('بهای خروج معتبر نیست.');
      const lines:any[]=[{accountCode:'2200',accountName:'حساب‌های پرداختنی',debitMinor:plan.total,creditMinor:0,supplierId:plan.supplierId},
        {accountCode:'1300',accountName:'موجودی کالا',debitMinor:0,creditMinor:value}];
      const variance=value-plan.total;
      if(variance)lines.push({accountCode:'5301',accountName:'اصلاح بهای موجودی',debitMinor:Math.max(0,variance),creditMinor:Math.max(0,-variance)});
      await this.treasury.ensureReturnValuationAccount(r);
      await this.accounting.insertBalancedJournal(r,{sourceType:'purchase_return',sourceId:String(invoiceId),sourceEvent:'return:'+id,
        description:'برگشت خرید '+inv.number+'، '+doc.payload.reason,currencyCode:'IRR',effectiveAt:plan.effectiveAt,localFiscalControl:true,lines});
      const set:any={};
      for(const l of plan.lines)set['returnedQuantities.'+l.lineId]=l.next;
      await invoices.updateOne({_id:invoiceId,returnLock:id},{$set:set,$addToSet:{returnAppliedIds:id},$unset:{returnLock:''}});
      await returns.updateOne({_id:doc._id},{$set:{status:'completed',completedAt:new Date(),inventoryValueMinor:value}});
      return returns.findOne({_id:doc._id});
    });
  }
}
