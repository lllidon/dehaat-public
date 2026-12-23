import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';
import { InventoryService } from '../inventory/inventory.service';
import { TreasuryService } from '../accounting/treasury.service';

const qty=(n:number)=>Math.round(n*1e6)/1e6;
const objectId=(s:unknown)=>{
  if(!/^[a-f0-9]{24}$/i.test(String(s)))throw new BadRequestException('شناسه معتبر نیست.');
  return new Types.ObjectId(String(s));
};
const amount=(n:unknown)=>{
  const v=Number(n);
  if(!Number.isSafeInteger(v)||v<0)throw new BadRequestException('مبلغ سند مبدأ معتبر نیست.');
  return v;
};
export function returnDeadline(invoice:any):Date {
  const issued=new Date(invoice.issuedAt);
  if(!invoice.issuedAt||!Number.isFinite(+issued)||+issued>Date.now())
    throw new ConflictException('زمان صدور فاکتور معتبر نیست.');
  return new Date(+issued+24*60*60*1000);
}
function assertWithinWindow(invoice:any) {
  if(Date.now()>+returnDeadline(invoice))throw new ConflictException('مهلت ۲۴ ساعته برگشت فاکتور پایان یافته است.');
}
export function returnSlice(total:number,previous:number,next:number,original:number) {
  if(!Number.isFinite(original)||original<=0||previous<0||next<previous||next>original+0.0000001)
    throw new BadRequestException('مقدار برگشت معتبر نیست.');
  return Math.round(total*next/original)-Math.round(total*previous/original);
}
@Injectable()
export class SalesReturnService {
  constructor(private readonly inventory:InventoryService,private readonly treasury:TreasuryService){}
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  async eligible(r:TenantRequest,page=1,search='') {
    const p=Math.max(1,Math.floor(page)||1),q=String(search).trim().slice(0,80).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const filter:any={'marketplaceSource.provider':{$exists:false},status:{$in:['issued','partially_paid','paid']}};
    if(q)filter.number=new RegExp(q,'i');
    const c=this.db(r).collection<any>('invoices');
    const [items,total]=await Promise.all([c.find(filter).sort({issuedAt:-1}).skip((p-1)*25).limit(25).toArray(),c.countDocuments(filter)]);
    return {items,total,page:p};
  }
  async list(r:TenantRequest,page=1,options:{search?:string;status?:string;from?:string;to?:string;limit?:number}={}){
    const p=Number.isFinite(page)?Math.max(1,Math.floor(page)):1;
    const limit=Number.isFinite(options.limit)?Math.min(100,Math.max(1,Math.floor(options.limit!))):25;
    const filter:any={},q=String(options.search||'').trim().slice(0,100);
    if(q){
      const slash=String.fromCharCode(92),special='.*+?^$()[]{}|'+slash;
      const pattern=Array.from(q,c=>special.includes(c)?slash+c:c).join('');
      const match=new RegExp(pattern,'i');
      filter.$or=[{number:match},{invoiceNumber:match},{customerName:match}];
    }
    if(options.status){
      if(!['pending','completed','rejected'].includes(options.status))throw new BadRequestException('وضعیت معتبر نیست.');
      filter.status=options.status;
    }
    const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&
      Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
    if((options.from&&!validDate(options.from))||(options.to&&!validDate(options.to))||
      (options.from&&options.to&&options.from>options.to))throw new BadRequestException('بازه تاریخ معتبر نیست.');
    if(options.from||options.to){
      const day={$dateToString:{format:'%Y-%m-%d',date:'$createdAt',timezone:'Asia/Tehran'}};
      const bounds:any[]=[];
      if(options.from)bounds.push({$gte:[day,options.from]});
      if(options.to)bounds.push({$lte:[day,options.to]});
      filter.$expr={$and:bounds};
    }
    const c=this.db(r).collection<any>('local_sales_returns');
    const [items,total]=await Promise.all([c.find(filter).sort({createdAt:-1,_id:-1}).skip((p-1)*limit).limit(limit).toArray(),c.countDocuments(filter)]);
    return {items,total,page:p,limit};
  }
  async refundAccounts(r:TenantRequest) {
    return (await this.treasury.accounts(r)).filter((a:any)=>a.isActive).map((a:any)=>({code:a.code,name:a.name}));
  }
  async invoiceInfo(r:TenantRequest,id:string) {
    const db=this.db(r),invoice=await db.collection<any>('invoices').findOne({
      _id:objectId(id),'marketplaceSource.provider':{$exists:false},status:{$in:['issued','partially_paid','paid']}});
    if(!invoice)throw new NotFoundException('فاکتور محلی پیدا نشد.');
    const deadline=returnDeadline(invoice);
    const lines=await Promise.all(invoice.items.map(async(item:any)=>{
      const movement=await db.collection<any>('inventory_movements').findOne({
        idempotencyKey:'invoice:'+id+':'+invoice.issueAttemptId+':'+String(item._id),status:'applied',type:'sale'});
      return {lineId:String(item._id),movementFound:!!movement,unitCostMinor:Number(movement?.unitCostMinor||0)};
    }));
    return {deadline,eligible:Date.now()<=+deadline,currencyCode:invoice.currencyCode,lines};
  }
  async create(r:TenantRequest,input:any) {
    const invoiceId=objectId(input.invoiceId),key=String(input.idempotencyKey||'');
    if(!/^[a-zA-Z0-9:_-]{8,160}$/.test(key))throw new BadRequestException('شناسه یکتای درخواست معتبر نیست.');
    const reason=String(input.reason||'').trim();
    if(!reason||reason.length>300||!Array.isArray(input.items)||!input.items.length||input.items.length>200)
      throw new BadRequestException('دلیل و اقلام برگشت لازم است.');
    const seen=new Set<string>();
    const items=input.items.map((x:any)=>{
      const lineId=String(objectId(x.lineId)),quantity=Number(x.quantity);
      if(seen.has(lineId)||!Number.isFinite(quantity)||quantity<=0||quantity>1e9||Math.abs(quantity-qty(quantity))>1e-9)
        throw new BadRequestException('مقدار یا ردیف برگشت معتبر نیست.');
      const unitCostMinor=x.unitCostMinor==null?undefined:amount(x.unitCostMinor);
      const costReason=String(x.costReason||'').trim().slice(0,300);
      if(unitCostMinor!==undefined&&(!unitCostMinor||!costReason))throw new BadRequestException('بهای تأییدشده و دلیل آن لازم است.');
      seen.add(lineId);return {lineId,quantity,restock:x.restock!==false,...(unitCostMinor!==undefined?{unitCostMinor,costReason}:{})};
    }).sort((a:any,b:any)=>a.lineId.localeCompare(b.lineId));
    const refundAccount=String(input.refundAccount||'');
    const payload={invoiceId:String(invoiceId),reason,items,refundAccount};
    const db=this.db(r),invoices=db.collection<any>('invoices'),c=db.collection<any>('local_sales_returns');
    await c.createIndex({idempotencyKey:1},{unique:true});
    let doc=await c.findOne({idempotencyKey:key});
    if(!doc){
      const invoice=await invoices.findOne({_id:invoiceId,'marketplaceSource.provider':{$exists:false},status:{$in:['issued','partially_paid','paid']}});
      if(!invoice)throw new NotFoundException('فاکتور محلی صادرشده پیدا نشد.');
      assertWithinWindow(invoice);
      try{
        const fresh={_id:new Types.ObjectId(),number:'RET-'+new Types.ObjectId().toString().slice(-10).toUpperCase(),
          idempotencyKey:key,payload,invoiceNumber:invoice.number,customerName:invoice.customerSnapshot?.displayName,
          status:'pending',createdAt:new Date(),createdBy:r.actor.id};
        await c.insertOne(fresh);doc=fresh;
      }catch(e:any){if(e?.code!==11000)throw e;doc=await c.findOne({idempotencyKey:key});}
    }
    if(!doc||JSON.stringify(doc.payload)!==JSON.stringify(payload))throw new ConflictException('شناسه درخواست با اطلاعات متفاوت استفاده شده است.');
    return this.resume(r,String(doc._id));
  }
  async resume(r:TenantRequest,id:string) {
    const db=this.db(r),c=db.collection<any>('local_sales_returns'),invoices=db.collection<any>('invoices');
    const doc=await c.findOne({_id:objectId(id)});
    if(!doc)throw new NotFoundException('برگشت پیدا نشد.');
    if(doc.status==='completed')return doc;
    if(doc.status==='rejected')throw new ConflictException('درخواست برگشت رد شده است.');
    const invoiceId=objectId(doc.payload.invoiceId);
    await invoices.updateOne({_id:invoiceId,'marketplaceSource.provider':{$exists:false},
      status:{$in:['issued','partially_paid','paid']},$or:[{returnLock:null},{returnLock:id}]},{$set:{returnLock:id}});
    const invoice=await invoices.findOne({_id:invoiceId});
    if(invoice?.returnAppliedIds?.includes(id)){
      await invoices.updateOne({_id:invoiceId,returnLock:id,returnAppliedIds:id},{$unset:{returnLock:''}});
      await c.updateOne({_id:doc._id},{$set:{status:'completed',completedAt:new Date()}});
      return c.findOne({_id:doc._id});
    }
    if(!invoice||invoice.returnLock!==id||invoice.marketplaceSource?.provider)
      throw new ConflictException('فاکتور درگیر برگشت دیگری است یا محلی نیست.');
    let plan=doc.plan;
    if(!plan){
      try {
        assertWithinWindow(invoice);
        if(invoice.currencyCode!=='IRR')throw new BadRequestException('برگشت فعلاً فقط برای فاکتور ریالی پشتیبانی می‌شود.');
        await this.treasury.assertLocalPosting(r);
        const lines:any[]=[];
        for(const x of doc.payload.items){
          const item=invoice.items.find((i:any)=>String(i._id)===x.lineId);
          if(!item)throw new BadRequestException('ردیف فاکتور پیدا نشد.');
          const previous=Number(invoice.returnedQuantities?.[x.lineId]||0),next=qty(previous+x.quantity),original=Number(item.quantity);
          if(next>original+0.0000001)throw new BadRequestException('مقدار برگشت از مانده ردیف بیشتر است.');
          const movement=await db.collection<any>('inventory_movements').findOne({
            idempotencyKey:'invoice:'+String(invoice._id)+':'+invoice.issueAttemptId+':'+x.lineId,status:'applied',type:'sale'});
          if(!movement)throw new ConflictException('گردش فروش مبدأ برای تعیین بهای برگشت پیدا نشد.');
          const base=qty(returnSlice(Math.round(Number(item.baseQuantity)*1e6),previous,next,original)/1e6);
          if(base<=0)throw new BadRequestException('مقدار پایه برگشت بسیار کوچک است.');
          const discount=returnSlice(amount(item.discountMinor),previous,next,original);
          const net=amount(Number(item.grossMinor)-Number(item.discountMinor));
          const gross=returnSlice(net,previous,next,original)+discount;
          const tax=returnSlice(amount(item.taxMinor),previous,next,original);
          const originalCost=amount(movement.unitCostMinor??0);
          const manual=x.restock&&originalCost===0;
          if(manual&&(!x.unitCostMinor||!x.costReason))throw new BadRequestException('برای کالای بدون بهای مبدأ، بهای تأییدشده هر واحد پایه و دلیل آن را وارد کنید.');
          if(manual)await this.treasury.ensureReturnValuationAccount(r);
          const cost=manual?x.unitCostMinor:originalCost;
          const cogs=x.restock&&!manual?returnSlice(Math.round(Number(item.baseQuantity)*cost),previous,next,original):0;
          const valuation=manual?Math.round(base*cost):0;
          if(!Number.isSafeInteger(valuation))throw new BadRequestException('ارزش موجودی خارج از محدوده معتبر است.');
          lines.push({...x,productId:String(item.productId),warehouseId:String(item.warehouseId||invoice.warehouseId),
            next,base,gross,discount,tax,cost,cogs,valuation});
        }
        const sum=(field:string)=>lines.reduce((s,l)=>s+Number(l[field]),0);
        const gross=sum('gross'),discount=sum('discount'),tax=sum('tax'),cogs=sum('cogs'),valuation=sum('valuation'),total=gross-discount+tax;
        if(!Number.isSafeInteger(total)||total<0)throw new BadRequestException('مبلغ برگشت معتبر نیست.');
        const credit=Math.min(total,Number(invoice.dueMinor)),refund=total-credit;
        if(refund>Number(invoice.paidMinor))throw new ConflictException('مانده پرداخت فاکتور کافی نیست.');
        if(refund>0)await this.treasury.validateReturnRefund(r,doc.payload.refundAccount,invoice.currencyCode,refund);
        plan={lines,gross,discount,tax,cogs,valuation,total,credit,refund,currencyCode:invoice.currencyCode,effectiveAt:new Date()};
        await c.updateOne({_id:doc._id,plan:{$exists:false}},{$set:{plan}});
        plan=(await c.findOne({_id:doc._id}))!.plan;
      }catch(e){
        // No effects have been posted before a plan is persisted.
        const latest=await c.findOne({_id:doc._id});
        if(!latest?.plan){
          const rejected=await c.updateOne({_id:doc._id,plan:{$exists:false}},{$set:{status:'rejected'}});
          if(rejected.modifiedCount)await invoices.updateOne({_id:invoiceId,returnLock:id},{$unset:{returnLock:''}});
        }
        throw e;
      }
    }
    for(const l of plan.lines){
      if(!l.restock)continue;
      await this.inventory.postMovement(r,{productId:l.productId,warehouseId:l.warehouseId,type:'return',
        quantityDeltaBase:l.base,unitCostMinor:l.cost,idempotencyKey:'sales-return:'+id+':'+l.lineId,
        referenceType:'sales_return',referenceId:id,reason:doc.payload.reason,actorId:r.actor.id,localOnly:true});
    }
    await this.treasury.postSalesReturn(r,{id,number:doc.number,invoiceId:String(invoiceId),customerId:String(invoice.customerId),
      refundAccount:doc.payload.refundAccount,plan});
    const quantities={...(invoice.returnedQuantities||{})};
    for(const l of plan.lines)quantities[l.lineId]=l.next;
    const due=Number(invoice.dueMinor)-plan.credit,paid=Number(invoice.paidMinor)-plan.refund;
    await invoices.updateOne({_id:invoiceId,returnLock:id},{$set:{returnedQuantities:quantities,dueMinor:due,paidMinor:paid,
      status:due===0?'paid':paid>0?'partially_paid':'issued'},$inc:{returnedMinor:plan.total},
      $addToSet:{returnAppliedIds:id},$unset:{returnLock:''}});
    await c.updateOne({_id:doc._id},{$set:{status:'completed',completedAt:new Date()}});
    return c.findOne({_id:doc._id});
  }
}
