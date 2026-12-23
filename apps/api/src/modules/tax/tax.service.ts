import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Types, isObjectIdOrHexString } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';

const str=(v:unknown)=>String(v??'').trim();
const digits=(v:unknown,n:number)=>new RegExp('^\\d{'+n+'}$').test(str(v));
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function id(v:string){if(!isObjectIdOrHexString(v))throw new BadRequestException('شناسه معتبر نیست.');return new Types.ObjectId(v);}
function date(v:unknown){
  const s=str(v);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)
    throw new BadRequestException('تاریخ معتبر نیست.');
  return s;
}

@Injectable()
export class TaxService {
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  async configuration(r:TenantRequest){
    const db=this.db(r);
    const [seller,products]=await Promise.all([
      db.collection<any>('tax_settings').findOne({_id:'seller'}),
      db.collection<any>('tax_product_mappings').find().sort({productId:1}).toArray()
    ]);
    return {seller,products};
  }
  async seller(r:TenantRequest,b:any){
    const memoryId=str(b.memoryId).toUpperCase(),economicCode=str(b.economicCode),postalCode=str(b.postalCode),branchCode=str(b.branchCode);
    if(!/^[A-Z0-9]{6}$/.test(memoryId)||!digits(economicCode,14)||!digits(postalCode,10)||!branchCode||branchCode.length>20)
      throw new BadRequestException('شناسه حافظه، کد اقتصادی، کد پستی و شعبه معتبر لازم است.');
    const doc={memoryId,economicCode,postalCode,branchCode,updatedAt:new Date(),updatedBy:r.actor.id};
    await this.db(r).collection<any>('tax_settings').updateOne({_id:'seller'},{$set:doc},{upsert:true});
    return doc;
  }
  async mapping(r:TenantRequest,b:any){
    const db=this.db(r),sku=str(b.sku);
    const product=sku?await db.collection<any>('business_products').findOne({sku}):
      await db.collection<any>('business_products').findOne({_id:id(str(b.productId))});
    if(!product)throw new NotFoundException('کالا پیدا نشد.');
    const productId=product._id,taxCode=str(b.taxCode),unitCode=str(b.unitCode),taxUnitCode=str(b.taxUnitCode),rate=Number(b.rateBps);
    const validFrom=date(b.validFrom),basis=str(b.basis);
    if(!digits(taxCode,13)||!/^\d{1,10}$/.test(taxUnitCode)||!unitCode||unitCode.length>30||!Number.isSafeInteger(rate)||rate<0||rate>10000||!basis||basis.length>300)
      throw new BadRequestException('شناسه کالا، واحد، نرخ و مستند نرخ لازم است.');
    const c=db.collection<any>('tax_product_mappings');
    await c.createIndex({productId:1,validFrom:1},{unique:true});
    const doc={productId,validFrom,taxCode,unitCode,taxUnitCode,rateBps:rate,basis,updatedAt:new Date(),updatedBy:r.actor.id};
    await c.updateOne({productId,validFrom},{$set:doc},{upsert:true});
    return doc;
  }
  async list(r:TenantRequest,page=1){
    const db=this.db(r),p=Math.max(1,Math.min(100000,Math.floor(page)||1));
    const c=db.collection<any>('invoices'),filter={status:{$in:['issued','partially_paid','paid','void']}};
    const [invoices,total]=await Promise.all([c.find(filter,{projection:{number:1,status:1,totalMinor:1,currencyCode:1,issuedAt:1,marketplaceSource:1}})
      .sort({_id:-1}).skip((p-1)*50).limit(50).toArray(),c.countDocuments(filter)]);
    const reviews=await db.collection<any>('tax_reviews').find({invoiceId:{$in:invoices.map(x=>String(x._id))}})
      .sort({createdAt:-1}).toArray();
    const latest=new Map<string,any>();
    for(const review of reviews)if(!latest.has(review.invoiceId))latest.set(review.invoiceId,review);
    return {page:p,total,items:invoices.map(x=>({...x,review:latest.get(String(x._id))||null}))};
  }
  async prepare(r:TenantRequest,invoiceId:string,b:any){
    const db=this.db(r),invoice=await db.collection<any>('invoices').findOne({_id:id(invoiceId)});
    if(!invoice)throw new NotFoundException('فاکتور پیدا نشد.');
    if(!['issued','partially_paid','paid','void'].includes(invoice.status))throw new ConflictException('فاکتور هنوز صادر نشده است.');
    const classification=str(b.classification||'required'),basis=str(b.basis),evidence=str(b.evidence),type=Number(b.invoiceType||2);
    if(!['required','outside_scope'].includes(classification)||![1,2].includes(type)||basis.length>500||
      (classification==='outside_scope'&&(basis.length<10||!evidence||evidence.length>300)))throw new BadRequestException('طبقه‌بندی و مستند قانونی معتبر لازم است.');
    const seller=await db.collection<any>('tax_settings').findOne({_id:'seller'}),issues:string[]=[];
    const issued=new Date(invoice.issuedAt||invoice.createdAt);
    if(!Number.isFinite(+issued))throw new ConflictException('تاریخ صدور فاکتور معتبر نیست.');
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(issued);
    const day=['year','month','day'].map(t=>parts.find(p=>p.type===t)?.value).join('-');
    if(!seller)issues.push('مشخصات مؤدی ثبت نشده است.');
    if(invoice.currencyCode!=='IRR')issues.push('تبدیل ارز به ریال بررسی نشده است.');
    if(invoice.status==='void'||Number(invoice.returnedMinor||0)>0)issues.push('ابطال یا برگشت نیازمند صورتحساب ارجاعی است.');
    if(invoice.marketplaceSource)issues.push('مالکیت و مبنای گزارش سفارش دهات باید جداگانه بررسی شود.');
    const buyer=invoice.customerSnapshot||{};
    if(type===1&&(!digits(buyer.economicCode,12)&&!digits(buyer.economicCode,14)))issues.push('کد اقتصادی خریدار برای نوع اول بررسی شود.');
    if(type===1&&(!buyer.address||!buyer.nationalId))issues.push('شناسه و نشانی خریدار ناقص است.');
    const lines=[];
    for(const item of invoice.items||[]){
      const mapping=await db.collection<any>('tax_product_mappings').findOne({
        productId:item.productId,validFrom:{$lte:day},unitCode:item.unitCode
      },{sort:{validFrom:-1}});
      if(!mapping)issues.push('شناسه یا نرخ معتبر کالا ثبت نشده است.');
      else if(mapping.rateBps!==item.taxRateBps)issues.push('نرخ فاکتور با نرخ ثبت‌شده کالا متفاوت است.');
      if(![item.grossMinor,item.discountMinor,item.taxMinor,item.totalMinor].every(Number.isSafeInteger)||
        item.grossMinor-item.discountMinor+item.taxMinor!==item.totalMinor||
        Math.round((item.grossMinor-item.discountMinor)*item.taxRateBps/10000)!==item.taxMinor)issues.push('جمع ردیف معتبر نیست.');
      lines.push({productId:String(item.productId),name:item.name,quantity:item.quantity,unitCode:item.unitCode,
        taxCode:mapping?.taxCode||null,taxUnitCode:mapping?.taxUnitCode||null,rateBps:item.taxRateBps,grossMinor:item.grossMinor,
        discountMinor:item.discountMinor,taxMinor:item.taxMinor,totalMinor:item.totalMinor});
    }
    const totals=lines.reduce((s,l)=>({gross:s.gross+l.grossMinor,discount:s.discount+l.discountMinor,
      tax:s.tax+l.taxMinor,total:s.total+l.totalMinor}),{gross:0,discount:0,tax:0,total:0});
    if(!lines.length||!Object.values(totals).every(Number.isSafeInteger)||totals.gross!==invoice.subtotalMinor||
      totals.discount!==invoice.discountMinor||totals.tax!==invoice.taxMinor||totals.total!==invoice.totalMinor)
      issues.push('جمع فاکتور با ردیف‌ها مطابقت ندارد.');
    const snapshot={invoiceId,number:invoice.number,issuedAt:issued.toISOString(),currencyCode:invoice.currencyCode,
      classification,basis,evidence,invoiceType:type,seller:seller?{memoryId:seller.memoryId,economicCode:seller.economicCode,
        postalCode:seller.postalCode,branchCode:seller.branchCode}:null,
      buyer:{displayName:buyer.displayName,nationalId:buyer.nationalId,economicCode:buyer.economicCode,address:buyer.address},
      lines,totals,issues:[...new Set(issues)]};
    const digest=hash(snapshot);
    const c=db.collection<any>('tax_reviews');
    await c.createIndex({invoiceId:1,digest:1},{unique:true});
    const doc={_id:new Types.ObjectId(),invoiceId,digest,snapshot,status:'review_pending',createdAt:new Date(),createdBy:r.actor.id};
    try{await c.insertOne(doc);return doc;}catch(e:any){if(e?.code!==11000)throw e;return c.findOne({invoiceId,digest});}
  }
  async review(r:TenantRequest,reviewId:string,b:any){
    const c=this.db(r).collection<any>('tax_reviews'),_id=id(reviewId),note=str(b.note);
    if(note.length<10||note.length>500)throw new BadRequestException('شرح بررسی مستند لازم است.');
    const doc=await c.findOne({_id});
    if(!doc)throw new NotFoundException('بررسی پیدا نشد.');
    if(doc.status!=='review_pending')throw new ConflictException('این نسخه قبلاً بررسی شده است.');
    if(doc.snapshot.classification==='outside_scope'&&doc.createdBy===r.actor.id)
      throw new ConflictException('عدم شمول نیازمند بررسی کاربر مجاز دیگری است.');
    if(doc.snapshot.classification==='required'&&doc.snapshot.issues.length)
      throw new ConflictException('ابتدا خطاهای اطلاعات را رفع کنید.');
    const updated=await c.findOneAndUpdate({_id,status:'review_pending'},{$set:{status:'reviewed',
      reviewNote:note,reviewedAt:new Date(),reviewedBy:r.actor.id}},{returnDocument:'after'});
    if(!updated)throw new ConflictException('وضعیت تغییر کرده است.');
    return updated;
  }
  async exportReview(r:TenantRequest,reviewId:string){
    const doc=await this.db(r).collection<any>('tax_reviews').findOne({_id:id(reviewId),status:'reviewed'});
    if(!doc)throw new NotFoundException('نسخه بررسی‌شده پیدا نشد.');
    if(doc.snapshot.classification!=='required'||doc.snapshot.issues.length)
      throw new ConflictException('این نسخه برای خروجی بررسی صورتحساب مناسب نیست.');
    const current=await this.prepare(r,doc.invoiceId,{classification:doc.snapshot.classification,
      basis:doc.snapshot.basis,evidence:doc.snapshot.evidence,invoiceType:doc.snapshot.invoiceType});
    if(current?.digest!==doc.digest)throw new ConflictException('اطلاعات تغییر کرده است؛ نسخه جدید را بررسی کنید.');
    return {format:'dehaat-tax-review-v1',officialSubmissionFile:false,digest:doc.digest,
      reviewedAt:doc.reviewedAt,reviewedBy:doc.reviewedBy,reviewNote:doc.reviewNote,snapshot:doc.snapshot};
  }
}
