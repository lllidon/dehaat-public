import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';
import { AccountingService } from './accounting.service';

@Injectable()
export class LedgerService {
  constructor(private readonly accounting: AccountingService) {}
  private db(r:TenantRequest) {
    const db=r.tenantConnection.db;
    if(!db) throw new Error('Tenant database is not connected.');
    return db;
  }
  async createAccount(r:TenantRequest, input:any) {
    const code=String(input?.code||''), name=String(input?.name||'').trim(), type=String(input?.type||'');
    if(!/^[6-9]\d{3}$/.test(code)||!name||name.length>120||!['asset','liability','equity','income','expense'].includes(type))
      throw new BadRequestException('کد ۴ رقمی در محدوده ۶۰۰۰ تا ۹۹۹۹، نام و ماهیت معتبر لازم است.');
    const c=this.db(r).collection<any>('chart_of_accounts');
    await c.createIndex({code:1},{unique:true});
    const doc={code,name,type,isSystem:false,isActive:true,createdAt:new Date(),createdBy:r.actor.id};
    try { await c.insertOne(doc); } catch(e:any) {
      if(e?.code===11000) throw new ConflictException('کد حساب تکراری است.');
      throw e;
    }
    return doc;
  }
  async manual(r:TenantRequest,input:any) {
    const key=String(input?.key||''), description=String(input?.description||'').trim();
    const date=new Date(input?.effectiveAt);
    if(!/^[a-zA-Z0-9_-]{16,80}$/.test(key)||!description||description.length>500||!Number.isFinite(+date)||
      !Array.isArray(input?.lines)||input.lines.length<2||input.lines.length>100)
      throw new BadRequestException('اطلاعات سند معتبر نیست.');
    const accounts=await this.accounting.accounts(r);
    let debit=0,credit=0;
    const lines=input.lines.map((l:any)=>{
      const account=accounts.find(a=>String(a.code)===String(l.accountCode));
      if(/^(11\d\d|1200|1300|2200)$/.test(String(l.accountCode)))
        throw new BadRequestException('برای حساب کنترلی از عملیات خزانه، طرف حساب یا انبار استفاده کنید.');
      const d=Number(l.debitMinor||0),c=Number(l.creditMinor||0);
      if(!account||!Number.isSafeInteger(d)||!Number.isSafeInteger(c)||d<0||c<0||Boolean(d)===Boolean(c))
        throw new BadRequestException('حساب فعال و فقط یک مبلغ مثبت برای هر ردیف لازم است.');
      debit+=d;credit+=c;
      return {accountCode:String(account.code),accountName:String(account.name),debitMinor:d,creditMinor:c};
    });
    if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit!==credit||!debit)
      throw new BadRequestException('جمع بدهکار و بستانکار باید برابر باشد.');
    return this.accounting.insertBalancedJournal(r,{sourceType:'manual',sourceId:key,sourceEvent:'post',
      description,currencyCode:'IRR',effectiveAt:date,localFiscalControl:true,lines});
  }
  async reverse(r:TenantRequest,id:string,input:any) {
    if(!/^[a-f0-9]{24}$/i.test(id)) throw new BadRequestException('شناسه سند معتبر نیست.');
    const original=await this.db(r).collection<any>('journal_entries').findOne({_id:new Types.ObjectId(id)});
    if(!original) throw new NotFoundException('سند پیدا نشد.');
    if(original.sourceType!=='manual') throw new ConflictException('اصلاح سند سیستمی باید از عملیات مبدأ انجام شود.');
    const reason=String(input?.reason||'').trim(), date=new Date(input?.effectiveAt);
    if(!reason||reason.length>400||!Number.isFinite(+date)) throw new BadRequestException('تاریخ و دلیل برگشت لازم است.');
    return this.accounting.insertBalancedJournal(r,{sourceType:'manual_reversal',sourceId:id,sourceEvent:'post',
      description:'برگشت سند '+original.journalNumber+'، '+reason,currencyCode:original.currencyCode,
      effectiveAt:date,localFiscalControl:true,lines:original.lines.map((l:any)=>({...l,debitMinor:l.creditMinor,creditMinor:l.debitMinor}))});
  }
  async report(r:TenantRequest,code?:string) {
    if(code && !/^\d{4}$/.test(code)) throw new BadRequestException('کد حساب معتبر نیست.');
    const rows=await this.db(r).collection('journal_entries').aggregate([
      {$match:{currencyCode:'IRR'}},{$unwind:'$lines'},
      ...(code?[{$match:{'lines.accountCode':code}}]:[]),
      {$group:{_id:'$lines.accountCode',name:{$first:'$lines.accountName'},debitMinor:{$sum:'$lines.debitMinor'},creditMinor:{$sum:'$lines.creditMinor'}}},
      {$sort:{_id:1}}
    ]).toArray();
    const accounts=await this.accounting.accounts(r);
    const items=rows.map(row=>({...row,type:accounts.find(a=>String(a.code)===String(row._id))?.type||'unknown',balanceMinor:Number(row.debitMinor)-Number(row.creditMinor)}));
    const totals={asset:0,liability:0,equity:0,income:0,expense:0,unknown:0};
    for(const row of items) if(row.type in totals) totals[row.type as keyof typeof totals]+=row.balanceMinor;
    return {items,totals,currencyCode:'IRR'};
  }
  async movements(r:TenantRequest,code:string,page=1) {
    if(!/^\d{4}$/.test(code)) throw new BadRequestException('کد حساب معتبر نیست.');
    const p=Math.max(1,Math.min(100000,Math.floor(page)||1));
    const c=this.db(r).collection('journal_entries');
    const filter={currencyCode:'IRR','lines.accountCode':code};
    const [items,total]=await Promise.all([c.find(filter).sort({effectiveAt:-1,_id:-1}).skip((p-1)*50).limit(50).toArray(),c.countDocuments(filter)]);
    return {items,total,page:p};
  }
}
