import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';
import { TreasuryService } from './treasury.service';
import { AccountingService } from './accounting.service';

const str=(v:unknown,n=160)=>String(v??'').trim().slice(0,n);
const oid=(v:unknown)=>{if(!/^[a-f0-9]{24}$/i.test(String(v)))throw new BadRequestException('شناسه معتبر نیست.');return new Types.ObjectId(String(v));};
const day=(v:unknown)=>{
  const s=str(v,10),d=new Date(s+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)
    throw new BadRequestException('تاریخ معتبر لازم است.');
  return s;
};
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const positive=(v:unknown)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<=0)throw new BadRequestException('مبلغ صحیح مثبت به ریال لازم است.');return n;};

@Injectable()
export class BankService {
  constructor(private readonly treasury:TreasuryService,private readonly accounting:AccountingService){}
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  private async bank(r:TenantRequest,code:unknown){
    const a=await this.treasury.accountCode(r,str(code,4));
    if(a.kind!=='bank')throw new BadRequestException('حساب بانکی فعال لازم است.');
    return a;
  }
  async checks(r:TenantRequest){
    return this.db(r).collection<any>('finance_checks').find().sort({dueDate:1,_id:1}).toArray();
  }
  async receivables(r:TenantRequest){
    return this.db(r).collection<any>('invoices').find({'marketplaceSource.provider':{$exists:false},currencyCode:'IRR',
      status:{$in:['issued','partially_paid']},dueMinor:{$gt:0}},
      {projection:{number:1,customerSnapshot:1,dueMinor:1}}).sort({issuedAt:-1}).toArray();
  }
  async create(r:TenantRequest,b:any){
    const direction=str(b.direction),serial=str(b.serial,40),party=str(b.party),bankName=str(b.bankName);
    const dueDate=day(b.dueDate),amountMinor=positive(b.amountMinor),invoiceId=String(oid(b.invoiceId));
    const requestKey=str(b.requestKey,100);
    if(!['received','issued'].includes(direction)||!serial||!party||!bankName||!/^[a-zA-Z0-9_-]{8,100}$/.test(requestKey))
      throw new BadRequestException('مشخصات چک معتبر نیست.');
    const bankCode=direction==='issued'?(await this.bank(r,b.bankCode)).code:'';
    const payload={direction,serial,party,bankName,dueDate,amountMinor,invoiceId,bankCode};
    const db=this.db(r),c=db.collection<any>('finance_checks');
    await c.createIndex({requestKey:1},{unique:true});
    await c.createIndex({identity:1},{unique:true});
    const existing=await c.findOne({requestKey});
    if(existing){
      if(JSON.stringify(existing.payload)!==JSON.stringify(payload))throw new ConflictException('شناسه درخواست با اطلاعات متفاوت استفاده شده است.');
      return existing;
    }
    if(direction==='received'){
      const inv=await db.collection<any>('invoices').findOne({_id:oid(invoiceId),'marketplaceSource.provider':{$exists:false},status:{$in:['issued','partially_paid']},currencyCode:'IRR'});
      if(!inv||Number(inv.dueMinor)<amountMinor)throw new ConflictException('فاکتور محلی یا مانده آن معتبر نیست.');
    }else{
      const due=(await this.treasury.payables(r)).find(x=>x.invoiceId===invoiceId);
      if(!due||due.amountMinor<amountMinor)throw new ConflictException('بدهی خرید کافی وجود ندارد.');
    }
    const doc={...payload,payload,requestKey,identity:[direction,bankCode||bankName.toLowerCase(),serial.toLowerCase()].join('|'),
      status:direction==='received'?'held':'issued',createdAt:new Date(),createdBy:r.actor.id};
    try {const result=await c.insertOne(doc);return {...doc,_id:result.insertedId};}
    catch(e:any){if(e?.code===11000)throw new ConflictException('این چک قبلاً ثبت شده است.');throw e;}
  }
  async transition(r:TenantRequest,id:string,b:any){
    const c=this.db(r).collection<any>('finance_checks'),_id=oid(id),action=str(b.action);
    let doc=await c.findOne({_id});
    if(!doc)throw new NotFoundException('چک پیدا نشد.');
    if(action==='bounced'){
      if(doc.status==='bounced')return doc;
      const result=await c.updateOne({_id,status:{$in:['held','issued']}},{$set:{status:'bounced',bounceReason:str(b.reason,300)||'برگشت چک',updatedAt:new Date()}});
      if(!result.modifiedCount)throw new ConflictException('وضعیت چک قابل تغییر نیست.');
      return c.findOne({_id});
    }
    if(action!=='clear')throw new BadRequestException('عملیات معتبر نیست.');
    if(doc.status==='cleared')return doc;
    const bank=await this.bank(r,doc.direction==='issued'?doc.bankCode:b.bankCode);
    if(doc.status==='processing'&&doc.clearBankCode!==bank.code)throw new ConflictException('حساب عملیات در حال ثبت قابل تغییر نیست.');
    if(doc.status!=='processing'){
      const claim=await c.updateOne({_id,status:{$in:['held','issued']}},{$set:{status:'processing',clearBankCode:bank.code,updatedAt:new Date()}});
      if(!claim.modifiedCount)throw new ConflictException('وضعیت چک تغییر کرده است.');
      doc={...doc,status:'processing',clearBankCode:bank.code};
    }
    const key='check:'+id;
    if(doc.direction==='issued'){
      await this.treasury.operation(r,{kind:'supplier_payment',accountCode:bank.code,amountMinor:doc.amountMinor,
        supplierId:(await this.treasury.payables(r)).find(x=>x.invoiceId===doc!.invoiceId)?.supplierId||
          await this.supplierFromPosted(r,doc.invoiceId),
        invoiceId:doc.invoiceId,description:'پرداخت چک '+doc.serial,idempotencyKey:key});
    }else{
      await this.receive(r,doc,key,bank);
    }
    await c.updateOne({_id,status:'processing',clearBankCode:bank.code},{$set:{status:'cleared',clearedAt:new Date(),updatedAt:new Date()}});
    return c.findOne({_id});
  }
  private async supplierFromPosted(r:TenantRequest,invoiceId:string){
    const j=await this.db(r).collection<any>('journal_entries').findOne({sourceType:'purchase_invoice',sourceId:invoiceId,sourceEvent:'received'});
    return j?.lines?.find((l:any)=>l.supplierId)?.supplierId||'';
  }
  private async receive(r:TenantRequest,doc:any,key:string,bank:any){
    const db=this.db(r),c=db.collection<any>('invoices'),_id=oid(doc.invoiceId);
    let inv=await c.findOne({_id,'marketplaceSource.provider':{$exists:false},currencyCode:'IRR'});
    if(!inv)throw new NotFoundException('فاکتور محلی پیدا نشد.');
    let payment=inv.payments?.find((p:any)=>p.idempotencyKey===key);
    if(!payment){
      await this.accounting.assertLocalPosting(r);
      payment={_id:new Types.ObjectId(),idempotencyKey:key,amountMinor:doc.amountMinor,method:'cheque',
        reference:doc.serial,bankCode:bank.code,bankName:bank.name,receivedAt:new Date(),receivedBy:r.actor.id};
      const result=await c.updateOne({_id,status:{$in:['issued','partially_paid']},dueMinor:{$gte:doc.amountMinor},
        returnLock:null,'payments.idempotencyKey':{$ne:key}},
        [{$set:{payments:{$concatArrays:[{$ifNull:['$payments',[]]},[payment]]},
          paidMinor:{$add:[{$ifNull:['$paidMinor',0]},doc.amountMinor]},dueMinor:{$subtract:['$dueMinor',doc.amountMinor]},
          status:{$cond:[{$eq:['$dueMinor',doc.amountMinor]},'paid','partially_paid']},updatedAt:new Date()}}]);
      inv=await c.findOne({_id});
      payment=inv?.payments?.find((p:any)=>p.idempotencyKey===key);
      if(!payment||(!result.modifiedCount&&Number(payment.amountMinor)!==doc.amountMinor))
        throw new ConflictException('مانده فاکتور تغییر کرده است.');
    }
    if(Number(payment.amountMinor)!==doc.amountMinor||payment.bankCode!==bank.code)throw new ConflictException('دریافت قبلی ناسازگار است.');
    await this.accounting.postPayment(r,inv,payment);
  }
  async schedule(r:TenantRequest){
    const [checks,payables,dates]=await Promise.all([this.checks(r),this.treasury.payables(r),
      this.db(r).collection<any>('finance_due_dates').find().toArray()]);
    const map=new Map(dates.map(x=>[(x.kind||'payable')+':'+x.invoiceId,x.dueDate]));
    const saleIds=dates.filter(x=>x.kind==='receivable').map(x=>oid(x.invoiceId));
    const sales=await this.db(r).collection<any>('invoices').find({_id:{$in:saleIds},'marketplaceSource.provider':{$exists:false},
      currencyCode:'IRR',status:{$in:['issued','partially_paid']},dueMinor:{$gt:0}},
      {projection:{number:1,customerSnapshot:1,dueMinor:1}}).toArray();
    const receivables=sales.map(x=>({invoiceId:String(x._id),number:x.number,party:x.customerSnapshot?.displayName||'',
      amountMinor:x.dueMinor,dueDate:map.get('receivable:'+String(x._id))||''}));
    const items=[...checks.filter(x=>['held','issued','processing'].includes(x.status)).map(x=>({
      id:String(x._id),kind:'check',title:x.serial,party:x.party,dueDate:x.dueDate,amountMinor:x.amountMinor,direction:x.direction})),
      ...payables.filter(x=>map.has('payable:'+x.invoiceId)).map(x=>({id:x.invoiceId,kind:'payable',title:x.number,party:x.supplierName,
        dueDate:map.get('payable:'+x.invoiceId),amountMinor:x.amountMinor,direction:'issued'})),
      ...receivables.map(x=>({id:x.invoiceId,kind:'receivable',title:x.number,party:x.party,
        dueDate:x.dueDate,amountMinor:x.amountMinor,direction:'received'}))];
    return {today:today(),items:items.sort((a,b)=>String(a.dueDate).localeCompare(String(b.dueDate))),
      payables:payables.map(x=>({...x,dueDate:map.get('payable:'+x.invoiceId)||''})),receivables};
  }
  async setDue(r:TenantRequest,id:string,b:any){
    const invoiceId=String(oid(id)),dueDate=day(b.dueDate),kind=str(b.kind||'payable');
    if(!['payable','receivable'].includes(kind))throw new BadRequestException('نوع سررسید معتبر نیست.');
    const valid=kind==='payable'?(await this.treasury.payables(r)).some(x=>x.invoiceId===invoiceId):
      await this.db(r).collection<any>('invoices').findOne({_id:oid(id),'marketplaceSource.provider':{$exists:false},
        currencyCode:'IRR',status:{$in:['issued','partially_paid']},dueMinor:{$gt:0}});
    if(!valid)throw new NotFoundException('مانده باز پیدا نشد.');
    const c=this.db(r).collection<any>('finance_due_dates');
    await c.createIndex({kind:1,invoiceId:1},{unique:true});
    await c.updateOne({kind,invoiceId},{$set:{dueDate,updatedAt:new Date(),updatedBy:r.actor.id}},{upsert:true});
    return {kind,invoiceId,dueDate};
  }
  async bankLedger(r:TenantRequest,code:string){
    const bank=await this.bank(r,code),db=this.db(r);
    const [journals,statements]=await Promise.all([
      db.collection<any>('journal_entries').find({currencyCode:'IRR','lines.accountCode':bank.code}).sort({createdAt:-1}).toArray(),
      db.collection<any>('bank_reconciliations').find({bankCode:bank.code}).sort({createdAt:-1}).toArray()]);
    const matched=new Set(statements.flatMap(x=>x.journalIds||[]));
    const rows=journals.map(j=>({id:String(j._id),number:j.journalNumber,description:j.description,
      date:j.effectiveAt||j.createdAt,amountMinor:(j.lines||[]).filter((l:any)=>l.accountCode===bank.code)
        .reduce((s:number,l:any)=>s+Number(l.debitMinor)-Number(l.creditMinor),0),matched:matched.has(String(j._id))}));
    return {bank,rows,statements};
  }
  async reconcile(r:TenantRequest,code:string,b:any){
    const statementDate=day(b.statementDate),reference=str(b.reference),balanceMinor=Number(b.balanceMinor);
    const ids=Array.isArray(b.journalIds)?[...new Set<string>(b.journalIds.map((x:unknown)=>String(oid(x))))]:[];
    if(!reference||!Number.isSafeInteger(balanceMinor)||!ids.length||ids.length>1000)throw new BadRequestException('اطلاعات صورت‌حساب معتبر نیست.');
    return this.treasury.locked(r,async()=>{
      const ledger=await this.bankLedger(r,code),last=ledger.statements[0];
      if(last&&statementDate<last.statementDate)throw new ConflictException('تاریخ صورت‌حساب پیش از آخرین تطبیق است.');
      const selected=ids.map(id=>ledger.rows.find(x=>x.id===id));
      const localDay=(d:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));
      if(selected.some(x=>!x||x.matched||localDay(x.date)>statementDate))throw new ConflictException('گردش انتخاب‌شده قابل تطبیق نیست.');
      const expected=ledger.rows.filter(x=>x.matched||ids.includes(x.id)).reduce((s,x)=>s+x.amountMinor,0);
      if(!Number.isSafeInteger(expected)||expected!==balanceMinor)throw new ConflictException('مانده صورت‌حساب با گردش‌های انتخابی برابر نیست.');
      const doc={bankCode:ledger.bank.code,statementDate,reference,balanceMinor,journalIds:ids,createdAt:new Date(),createdBy:r.actor.id};
      const result=await this.db(r).collection<any>('bank_reconciliations').insertOne(doc);
      return {...doc,_id:result.insertedId};
    });
  }
}
