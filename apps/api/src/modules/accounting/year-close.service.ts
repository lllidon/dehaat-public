import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';
import { AccountingService } from './accounting.service';
import { FiscalYearService } from './fiscal-year.service';

@Injectable()
export class YearCloseService {
  constructor(private fiscal:FiscalYearService,private accounting:AccountingService){}
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  private id(id:string){if(!/^[a-f0-9]{24}$/i.test(id))throw new BadRequestException('شناسه معتبر نیست.');return new Types.ObjectId(id);}
  async close(r:TenantRequest,id:string){
    return this.fiscal.locked(r,async()=>{
      const db=this.db(r),years=db.collection<any>('fiscal_years'),_id=this.id(id),year=await years.findOne({_id});
      if(!year)throw new NotFoundException('سال مالی پیدا نشد.');
      if(year.status==='closed')return year;
      const revision=Number(year.closeRevision||1),event='close:'+revision;
      if(await years.countDocuments({endDate:{$lt:year.startDate},status:'open'}))
        throw new ConflictException('ابتدا سال‌های مالی پیشین را ببندید.');
      const journals=db.collection<any>('journal_entries');
      let entry=await journals.findOne({sourceType:'fiscal_close',sourceId:id,sourceEvent:event});
      if(!entry){
        const [accounts,rows]=await Promise.all([
          db.collection<any>('chart_of_accounts').find().toArray(),
          journals.aggregate([{$match:{currencyCode:'IRR',sourceType:{$nin:['fiscal_close','fiscal_reopen']},
            $expr:{$and:[{$gte:[{$dateToString:{format:'%Y-%m-%d',date:{$ifNull:['$effectiveAt','$createdAt']},timezone:'Asia/Tehran'}},year.startDate]},
              {$lte:[{$dateToString:{format:'%Y-%m-%d',date:{$ifNull:['$effectiveAt','$createdAt']},timezone:'Asia/Tehran'}},year.endDate]}]}}},
            {$unwind:'$lines'},{$group:{_id:'$lines.accountCode',d:{$sum:'$lines.debitMinor'},c:{$sum:'$lines.creditMinor'}}}]).toArray()
        ]);
        const [purchaseReturns,salesReturns,receiving,issuing,unposted,inventoryPending]=await Promise.all([
          db.collection<any>('purchase_returns').countDocuments({status:'pending'}),
          db.collection<any>('local_sales_returns').countDocuments({status:'pending'}),
          db.collection<any>('purchase_invoices').countDocuments({status:'receiving'}),
          db.collection<any>('invoices').countDocuments({status:'issuing','marketplaceSource.provider':{$exists:false}}),
          this.unpostedPurchases(db),
          db.collection('inventory_movements').aggregate([
            {$match:{financialPostingRequired:true,status:'applied'}},{$addFields:{sid:{$toString:'$_id'}}},
            {$lookup:{from:'journal_entries',let:{id:'$sid'},pipeline:[{$match:{$expr:{$and:[
              {$eq:['$sourceType','inventory_movement']},{$eq:['$sourceId','$$id']},{$eq:['$sourceEvent','posted']}
            ]}}}],as:'journal'}},{$match:{journal:{$size:0}}},{$limit:1}
          ]).toArray()
        ]);
        if(purchaseReturns||salesReturns||receiving||issuing||unposted||inventoryPending.length)
          throw new ConflictException('عملیات نیمه‌تمام یا خرید بدون سند را پیش از اختتام بررسی کنید.');
        const lines:any[]=[];let net=0;
        for(const row of rows){
          const account=accounts.find(a=>a.code===row._id);
          if(!account)throw new ConflictException('ماهیت برخی حساب‌ها مشخص نیست.');
          if(!['income','expense'].includes(account.type))continue;
          const balance=Number(row.d)-Number(row.c);
          if(!Number.isSafeInteger(balance))throw new ConflictException('مبلغ سند معتبر نیست.');
          if(!balance)continue;
          net+=balance;
          lines.push({accountCode:account.code,accountName:account.name,debitMinor:Math.max(0,-balance),creditMinor:Math.max(0,balance)});
        }
        if(!Number.isSafeInteger(net))throw new ConflictException('جمع سند معتبر نیست.');
        if(net){
          const chart=db.collection<any>('chart_of_accounts');
          await chart.updateOne({code:'3100'},{$setOnInsert:{code:'3100',name:'سود و زیان انباشته',type:'equity',isSystem:true,isActive:true,createdAt:new Date()}},{upsert:true});
          const equity=await chart.findOne({code:'3100',type:'equity',isActive:true,isSystem:true});
          if(!equity)throw new ConflictException('حساب سود و زیان انباشته نیازمند بررسی است.');
          lines.push({accountCode:'3100',accountName:equity.name,debitMinor:Math.max(0,net),creditMinor:Math.max(0,-net)});
        }
        if(lines.length)entry=await this.accounting.insertBalancedJournal(r,{sourceType:'fiscal_close',sourceId:id,sourceEvent:event,
          description:'اختتام حساب‌های درآمد و هزینه '+year.name,currencyCode:'IRR',effectiveAt:new Date(year.endDate+'T12:00:00+03:30'),lines});
      }
      await years.updateOne({_id},{$set:{status:'closed',isCurrent:false,closedAt:new Date(),closedBy:r.actor.id,closeJournalId:entry?String(entry._id):null,closeRevision:revision}});
      return years.findOne({_id});
    });
  }
  async reopen(r:TenantRequest,id:string){
    return this.fiscal.locked(r,async()=>{
      const db=this.db(r),years=db.collection<any>('fiscal_years'),_id=this.id(id),year=await years.findOne({_id});
      if(!year)throw new NotFoundException('سال مالی پیدا نشد.');
      if(year.status==='open')return year;
      if(await years.countDocuments({startDate:{$gt:year.endDate},status:'closed'}))
        throw new ConflictException('ابتدا سال‌های مالی بسته بعدی را باز کنید.');
      if(year.closeJournalId){
        const original=await db.collection<any>('journal_entries').findOne({_id:this.id(year.closeJournalId)});
        if(!original)throw new ConflictException('سند اختتام پیدا نشد.');
        await this.accounting.insertBalancedJournal(r,{sourceType:'fiscal_reopen',sourceId:id,sourceEvent:'reopen:'+(year.closeRevision||1),
          description:'برگشت اختتام '+year.name,currencyCode:'IRR',effectiveAt:original.effectiveAt,
          lines:original.lines.map((l:any)=>({...l,debitMinor:l.creditMinor,creditMinor:l.debitMinor}))});
      }
      await years.updateOne({_id},{$set:{status:'open',reopenedAt:new Date(),reopenedBy:r.actor.id,closeRevision:Number(year.closeRevision||0)+1}});
      return years.findOne({_id});
    });
  }
  private async unpostedPurchases(db:any){
    const [purchases,posted]=await Promise.all([
      db.collection('purchase_invoices').find({status:'received',currencyCode:'IRR'},{projection:{_id:1}}).toArray(),
      db.collection('journal_entries').find({sourceType:'purchase_invoice',sourceEvent:'received'},{projection:{sourceId:1}}).toArray()
    ]);
    const ids=new Set(posted.map((x:any)=>x.sourceId));
    return purchases.filter((x:any)=>!ids.has(String(x._id))).length;
  }
}
