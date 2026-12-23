import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';
import { AccountingService } from './accounting.service';

type Line = {accountCode:string;accountName:string;debitMinor:number;creditMinor:number;supplierId?:string};
const text = (value:unknown,max=160) => String(value??'').trim().slice(0,max);
const normalized = (value:unknown) => text(value).normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ').toLowerCase();
function amount(value:unknown) {
  const n=Number(value);
  if(!Number.isSafeInteger(n)||n<=0) throw new BadRequestException('مبلغ باید عدد صحیح مثبت به ریال باشد.');
  return n;
}
function key(value:unknown) {
  const k=text(value,181);
  if(!/^[a-zA-Z0-9:_-]{8,180}$/.test(k)) throw new BadRequestException('شناسه یکتای عملیات معتبر نیست.');
  return k;
}
function line(code:string,name:string,debit:number,credit:number,supplierId?:string):Line {
  return {accountCode:code,accountName:name,debitMinor:debit,creditMinor:credit,...(supplierId?{supplierId}:{})};
}

@Injectable()
export class TreasuryService {
  constructor(private readonly accounting:AccountingService) {}
  private db(r:TenantRequest) {
    const db=r.tenantConnection.db;
    if(!db) throw new Error('Tenant database is not connected.');
    return db;
  }
  async locked<T>(r:TenantRequest,work:()=>Promise<T>):Promise<T> {
    const locks=this.db(r).collection<any>('finance_locks'), token=String(new Types.ObjectId()), now=new Date();
    try {
      await locks.updateOne({_id:'treasury'},{$setOnInsert:{until:new Date(0)}},{upsert:true});
    } catch(e:any) {if(e?.code!==11000)throw e;}
    const lock=await locks.findOneAndUpdate({_id:'treasury',until:{$lte:now}},
      {$set:{token,until:new Date(+now+120000)}},{returnDocument:'after'});
    if(!lock) throw new ConflictException('عملیات مالی دیگری در حال ثبت است؛ دوباره تلاش کنید.');
    try {return await work();}
    finally {await locks.updateOne({_id:'treasury',token},{$set:{until:new Date(0)},$unset:{token:''}});}
  }
  async accountCode(r:TenantRequest,code:string) {
    const a=await this.db(r).collection<any>('treasury_accounts').findOne({code,isActive:true});
    if(!a)throw new BadRequestException('حساب خزانه فعال پیدا نشد.');
    return a;
  }
  async accounts(r:TenantRequest) {
    const db=this.db(r), accounts=db.collection<any>('treasury_accounts');
    await accounts.createIndex({code:1},{unique:true});
    await accounts.updateOne({code:'1100'},{$setOnInsert:{code:'1100',name:'صندوق و بانک عمومی',kind:'cash',isActive:true,createdAt:new Date()}},{upsert:true});
    const [list,rows]=await Promise.all([accounts.find().sort({code:1}).toArray(),db.collection<any>('journal_entries').aggregate([
      {$unwind:'$lines'},{$match:{currencyCode:'IRR','lines.accountCode':{$regex:'^11'}}},
      {$group:{_id:'$lines.accountCode',debit:{$sum:'$lines.debitMinor'},credit:{$sum:'$lines.creditMinor'}}}
    ]).toArray()]);
    const balances=new Map(rows.map(x=>[x._id,Number(x.debit)-Number(x.credit)]));
    return list.map(a=>({...a,balanceMinor:balances.get(a.code)||0}));
  }
  async createAccount(r:TenantRequest,input:any) {
    const name=text(input.name), kind=text(input.kind,20);
    if(!name||!['cash','bank','petty_cash'].includes(kind))throw new BadRequestException('نام و نوع حساب معتبر لازم است.');
    return this.locked(r,async()=>{
      const db=this.db(r), accounts=db.collection<any>('treasury_accounts');
      await this.accounts(r);
      if(await accounts.findOne({name,kind,isActive:true}))throw new ConflictException('این حساب قبلاً ثبت شده است.');
      const chart=db.collection<any>('chart_of_accounts');
      for(let code=1120;code<=1199;code++) {
        const c=String(code);
        if(await chart.findOne({code:c})||await accounts.findOne({code:c}))continue;
        try {
          await chart.insertOne({code:c,name,type:'asset',isSystem:true,isActive:true,createdAt:new Date()});
          const result=await accounts.insertOne({code:c,name,kind,isActive:true,createdAt:new Date(),createdBy:r.actor.id});
          return await accounts.findOne({_id:result.insertedId});
        } catch(e:any) {if(e?.code!==11000)throw e;}
      }
      throw new ConflictException('ظرفیت کدهای خزانه تکمیل شده است.');
    });
  }
  private async ensureNominal(r:TenantRequest) {
    const chart=this.db(r).collection<any>('chart_of_accounts');
    await Promise.all([
      {code:'4200',name:'سایر درآمدها',type:'income'},
      {code:'5400',name:'هزینه‌های جاری',type:'expense'},
      {code:'2200',name:'حساب‌های پرداختنی',type:'liability'},
      {code:'1300',name:'موجودی کالا',type:'asset'},
      {code:'3000',name:'سرمایه',type:'equity'},
    ].map(a=>chart.updateOne({code:a.code},{$setOnInsert:{...a,isSystem:true,isActive:true,createdAt:new Date()}},{upsert:true})));
  }
  async categories(r:TenantRequest) {
    await this.ensureNominal(r);
    return this.db(r).collection<any>('chart_of_accounts').find({isActive:true,$or:[
      {type:'income',code:{$regex:'^4[2-9]'}},{type:'expense',code:{$regex:'^5[4-9]'}}
    ]}).sort({code:1}).toArray();
  }
  async createCategory(r:TenantRequest,input:any) {
    const name=text(input.name), type=text(input.type,10);
    if(!name||!['income','expense'].includes(type))throw new BadRequestException('نام و نوع سرفصل معتبر لازم است.');
    return this.locked(r,async()=>{
      const chart=this.db(r).collection<any>('chart_of_accounts');
      if(await chart.findOne({name,type}))throw new ConflictException('این سرفصل قبلاً ثبت شده است.');
      const start=type==='income'?4201:5401, end=type==='income'?4999:5999;
      for(let code=start;code<=end;code++){
        if(await chart.findOne({code:String(code)}))continue;
        const doc={code:String(code),name,type,isSystem:false,isActive:true,createdAt:new Date()};
        try {await chart.insertOne(doc);return doc;}catch(e:any){if(e?.code!==11000)throw e;}
      }
      throw new ConflictException('ظرفیت سرفصل‌ها تکمیل شده است.');
    });
  }
  async suppliers(r:TenantRequest) {
    const db=this.db(r), collection=db.collection<any>('finance_suppliers');
    const [list,rows]=await Promise.all([collection.find().sort({name:1}).toArray(),
      db.collection<any>('journal_entries').aggregate([
        {$unwind:'$lines'},{$match:{currencyCode:'IRR','lines.accountCode':'2200','lines.supplierId':{$type:'string'}}},
        {$group:{_id:'$lines.supplierId',debit:{$sum:'$lines.debitMinor'},credit:{$sum:'$lines.creditMinor'}}}
      ]).toArray()]);
    const balances=new Map(rows.map(x=>[x._id,Number(x.credit)-Number(x.debit)]));
    return list.map(s=>({...s,balanceMinor:balances.get(String(s._id))||0}));
  }
  private async supplier(r:TenantRequest,nameValue:unknown) {
    const name=text(nameValue), normalizedName=normalized(name);
    if(!normalizedName)throw new BadRequestException('نام تأمین‌کننده لازم است.');
    const c=this.db(r).collection<any>('finance_suppliers');
    await c.createIndex({normalizedName:1},{unique:true});
    return c.findOneAndUpdate({normalizedName},{$setOnInsert:{name,normalizedName,createdAt:new Date(),createdBy:r.actor.id}},
      {upsert:true,returnDocument:'after'});
  }
  async createSupplier(r:TenantRequest,input:any) {
    return this.supplier(r,input.name);
  }
  async ensureReturnValuationAccount(r:TenantRequest) {
    const chart=this.db(r).collection<any>('chart_of_accounts');
    await chart.updateOne({code:'5301'},{$setOnInsert:{code:'5301',name:'اصلاح بهای موجودی',type:'expense',
      isSystem:true,isActive:true,createdAt:new Date()}},{upsert:true});
    const account=await chart.findOne({code:'5301'});
    if(!account||account.name!=='اصلاح بهای موجودی'||account.type!=='expense'||!account.isSystem||!account.isActive)
      throw new ConflictException('سرفصل اصلاح بهای موجودی نیازمند بررسی حسابدار است.');
  }
  async validateReturnRefund(r:TenantRequest,code:string,currency:string,n:number) {
    if(currency!=='IRR')throw new BadRequestException('بازپرداخت فقط برای ریال پشتیبانی می‌شود.');
    const account=await this.accountCode(r,code);
    if(await this.balance(r,account.code)<n)throw new ConflictException('مانده حساب برای بازپرداخت کافی نیست.');
    return account;
  }
  async postSalesReturn(r:TenantRequest,input:any) {
    return this.locked(r,async()=>{
      const p=input.plan,db=this.db(r),sourceId=String(input.id);
      const existing=await db.collection<any>('journal_entries').findOne({sourceType:'sales_return',sourceId,sourceEvent:'posted'});
      const lines:any[]=[];
      const add=(code:string,name:string,debit:number,credit:number,customerId?:string)=>{
        if(debit||credit)lines.push({accountCode:code,accountName:name,debitMinor:debit,creditMinor:credit,...(customerId?{customerId}:{})});
      };
      add('4100','فروش کالا',p.gross,0,input.customerId);
      add('5200','تخفیفات فروش',0,p.discount,input.customerId);
      add('2100','مالیات پرداختنی',p.tax,0,input.customerId);
      add('1200','حساب‌های دریافتنی',0,p.credit,input.customerId);
      if(p.refund){
        const account=existing?await this.accountCode(r,input.refundAccount):
          await this.validateReturnRefund(r,input.refundAccount,p.currencyCode,p.refund);
        add(account.code,account.name,0,p.refund);
      }
      add('1300','موجودی کالا',p.cogs,0);
      add('5100','بهای تمام‌شده کالای فروش‌رفته',0,p.cogs);
      if(p.valuation){
        await this.ensureReturnValuationAccount(r);
        add('1300','موجودی کالا',p.valuation,0);
        add('5301','اصلاح بهای موجودی',0,p.valuation);
      }
      return this.accounting.insertBalancedJournal(r,{sourceType:'sales_return',sourceId,sourceEvent:'posted',
        localFiscalControl:true,description:'برگشت فروش '+input.number,currencyCode:p.currencyCode,
        customerId:input.customerId,effectiveAt:new Date(p.effectiveAt),lines});
    });
  }
  assertLocalPosting(r:TenantRequest) { return this.accounting.assertLocalPosting(r); }
  async postPurchase(r:TenantRequest,invoice:any) {
    if(invoice.status!=='received'||Number(invoice.unpricedItemCount)>0||!Number.isSafeInteger(invoice.pricedSubtotalMinor)||invoice.pricedSubtotalMinor<=0)
      return {status:'unpriced'};
    if(invoice.currencyCode!=='IRR')return {status:'unsupported_currency'};
    return this.locked(r,async()=>{
      await this.ensureNominal(r);
      const supplier=await this.supplier(r,invoice.supplierName);
      const id=String(supplier!._id), n=amount(invoice.pricedSubtotalMinor);
      return this.accounting.insertBalancedJournal(r,{sourceType:'purchase_invoice',sourceId:String(invoice._id),sourceEvent:'received',
        description:'خرید '+invoice.number,currencyCode:'IRR',
        lines:[line('1300','موجودی کالا',n,0),line('2200','حساب‌های پرداختنی',0,n,id)]});
    });
  }
  async operations(r:TenantRequest,page=1,limit=30) {
    const c=this.db(r).collection<any>('journal_entries'), p=Math.max(1,Math.floor(page)||1), n=Math.min(100,Math.max(1,Math.floor(limit)||30));
    const filter={currencyCode:'IRR','lines.accountCode':{$regex:'^11'}};
    const [items,total]=await Promise.all([c.find(filter).sort({createdAt:-1,_id:-1}).skip((p-1)*n).limit(n).toArray(),c.countDocuments(filter)]);
    return {items:items.map(j=>{
      const lines=(j.lines||[]).filter((l:any)=>/^11\d{2}$/.test(l.accountCode));
      const debit=lines.reduce((s:number,l:any)=>s+Number(l.debitMinor||0),0);
      const credit=lines.reduce((s:number,l:any)=>s+Number(l.creditMinor||0),0);
      return {...j,treasuryAmountMinor:Math.max(debit,credit)};
    }),total,page:p,limit:n};
  }
  async pendingPurchases(r:TenantRequest) {
    const db=this.db(r), purchases=await db.collection<any>('purchase_invoices').find({status:'received'},
      {projection:{number:1,unpricedItemCount:1,pricedSubtotalMinor:1,currencyCode:1,supplierName:1}}).toArray();
    const posted=await db.collection<any>('journal_entries').find({sourceType:'purchase_invoice',sourceEvent:'received'},
      {projection:{sourceId:1}}).toArray();
    const ids=new Set(posted.map(x=>x.sourceId));
    return purchases.filter(x=>!ids.has(String(x._id)));
  }
  async reconcilePurchase(r:TenantRequest,id:string) {
    if(!Types.ObjectId.isValid(id))throw new BadRequestException('شناسه خرید معتبر نیست.');
    const invoice=await this.db(r).collection<any>('purchase_invoices').findOne({_id:new Types.ObjectId(id),status:'received'});
    if(!invoice)throw new NotFoundException('خرید دریافت‌شده پیدا نشد.');
    if(invoice.unpricedItemCount||!Number.isSafeInteger(invoice.pricedSubtotalMinor)||invoice.pricedSubtotalMinor<=0)
      throw new BadRequestException('برای ثبت سند خرید، قیمت تمام اقلام لازم است.');
    if(invoice.currencyCode!=='IRR')throw new BadRequestException('ثبت سند خرید فقط برای ریال پشتیبانی می‌شود.');
    return this.postPurchase(r,invoice);
  }
  async operation(r:TenantRequest,input:any) {
    const id=key(input.idempotencyKey), n=amount(input.amountMinor), kind=text(input.kind,30), description=text(input.description,300);
    if(!description||!['income','expense','transfer','opening','supplier_payment'].includes(kind))
      throw new BadRequestException('نوع و شرح عملیات معتبر لازم است.');
    return this.locked(r,async()=>{
      const db=this.db(r), journals=db.collection<any>('journal_entries');
      await this.ensureNominal(r);
      await this.accounts(r);
      const account=await this.accountCode(r,text(input.accountCode,4));
      const credit=kind==='expense'||kind==='transfer'||kind==='supplier_payment';
      let lines:Line[]=[line(account.code,account.name,credit?0:n,credit?n:0)];
      let sourceType='treasury_operation';
      if(kind==='income'||kind==='expense'){
        const code=text(input.categoryCode,4)||(kind==='income'?'4200':'5400');
        if(!(kind==='income'?/^4[2-9]\d\d$/:/^5[4-9]\d\d$/).test(code))throw new BadRequestException('سرفصل مجاز نیست.');
        const category=await db.collection<any>('chart_of_accounts').findOne({code,type:kind,isActive:true});
        if(!category)throw new BadRequestException('سرفصل درآمد یا هزینه معتبر نیست.');
        lines.push(line(code,category.name,kind==='expense'?n:0,kind==='income'?n:0));
      }
      if(kind==='opening')lines.push(line('3000','سرمایه',0,n));
      if(kind==='transfer') {
        const target=await this.accountCode(r,text(input.targetCode,4));
        if(target.code===account.code)throw new BadRequestException('حساب مبدأ و مقصد باید متفاوت باشند.');
        lines.push(line(target.code,target.name,n,0));
      }
      let supplierId='', invoiceId='';
      if(kind==='supplier_payment') {
        sourceType='supplier_payment';supplierId=text(input.supplierId,24);invoiceId=text(input.invoiceId,24);
        if(!Types.ObjectId.isValid(supplierId)||!Types.ObjectId.isValid(invoiceId))throw new BadRequestException('تأمین‌کننده و فاکتور معتبر لازم است.');
        const supplier=await db.collection<any>('finance_suppliers').findOne({_id:new Types.ObjectId(supplierId)});
        const purchase=await db.collection<any>('purchase_invoices').findOne({_id:new Types.ObjectId(invoiceId),status:'received'});
        const posted=await journals.findOne({sourceType:'purchase_invoice',sourceId:invoiceId,sourceEvent:'received'});
        if(!supplier||!purchase||!posted||!posted.lines.some((l:any)=>l.supplierId===supplierId))
          throw new BadRequestException('فاکتور ثبت‌شده متعلق به این تأمین‌کننده پیدا نشد.');
        lines.push(line('2200','حساب‌های پرداختنی',n,0,supplierId));
      }
      const sourceId=kind+':'+id+(invoiceId?':'+invoiceId:'');
      const existing=await journals.findOne({sourceType,sourceId,sourceEvent:'posted'});
      const payload={sourceType,sourceId,sourceEvent:'posted',description,currencyCode:'IRR',lines};
      if(existing)return this.accounting.insertBalancedJournal(r,payload);
      if(kind==='opening'&&await journals.findOne({sourceType:'treasury_operation',sourceEvent:'posted',
        sourceId:{$regex:'^opening:'},'lines.accountCode':account.code}))
        throw new ConflictException('مانده افتتاحیه این حساب قبلاً ثبت شده است.');
      if(credit&&await this.balance(r,account.code)<n)throw new ConflictException('مانده حساب خزانه کافی نیست.');
      if(kind==='supplier_payment') {
        const due=await this.balance(r,'2200',supplierId,invoiceId);
        if(due<n)throw new ConflictException('مبلغ پرداخت از مانده فاکتور بیشتر است.');
      }
      return this.accounting.insertBalancedJournal(r,payload);
    });
  }
  async reverse(r:TenantRequest,id:string) {
    if(!Types.ObjectId.isValid(id))throw new BadRequestException('شناسه سند معتبر نیست.');
    return this.locked(r,async()=>{
      const journals=this.db(r).collection<any>('journal_entries');
      const original=await journals.findOne({_id:new Types.ObjectId(id),sourceType:{$in:['treasury_operation','supplier_payment']},currencyCode:'IRR'});
      if(!original)throw new NotFoundException('سند قابل برگشت پیدا نشد.');
      const invoiceId=original.sourceType==='supplier_payment'?String(original.sourceId).split(':').pop():'';
      const sourceId=id+(invoiceId?':'+invoiceId:'');
      const existing=await journals.findOne({sourceType:'treasury_reversal',sourceId,sourceEvent:'reversed'});
      if(existing)return existing;
      const lines:Line[]=original.lines.map((l:any)=>line(l.accountCode,l.accountName,l.creditMinor,l.debitMinor,l.supplierId));
      for(const l of lines) if(/^11\d{2}$/.test(l.accountCode)&&l.creditMinor>0&&await this.balance(r,l.accountCode)<l.creditMinor)
        throw new ConflictException('مانده خزانه برای سند برگشت کافی نیست.');
      return this.accounting.insertBalancedJournal(r,{sourceType:'treasury_reversal',sourceId,sourceEvent:'reversed',
        description:'برگشت سند '+original.journalNumber,currencyCode:'IRR',lines});
    });
  }

  private async balance(r:TenantRequest,code:string,supplierId?:string,invoiceId?:string) {
    const rows=await this.db(r).collection<any>('journal_entries').aggregate([
      {$match:{currencyCode:'IRR',...(invoiceId?{$or:[{sourceType:{$in:['purchase_invoice','purchase_return']},sourceId:invoiceId},
        {sourceType:{$in:['supplier_payment','treasury_reversal']},sourceId:{$regex:':'+invoiceId+'$'}}]}:{})}},
      {$unwind:'$lines'},{$match:{'lines.accountCode':code,...(supplierId?{'lines.supplierId':supplierId}:{})}},
      {$group:{_id:null,debit:{$sum:'$lines.debitMinor'},credit:{$sum:'$lines.creditMinor'}}}
    ]).toArray();
    const debit=Number(rows[0]?.debit||0),credit=Number(rows[0]?.credit||0);
    return code==='2200'?credit-debit:debit-credit;
  }
  async payables(r:TenantRequest):Promise<any[]> {
    const db=this.db(r);
    const rows=await db.collection<any>('journal_entries').aggregate([
      {$match:{currencyCode:'IRR','lines.accountCode':'2200'}},{$unwind:'$lines'},
      {$match:{'lines.accountCode':'2200','lines.supplierId':{$type:'string'}}},
      {$group:{_id:{$cond:[{$in:['$sourceType',['purchase_invoice','purchase_return']]},'$sourceId',{$arrayElemAt:[{$split:['$sourceId',':']},-1]}]},
        supplierId:{$first:'$lines.supplierId'},debit:{$sum:'$lines.debitMinor'},credit:{$sum:'$lines.creditMinor'}}},
      {$project:{invoiceId:'$_id',supplierId:1,amountMinor:{$subtract:['$credit','$debit']},_id:0}},
      {$match:{amountMinor:{$gt:0}}}
    ]).toArray();
    const ids=rows.map(x=>x.invoiceId).filter(x=>Types.ObjectId.isValid(x)).map(x=>new Types.ObjectId(x));
    const purchases=await db.collection<any>('purchase_invoices').find({_id:{$in:ids}},{projection:{number:1,supplierName:1}}).toArray();
    const map=new Map(purchases.map(x=>[String(x._id),x]));
    return rows.map(x=>({...x,number:map.get(x.invoiceId)?.number||x.invoiceId,supplierName:map.get(x.invoiceId)?.supplierName||''}));
  }
  async profitLoss(r:TenantRequest,from?:string,to?:string) {
    const filter:any={currencyCode:'IRR',sourceType:{$nin:['fiscal_close','fiscal_reopen']}};
    const parse=(v:string)=>{const d=new Date(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)
      throw new BadRequestException('تاریخ معتبر نیست.');return d;};
    if(from||to) {
      if(from)parse(from);
      if(to)parse(to);
      const day={$dateToString:{format:'%Y-%m-%d',date:{$ifNull:['$effectiveAt','$createdAt']},timezone:'Asia/Tehran'}};
      filter.$expr={$and:[...(from?[{$gte:[day,from]}]:[]),...(to?[{$lte:[day,to]}]:[])]};
    }
    if(from&&to&&from>to)throw new BadRequestException('بازه تاریخ معتبر نیست.');
    const db=this.db(r), [accounts,rows]=await Promise.all([
      db.collection<any>('chart_of_accounts').find({type:{$in:['income','expense']}}).toArray(),
      db.collection<any>('journal_entries').aggregate([{$match:filter},{$unwind:'$lines'},
        {$group:{_id:'$lines.accountCode',debit:{$sum:'$lines.debitMinor'},credit:{$sum:'$lines.creditMinor'}}}]).toArray()
    ]);
    const map=new Map(rows.map(x=>[x._id,x]));
    const items=accounts.map(a=>{const row=map.get(a.code);return {code:a.code,name:a.name,type:a.type,
      amountMinor:a.type==='income'?Number(row?.credit||0)-Number(row?.debit||0):Number(row?.debit||0)-Number(row?.credit||0)};})
      .filter(x=>x.amountMinor!==0);
    const incomeMinor=items.filter(x=>x.type==='income').reduce((s,x)=>s+x.amountMinor,0);
    const expenseMinor=items.filter(x=>x.type==='expense').reduce((s,x)=>s+x.amountMinor,0);
    const [warnings,unpricedPurchases]=await Promise.all([
      db.collection<any>('finance_sync_warnings').find().limit(100).toArray(),
      db.collection<any>('purchase_invoices').countDocuments({status:'received',unpricedItemCount:{$gt:0}})
    ]);
    return {items,incomeMinor,expenseMinor,profitMinor:incomeMinor-expenseMinor,currencyCode:'IRR',warnings,unpricedPurchases};
  }
}
