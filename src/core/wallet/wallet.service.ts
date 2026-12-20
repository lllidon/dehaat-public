import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { WalletAccountType, WalletDocumentType, WalletOperationStatus, WalletOperationType, WalletOwnerType, WalletStatus, WalletWithdrawalStatus } from './domain/wallet.enums';
import { ownedProducerOrganizationIds } from '../identity/application/producer-owner-scope';
import { convertMinorUnits } from './domain/wallet-money';
import { WalletAuditEventRecord, WalletCurrencyRecord, WalletExchangeRateRecord, WalletFinancialDocumentRecord, WalletLedgerAccountRecord, WalletOperationRecord, WalletRecord, WalletTransactionRecord, WalletWithdrawalRequestRecord, WalletDocumentCounterRecord } from './infrastructure/persistence/wallet.schema';

type Actor={actorType:'user'|'service'|'system';actorId?:string|null};
type Delta={walletId:string;availableDelta:number;reservedDelta:number;amountMinor:number;direction:'credit'|'debit'|'move'};
type JournalInput={accountKey:string;accountCode:string;accountName:string;accountType:WalletAccountType;normalSide:'debit'|'credit';currencyCode:string;walletId?:string|null;debitMinor:number;creditMinor:number;description?:string};
@Injectable()
export class WalletService implements OnModuleInit {
 private readonly logger=new Logger(WalletService.name);
 async onModuleInit(){const pending=await this.operations.find({status:WalletOperationStatus.PENDING}).sort({createdAt:1}).limit(500).lean().exec();for(let pass=0;pass<3&&pending.length;pass++){let progressed=0;for(const op of pending){try{await this.operation(op.payload,op.idempotencyKey,{actorType:op.actorType as any,actorId:op.createdBy?String(op.createdBy):null});progressed++;}catch(e:any){this.logger.warn(`Pending wallet operation ${op.idempotencyKey} awaits recovery: ${e?.message??'unknown error'}`);}}if(progressed===0)break;}
 const posted=await this.operations.find({status:WalletOperationStatus.POSTED}).select('_id').lean().exec();if(posted.length)await this.wallets.updateMany({lockOperationId:{$in:posted.map((x:any)=>x._id)}},{$set:{lockOperationId:null}}).exec();
 }
 constructor(
  @InjectModel(WalletRecord.name) private wallets:Model<WalletRecord>,
  @InjectModel(WalletCurrencyRecord.name) private currencies:Model<WalletCurrencyRecord>,
  @InjectModel(WalletLedgerAccountRecord.name) private accounts:Model<WalletLedgerAccountRecord>,
  @InjectModel(WalletFinancialDocumentRecord.name) private documents:Model<WalletFinancialDocumentRecord>,
  @InjectModel(WalletTransactionRecord.name) private transactions:Model<WalletTransactionRecord>,
  @InjectModel(WalletOperationRecord.name) private operations:Model<WalletOperationRecord>,
  @InjectModel(WalletExchangeRateRecord.name) private rates:Model<WalletExchangeRateRecord>,
  @InjectModel(WalletWithdrawalRequestRecord.name) private withdrawals:Model<WalletWithdrawalRequestRecord>,
  @InjectModel(WalletAuditEventRecord.name) private audit:Model<WalletAuditEventRecord>,
  @InjectModel(WalletDocumentCounterRecord.name) private counters:Model<WalletDocumentCounterRecord>,
 ){}

 private oid(value:string){if(!Types.ObjectId.isValid(value))throw new BadRequestException('A valid ObjectId is required.');return new Types.ObjectId(value);}
 private positiveAmount(value:number){if(!Number.isSafeInteger(value)||value<=0)throw new BadRequestException('amountMinor must be a positive safe integer.');}
 private async auditEvent(action:string,resourceType:string,resourceId:string,actor:Actor,before?:any,after?:any){await this.audit.create({action,resourceType,resourceId,actorId:actor.actorId?this.oid(actor.actorId):null,actorType:actor.actorType,before:before??null,after:after??null,occurredAt:new Date()});}
 async listCurrencies(){return this.currencies.find().sort({isBase:-1,code:1}).lean().exec();}
 async createCurrency(b:any,actor:Actor){const code=String(b.code).toUpperCase();if(b.isBase&&await this.currencies.exists({isBase:true}))throw new ConflictException('A base currency is already configured.');try{const d=await this.currencies.create({...b,code});await this.auditEvent('currency.created','currency',code,actor,null,{code,name:d.name,decimals:d.decimals});return d;}catch(e:any){if(e?.code===11000)throw new ConflictException('Currency code already exists.');throw e;}}
 async updateCurrency(code:string,b:any,actor:Actor){const current=await this.currencies.findOne({code:code.toUpperCase()}).exec();if(!current)throw new NotFoundException('Currency not found.');if(b.code)throw new BadRequestException('Currency code is immutable.');if(b.isBase===true&&!current.isBase&&await this.currencies.exists({isBase:true}))throw new ConflictException('A base currency is already configured.');const before={name:current.name,symbol:current.symbol,decimals:current.decimals,isBase:current.isBase,isActive:current.isActive};if(b.decimals!==undefined&&b.decimals!==current.decimals&&await this.wallets.exists({currencyCode:current.code}))throw new ConflictException('Currency precision cannot change after wallets have been created.');const d=await this.currencies.findByIdAndUpdate(current._id,{$set:b},{returnDocument: 'after',runValidators:true}).exec();await this.auditEvent('currency.updated','currency',current.code,actor,before,b);return d;}
 async createWallet(b:any,actor:Actor){const currencyCode=String(b.currencyCode).toUpperCase();const currency=await this.currencies.findOne({code:currencyCode,isActive:true}).lean().exec();if(!currency)throw new BadRequestException('Currency is unavailable.');const ownerId=this.oid(b.ownerId);try{const wallet=await this.wallets.create({ownerType:b.ownerType,ownerId,currencyCode,createdBy:actor.actorId?this.oid(actor.actorId):null});await this.ensureWalletAccounts(wallet as any);await this.auditEvent('wallet.created','wallet',String(wallet._id),actor,null,{ownerType:b.ownerType,ownerId:String(ownerId),currencyCode});return this.publicWallet(wallet);}catch(e:any){if(e?.code===11000)throw new ConflictException('A wallet for this owner and currency already exists.');throw e;}}
 async findWallet(ownerType:string,ownerId:string,currencyCode:string){const wallet=await this.wallets.findOne({ownerType:ownerType as WalletOwnerType,ownerId:this.oid(ownerId),currencyCode:currencyCode.toUpperCase()}).lean().exec();if(!wallet)throw new NotFoundException('Wallet not found.');return this.publicWallet(wallet);}
 async getOrCreateWallet(ownerType:string,ownerId:string,currencyCode:string,actor:Actor={actorType:'system'}){try{return await this.findWallet(ownerType,ownerId,currencyCode);}catch(error:any){if(!(error instanceof NotFoundException))throw error;}try{return await this.createWallet({ownerType,ownerId,currencyCode},{actorType:actor.actorType,actorId:actor.actorId??null});}catch(error:any){if(error instanceof ConflictException)return this.findWallet(ownerType,ownerId,currencyCode);throw error;}}
 async getCustomerRialWallet(customerId:string,actor:Actor={actorType:'system'}){
  const members=await this.wallets.db.collection('member_accounts').find({customerId:this.oid(customerId),status:'active'}).limit(2).toArray();
  if(members.length>1)throw new ConflictException('چند حساب مرکزی به این مشتری متصل است.');
  const organizations=members.length===1?await ownedProducerOrganizationIds(this.wallets.db,String(members[0]._id)):[];
  if(organizations.length>1)throw new ConflictException('برای انتخاب کیف پول از بین چند سازمان تولیدکننده با پشتیبانی تماس بگیرید.');
  return organizations.length===1?this.getOrCreateWallet('organization',organizations[0],'IRR',actor):this.getOrCreateWallet('customer',customerId,'IRR',actor);
 }
 async getWallet(id:string){const w=await this.wallets.findById(this.oid(id)).lean().exec();if(!w)throw new NotFoundException('Wallet not found.');return this.publicWallet(w);}
 async listWallets(q:any={}){const filter:any={};if(q.ownerType)filter.ownerType=q.ownerType;if(q.ownerId)filter.ownerId=this.oid(q.ownerId);if(q.currencyCode)filter.currencyCode=String(q.currencyCode).toUpperCase();if(q.status)filter.status=q.status;return this.wallets.find(filter).sort({createdAt:-1}).limit(Math.min(500,Math.max(1,Number(q.limit)||100))).lean().exec().then(rows=>rows.map(x=>this.publicWallet(x)));}
 private publicWallet(w:any){const raw=typeof w?.toObject==='function'?w.toObject():w;const {lockOperationId,lastAppliedOperationId,...safe}=raw;return {...safe,totalMinor:safe.availableMinor+safe.reservedMinor,creditAvailableMinor:safe.availableMinor+safe.creditLimitMinor};}
 private walletLine(walletId:string,bucket:'available'|'reserved',currencyCode:string,debitMinor:number,creditMinor:number):JournalInput{return {accountKey:`wallet:${walletId}:${bucket}`,accountCode:bucket==='available'?'2100':'2110',accountName:bucket==='available'?'بدهی کیف پول - موجودی آزاد':'بدهی کیف پول - موجودی رزروشده',accountType:WalletAccountType.LIABILITY,normalSide:'credit',currencyCode,walletId,debitMinor,creditMinor};}
 private systemLine(key:string,code:string,name:string,type:WalletAccountType,normalSide:'debit'|'credit',currencyCode:string,debitMinor:number,creditMinor:number):JournalInput{return {accountKey:`system:${key}`,accountCode:code,accountName:name,accountType:type,normalSide,currencyCode,debitMinor,creditMinor};}
 private async ensureWalletAccounts(w:any){await this.ensureAccount(this.walletLine(String(w._id),'available',w.currencyCode,0,0));await this.ensureAccount(this.walletLine(String(w._id),'reserved',w.currencyCode,0,0));}
 private async ensureAccount(line:JournalInput){return this.accounts.findOneAndUpdate({accountKey:line.accountKey,currencyCode:line.currencyCode},{$setOnInsert:{accountKey:line.accountKey,accountCode:line.accountCode,name:line.accountName,accountType:line.accountType,normalSide:line.normalSide,currencyCode:line.currencyCode,walletId:line.walletId?this.oid(line.walletId):null,isSystem:!line.walletId,isActive:true}},{upsert:true,returnDocument: 'after'}).exec();}
 private async getActiveWallet(id:string){const w=await this.wallets.findById(this.oid(id)).exec();if(!w)throw new NotFoundException('Wallet not found.');if(w.status===WalletStatus.CLOSED)throw new ConflictException('Wallet is closed.');return w;}
 private async operation(payload:any,idempotencyKey:string,actor:Actor){
  if(!idempotencyKey||idempotencyKey.length>160)throw new BadRequestException('A valid Idempotency-Key (1-160 chars) is required.');
  let op:any;
  try{op=await this.operations.findOneAndUpdate({idempotencyKey},{$setOnInsert:{idempotencyKey,operationType:payload.operationType,status:WalletOperationStatus.PENDING,payload,actorType:actor.actorType,createdBy:actor.actorId?this.oid(actor.actorId):null,walletChanges:[]}},{upsert:true,returnDocument: 'after'}).exec();}
  catch(e:any){if(e?.code!==11000)throw e;op=await this.operations.findOne({idempotencyKey}).exec();}
  if(!op)throw new ServiceUnavailableException('Unable to initialize wallet operation.');
  if(op.operationType!==payload.operationType||JSON.stringify(op.payload)!==JSON.stringify(payload))throw new ConflictException('Idempotency key was already used with a different operation payload.');
  if(op.status===WalletOperationStatus.POSTED)return this.documents.findById(op.documentId).lean().exec();
  if(op.status===WalletOperationStatus.FAILED)throw new ConflictException(op.errorMessage||'This wallet operation has already failed.');
  const walletIds=[...new Set((payload.deltas as Delta[]).map(x=>x.walletId))].sort();
  const locked:string[]=[];let transientLockFailure=false;
  try{
   for(const id of walletIds){const w=await this.wallets.findOneAndUpdate({_id:this.oid(id),$or:[{lockOperationId:op._id},{lockOperationId:null}]},{$set:{lockOperationId:op._id}},{returnDocument: 'after'}).exec();if(!w){transientLockFailure=true;throw new ConflictException('Wallet is busy with another financial operation. Retry with the same idempotency key.');}locked.push(id);}
   // A concurrent retry may have posted while we acquired the wallet lock.
   const fresh=await this.operations.findById(op._id).lean().exec();
   if(!fresh)throw new ServiceUnavailableException('Wallet operation disappeared.');
   if(fresh.status===WalletOperationStatus.POSTED){await this.wallets.updateMany({_id:{$in:walletIds.map(x=>this.oid(x))},lockOperationId:op._id},{$set:{lockOperationId:null}}).exec();return this.documents.findById(fresh.documentId).lean().exec();}
   if(fresh.status===WalletOperationStatus.FAILED)throw new ConflictException(fresh.errorMessage||'Wallet operation failed.');
   op=fresh;
   if(!Array.isArray(op.walletChanges)||op.walletChanges.length===0){
    const changes:any[]=[];
    for(const delta of payload.deltas as Delta[]){const w=await this.wallets.findById(this.oid(delta.walletId)).exec();if(!w)throw new NotFoundException('Wallet not found.');if(w.status===WalletStatus.CLOSED)throw new ConflictException('Wallet is closed.');if(delta.availableDelta<0&&w.status!==WalletStatus.ACTIVE&&![WalletOperationType.RELEASE,WalletOperationType.CAPTURE].includes(payload.operationType))throw new ConflictException('Frozen wallets cannot spend or reserve funds.');if(w.currencyCode!==payload.walletCurrencyCodes[delta.walletId])throw new ConflictException('Wallet currency changed during the operation.');const availableAfter=w.availableMinor+delta.availableDelta,reservedAfter=w.reservedMinor+delta.reservedDelta;if(!Number.isSafeInteger(availableAfter)||!Number.isSafeInteger(reservedAfter))throw new BadRequestException('Wallet balance exceeds supported integer precision.');if(payload.operationType===WalletOperationType.MARKETPLACE_PAYMENT&&availableAfter<0)throw new ConflictException('موجودی کیف پول برای پرداخت این سفارش کافی نیست.');if(availableAfter < -w.creditLimitMinor)throw new ConflictException('Insufficient available balance and credit limit.');if(reservedAfter<0)throw new ConflictException('Reserved balance cannot become negative.');changes.push({walletId:delta.walletId,currencyCode:w.currencyCode,ownerType:w.ownerType,ownerId:String(w.ownerId),amountMinor:delta.amountMinor,direction:delta.direction,transactionType:payload.operationType,availableBeforeMinor:w.availableMinor,availableAfterMinor:availableAfter,reservedBeforeMinor:w.reservedMinor,reservedAfterMinor:reservedAfter});}
    await this.operations.updateOne({_id:op._id,status:WalletOperationStatus.PENDING,walletChanges:{$size:0}},{$set:{walletChanges:changes}}).exec();
    const persisted=await this.operations.findById(op._id).lean().exec();
    if(!persisted?.walletChanges?.length)throw new ServiceUnavailableException('Wallet operation changes were not persisted.');
    op=persisted;
   }
   for(const c of op.walletChanges){const current=await this.wallets.findById(this.oid(c.walletId)).select('+lastAppliedOperationId').exec();if(!current)throw new NotFoundException('Wallet not found.');if(String(current.lastAppliedOperationId??'')===String(op._id))continue;const result=await this.wallets.updateOne({_id:this.oid(c.walletId),lockOperationId:op._id,lastAppliedOperationId:{$ne:op._id},availableMinor:c.availableBeforeMinor,reservedMinor:c.reservedBeforeMinor},{$set:{availableMinor:c.availableAfterMinor,reservedMinor:c.reservedAfterMinor,lastAppliedOperationId:op._id},$inc:{revision:1}}).exec();if(result.modifiedCount!==1){const latestWallet=await this.wallets.findById(this.oid(c.walletId)).select('+lastAppliedOperationId').exec();if(String(latestWallet?.lastAppliedOperationId??'')!==String(op._id))throw new ConflictException('Wallet snapshot changed unexpectedly; operation remains pending for reconciliation.');}}
   const document=await this.postDocument(op);
   for(const c of op.walletChanges){await this.transactions.updateOne({walletId:this.oid(c.walletId),operationId:op._id},{$setOnInsert:{walletId:this.oid(c.walletId),operationId:op._id,documentId:document._id,transactionType:payload.operationType,currencyCode:c.currencyCode,amountMinor:c.amountMinor,direction:c.direction,availableBeforeMinor:c.availableBeforeMinor,availableAfterMinor:c.availableAfterMinor,reservedBeforeMinor:c.reservedBeforeMinor,reservedAfterMinor:c.reservedAfterMinor,description:payload.description??null,referenceType:payload.referenceType??null,referenceId:payload.referenceId??null,occurredAt:new Date()}},{upsert:true}).exec();}
   await this.operations.updateOne({_id:op._id,status:WalletOperationStatus.PENDING},{$set:{status:WalletOperationStatus.POSTED,documentId:document._id,postedAt:new Date()}}).exec();
   await this.wallets.updateMany({_id:{$in:walletIds.map(x=>this.oid(x))},lockOperationId:op._id},{$set:{lockOperationId:null}}).exec();
   return document;
  }catch(e:any){
   if(transientLockFailure){await this.wallets.updateMany({_id:{$in:locked.map(x=>this.oid(x))},lockOperationId:op._id},{$set:{lockOperationId:null}}).exec();throw e;}
   const latest=await this.operations.findById(op._id).lean().exec();
   if(!latest?.walletChanges?.length){await this.wallets.updateMany({_id:{$in:locked.map(x=>this.oid(x))},lockOperationId:op._id},{$set:{lockOperationId:null}}).exec();await this.operations.updateOne({_id:op._id,status:WalletOperationStatus.PENDING},{$set:{status:WalletOperationStatus.FAILED,errorMessage:e?.message??'Wallet operation failed.'}}).exec();throw e;}
   throw new ServiceUnavailableException('Wallet operation is being recovered. Retry with the same idempotency key or inspect pending operations.');
  }
 }
 private async postDocument(op:any){
  const existing=await this.documents.findOne({operationId:op._id}).lean().exec();if(existing)return existing;
  const linesIn=op.payload.journalLines as JournalInput[];const totals=new Map<string,{debitMinor:number;creditMinor:number}>();
  for(const l of linesIn){if(!Number.isSafeInteger(l.debitMinor)||!Number.isSafeInteger(l.creditMinor)||l.debitMinor<0||l.creditMinor<0||(l.debitMinor>0&&l.creditMinor>0))throw new BadRequestException('Invalid journal line amount.');const t=totals.get(l.currencyCode)??{debitMinor:0,creditMinor:0};t.debitMinor+=l.debitMinor;t.creditMinor+=l.creditMinor;totals.set(l.currencyCode,t);}
  for(const [code,t] of totals)if(!Number.isSafeInteger(t.debitMinor)||!Number.isSafeInteger(t.creditMinor)||t.debitMinor!==t.creditMinor||t.debitMinor<=0)throw new BadRequestException(`Journal is not balanced for ${code}.`);
  const lines=[];for(const l of linesIn){const account=await this.ensureAccount(l);lines.push({...l,ledgerAccountId:account._id});}
  const now=new Date(),counterKey=`WFD-${now.getUTCFullYear()}${String(now.getUTCMonth()+1).padStart(2,'0')}`;const counter=await this.counters.findOneAndUpdate({key:counterKey},{$inc:{value:1},$setOnInsert:{key:counterKey}},{upsert:true,returnDocument: 'after'}).exec();
  const documentNo=`${counterKey}-${String(counter.value).padStart(6,'0')}`;
  try{return await this.documents.create({documentNo,documentType:op.payload.documentType,operationId:op._id,idempotencyKey:op.idempotencyKey,lines,currencyTotals:[...totals.entries()].map(([currencyCode,t])=>({currencyCode,...t})),status:'posted',postedAt:now,createdBy:op.createdBy,actorType:op.actorType,referenceType:op.payload.referenceType??null,referenceId:op.payload.referenceId??null,description:op.payload.description??null,metadata:op.payload.metadata??null});}
  catch(e:any){if(e?.code===11000){const doc=await this.documents.findOne({operationId:op._id}).lean().exec();if(doc)return doc;}throw e;}
 }
 private basePayload(operationType:WalletOperationType,documentType:WalletDocumentType,delta:Delta[],wallets:any[],journalLines:JournalInput[],extra:any={}){const walletCurrencyCodes:any={};for(const w of wallets)walletCurrencyCodes[String(w._id)]=w.currencyCode;return {operationType,documentType,deltas:delta,walletCurrencyCodes,journalLines,...extra};}
 async deposit(walletId:string,amountMinor:number,key:string,details:any,actor:Actor){this.positiveAmount(amountMinor);if(!details.referenceId?.trim())throw new BadRequestException('A payment or deposit referenceId is required.');const w=await this.getActiveWallet(walletId);const lines=[this.systemLine('cash-clearing','1000','وجوه نقد و درگاه‌های پرداخت',WalletAccountType.ASSET,'debit',w.currencyCode,amountMinor,0),this.walletLine(walletId,'available',w.currencyCode,0,amountMinor)];const p=this.basePayload(WalletOperationType.DEPOSIT,WalletDocumentType.DEPOSIT,[{walletId,availableDelta:amountMinor,reservedDelta:0,amountMinor,direction:'credit'}],[w],lines,{description:details.description,referenceType:details.referenceType??'payment',referenceId:details.referenceId,metadata:details.metadata});return this.operation(p,key,actor);}


 /** A liability account scoped to the order; no cash has left the platform at checkout. */
 private marketplaceClearing(orderCode:string,debitMinor:number,creditMinor:number):JournalInput{
  return this.systemLine('marketplace-order:'+orderCode,'2120','وجوه دریافتی سفارش در انتظار تسویه',WalletAccountType.LIABILITY,'credit','IRR',debitMinor,creditMinor);
 }
 /** Return the actual posted payment (never a payment status flag). Legacy captures remain readable. */
 async verifiedMarketplacePayment(orderCode:string,buyerId:string,amountMinor:number){
  this.positiveAmount(amountMinor);
  const docs=await this.documents.find({referenceType:{$in:['marketplace_order','order']},referenceId:orderCode}).lean().exec();
  const payments=docs.filter(d=>[WalletDocumentType.MARKETPLACE_PAYMENT,WalletDocumentType.RESERVATION_CAPTURE].includes(d.documentType));
  if(payments.length!==1)throw new ConflictException('سند برداشت قطعی و یکتای مشتری برای سفارش یافت نشد.');
  const document=payments[0],legacy=document.documentType===WalletDocumentType.RESERVATION_CAPTURE;
  const paymentOperation=await this.operations.findOne({_id:document.operationId,status:WalletOperationStatus.POSTED,operationType:legacy?WalletOperationType.CAPTURE:WalletOperationType.MARKETPLACE_PAYMENT}).lean().exec();
  const change=paymentOperation?.walletChanges?.find((c:any)=>c.direction==='debit'&&c.currencyCode==='IRR'&&c.amountMinor===amountMinor);
  const metadata=paymentOperation?.payload?.metadata;
  const personal=change?.ownerType==='customer'&&String(change.ownerId)===buyerId;
  const shared=!legacy&&change?.ownerType==='organization'&&metadata?.buyerId===buyerId&&metadata?.walletId===String(change.walletId)&&metadata?.amountMinor===amountMinor;
  if(!change||(!personal&&!shared)||(!legacy&&metadata?.buyerId!==buyerId))throw new ConflictException('کیف پول پرداخت‌کننده با سفارش مطابقت ندارد.');
  const walletId=String(change.walletId);
  const debitKey=`wallet:${walletId}:${legacy?'reserved':'available'}`;
  const creditKey=legacy?'system:cash-clearing':`system:marketplace-order:${orderCode}`;
  if(document.lines.length!==2||
   !document.lines.some(l=>l.accountKey===debitKey&&l.currencyCode==='IRR'&&l.debitMinor===amountMinor&&l.creditMinor===0)||
   !document.lines.some(l=>l.accountKey===creditKey&&l.currencyCode==='IRR'&&l.creditMinor===amountMinor&&l.debitMinor===0)||
   !await this.operations.exists({_id:document.operationId,status:WalletOperationStatus.POSTED,operationType:legacy?WalletOperationType.CAPTURE:WalletOperationType.MARKETPLACE_PAYMENT}))
   throw new ConflictException('سند پرداخت با کیف پول مشتری یا مبلغ سفارش مطابقت ندارد.');
  const transaction=await this.transactions.findOne({operationId:document.operationId,walletId:this.oid(walletId),documentId:document._id,direction:'debit',currencyCode:'IRR',amountMinor}).lean().exec();
  if(!transaction || (legacy?transaction.reservedBeforeMinor-transaction.reservedAfterMinor:transaction.availableBeforeMinor-transaction.availableAfterMinor)!==amountMinor)
   throw new ConflictException('گردش حساب برداشت مشتری هنوز قطعی نشده است.');
  if(legacy){
   const reservations=docs.filter(d=>d.documentType===WalletDocumentType.RESERVATION);
   if(reservations.length!==1||!reservations[0].lines.some(l=>l.accountKey===`wallet:${walletId}:available`&&l.currencyCode==='IRR'&&l.debitMinor===amountMinor&&l.creditMinor===0)||
      !await this.operations.exists({_id:reservations[0].operationId,status:WalletOperationStatus.POSTED,operationType:WalletOperationType.RESERVE}))
    throw new ConflictException('رزرو اولیه پرداخت قدیمی قابل تطبیق نیست.');
  }
  return {document,legacy,documents:docs,walletId};
 }
 /** Charge a new checkout in one durable wallet operation; retries reuse the same order key. */
 async chargeMarketplaceOrder(input:{orderCode:string;buyerId:string;amountMinor:number},actor:Actor){
  const {orderCode,buyerId,amountMinor}=input;
  this.positiveAmount(amountMinor);
  const key=`marketplace-order:${orderCode}:payment:v1`;
  const existing=await this.operations.findOne({idempotencyKey:key}).lean().exec();
  if(existing){
   const m=existing.payload.metadata;
   if(existing.operationType!==WalletOperationType.MARKETPLACE_PAYMENT||m?.buyerId!==buyerId||m?.amountMinor!==amountMinor)throw new ConflictException('اطلاعات عملیات پرداخت با سفارش مطابقت ندارد.');
   if(existing.status===WalletOperationStatus.FAILED&&!existing.walletChanges?.length){
    await this.operations.updateOne({_id:existing._id,status:WalletOperationStatus.FAILED,walletChanges:{$size:0}},{$set:{status:WalletOperationStatus.PENDING},$unset:{errorMessage:1}}).exec();
   }
   await this.operation(existing.payload,key,actor);
   return (await this.verifiedMarketplacePayment(orderCode,buyerId,amountMinor)).document;
  }
  const wallet=await this.getCustomerRialWallet(buyerId,actor);
  const walletId=String(wallet._id);
  // Never start a second payment format over an old reserve/capture or existing debit.
  const prior=await this.documents.find({referenceType:{$in:['marketplace_order','order']},referenceId:orderCode}).lean().exec();
  if(prior.some(d=>[WalletDocumentType.MARKETPLACE_PAYMENT,WalletDocumentType.RESERVATION_CAPTURE].includes(d.documentType))){
   return (await this.verifiedMarketplacePayment(orderCode,buyerId,amountMinor)).document;
  }
  if(prior.some(d=>d.documentType===WalletDocumentType.RESERVATION))
   throw new ConflictException('رزرو مالی قدیمی سفارش باید قبل از برداشت جدید بررسی شود.');
  if(wallet.status!=='active')throw new ConflictException('کیف پول فعال نیست.');
  if(wallet.availableMinor<amountMinor)throw new ConflictException('موجودی کیف پول برای پرداخت این سفارش کافی نیست.');
  const lines=[this.walletLine(walletId,'available','IRR',amountMinor,0),this.marketplaceClearing(orderCode,0,amountMinor)];
  const payload=this.basePayload(WalletOperationType.MARKETPLACE_PAYMENT,WalletDocumentType.MARKETPLACE_PAYMENT,
   [{walletId,availableDelta:-amountMinor,reservedDelta:0,amountMinor,direction:'debit'}],[wallet],lines,
   {description:`پرداخت سفارش ${orderCode} از کیف پول مشتری`,referenceType:'marketplace_order',referenceId:orderCode,metadata:{orderCode,buyerId,amountMinor,walletId}});
  await this.operation(payload,key,actor);
  return (await this.verifiedMarketplacePayment(orderCode,buyerId,amountMinor)).document;
 }

 /** Credit the producer against the order liability, or the legacy verified cash-clearing capture. */
 async settleProducerSale(input:{orderCode:string;buyerId:string;producerId:string;paidMinor:number;amountMinor:number},actor:Actor){
  const {orderCode,buyerId,producerId,paidMinor,amountMinor}=input;
  this.positiveAmount(paidMinor);this.positiveAmount(amountMinor);
  if(amountMinor>paidMinor)throw new ConflictException('Producer settlement exceeds captured payment.');
  const key=`marketplace-order:${orderCode}:producer-sale:v1`;
  const existing=await this.operations.findOne({idempotencyKey:key}).lean().exec();
  if(existing){
   const m=existing.payload.metadata;
   if(existing.operationType!==WalletOperationType.PRODUCER_SALE_SETTLEMENT||m?.producerId!==producerId||m?.buyerId!==buyerId||m?.paidMinor!==paidMinor||m?.amountMinor!==amountMinor)throw new ConflictException('Producer settlement payload differs from the original operation.');
   // FAILED operations with no wallet changes never moved funds; replay is safe.
   if(existing.status===WalletOperationStatus.FAILED&&!existing.walletChanges?.length){
    await this.operations.updateOne({_id:existing._id,status:WalletOperationStatus.FAILED,walletChanges:{$size:0}},{$set:{status:WalletOperationStatus.PENDING},$unset:{errorMessage:1}}).exec();
   }
   return this.operation(existing.payload,key,actor);
  }
  const {document:capture,legacy,documents}=await this.verifiedMarketplacePayment(orderCode,buyerId,paidMinor);
  const producerWallets=await this.wallets.find({ownerType:WalletOwnerType.ORGANIZATION,ownerId:this.oid(producerId)}).select('_id').lean().exec();
  const producerWalletIds=new Set(producerWallets.map(x=>String(x._id)));
  if(documents.some(d=>d.lines.some(l=>l.walletId&&producerWalletIds.has(String(l.walletId))&&l.creditMinor>0)))
   throw new ConflictException('An existing order-linked producer credit requires finance reconciliation before settlement.');
  const wallet=await this.getOrCreateWallet('organization',producerId,'IRR',actor);
  const walletId=String(wallet._id);
  const lines=[legacy?this.systemLine('cash-clearing','1000','وجوه نقد و درگاه‌های پرداخت',WalletAccountType.ASSET,'debit','IRR',amountMinor,0):this.marketplaceClearing(orderCode,amountMinor,0),
   this.walletLine(walletId,'available','IRR',0,amountMinor)];
  const payload=this.basePayload(WalletOperationType.PRODUCER_SALE_SETTLEMENT,WalletDocumentType.PRODUCER_SALE_SETTLEMENT,
   [{walletId,availableDelta:amountMinor,reservedDelta:0,amountMinor,direction:'credit'}],[wallet],lines,
   {description:`تسویه فروش تولیدکننده بابت سفارش ${orderCode}`,referenceType:'marketplace_order',referenceId:orderCode,
    metadata:{orderCode,producerId,buyerId,paidMinor,amountMinor,captureDocumentId:String(capture._id)}});
  return this.operation(payload,key,actor);
 }
 /** Settle one verified delivered order's freight to the driver's account wallet. */
 async settleDriverFreight(input:{orderCode:string;buyerId:string;driverCustomerId:string;driverMemberId:string;paidMinor:number;amountMinor:number},actor:Actor){
  const {orderCode,buyerId,driverCustomerId,driverMemberId,paidMinor,amountMinor}=input;
  this.positiveAmount(paidMinor);this.positiveAmount(amountMinor);
  if(amountMinor>paidMinor)throw new ConflictException('Driver freight exceeds captured payment.');
  const key=`marketplace-order:${orderCode}:driver-freight:v1`;
  const existing=await this.operations.findOne({idempotencyKey:key}).lean().exec();
  if(existing){
   const m=existing.payload.metadata;
   if(existing.operationType!==WalletOperationType.DRIVER_FREIGHT_SETTLEMENT||m?.buyerId!==buyerId||m?.driverCustomerId!==driverCustomerId||m?.driverMemberId!==driverMemberId||m?.paidMinor!==paidMinor||m?.amountMinor!==amountMinor)throw new ConflictException('Driver settlement payload differs from the original operation.');
   if(existing.status===WalletOperationStatus.FAILED&&!existing.walletChanges?.length){
    await this.operations.updateOne({_id:existing._id,status:WalletOperationStatus.FAILED,walletChanges:{$size:0}},{$set:{status:WalletOperationStatus.PENDING},$unset:{errorMessage:1}}).exec();
   }
   return this.operation(existing.payload,key,actor);
  }
  const {document:capture,legacy,documents}=await this.verifiedMarketplacePayment(orderCode,buyerId,paidMinor);
  const allowedDocuments=[WalletDocumentType.MARKETPLACE_PAYMENT,WalletDocumentType.RESERVATION,WalletDocumentType.RESERVATION_CAPTURE,WalletDocumentType.PRODUCER_SALE_SETTLEMENT];
  if(documents.some(d=>!allowedDocuments.includes(d.documentType)))throw new ConflictException('Order financial history requires reconciliation before driver settlement.');
  if(!legacy){
   const debited=documents.flatMap(d=>d.lines).filter(l=>l.accountKey===`system:marketplace-order:${orderCode}`&&l.currencyCode==='IRR').reduce((n,l)=>n+l.debitMinor,0);
   if(!Number.isSafeInteger(debited)||debited+amountMinor>paidMinor)throw new ConflictException('Driver settlement exceeds remaining order funds.');
  }
  const wallet=await this.getCustomerRialWallet(driverCustomerId,actor);
  const walletId=String(wallet._id);
  if(documents.some(d=>d.lines.some(l=>l.walletId&&String(l.walletId)===walletId&&l.creditMinor>0)))
   throw new ConflictException('An existing order-linked credit to this wallet requires finance reconciliation.');
  const lines=[legacy?this.systemLine('cash-clearing','1000','وجوه نقد و درگاه‌های پرداخت',WalletAccountType.ASSET,'debit','IRR',amountMinor,0):this.marketplaceClearing(orderCode,amountMinor,0),
   this.walletLine(walletId,'available','IRR',0,amountMinor)];
  const payload=this.basePayload(WalletOperationType.DRIVER_FREIGHT_SETTLEMENT,WalletDocumentType.DRIVER_FREIGHT_SETTLEMENT,
   [{walletId,availableDelta:amountMinor,reservedDelta:0,amountMinor,direction:'credit'}],[wallet],lines,
   {description:`تسویه کرایه حمل سفارش ${orderCode}`,referenceType:'marketplace_order',referenceId:orderCode,
    metadata:{orderCode,buyerId,driverCustomerId,driverMemberId,paidMinor,amountMinor,captureDocumentId:String(capture._id)}});
  return this.operation(payload,key,actor);
 }
 async transfer(b:any,actor:Actor){this.positiveAmount(b.amountMinor);if(b.fromWalletId===b.toWalletId)throw new BadRequestException('Source and destination wallets must differ.');const from=await this.getActiveWallet(b.fromWalletId),to=await this.getActiveWallet(b.toWalletId);if(from.currencyCode!==to.currencyCode)throw new BadRequestException('Use currency exchange transfer for different currencies.');const c=from.currencyCode,a=b.amountMinor;const lines=[this.walletLine(b.fromWalletId,'available',c,a,0),this.walletLine(b.toWalletId,'available',c,0,a)];const p=this.basePayload(WalletOperationType.TRANSFER,WalletDocumentType.TRANSFER,[{walletId:b.fromWalletId,availableDelta:-a,reservedDelta:0,amountMinor:a,direction:'debit'},{walletId:b.toWalletId,availableDelta:a,reservedDelta:0,amountMinor:a,direction:'credit'}],[from,to],lines,{description:b.description,referenceType:b.referenceType??'wallet_transfer',referenceId:b.referenceId,metadata:b.metadata});return this.operation(p,b.idempotencyKey,actor);}
 async reserve(b:any,actor:Actor){this.positiveAmount(b.amountMinor);const w=await this.getActiveWallet(b.walletId),a=b.amountMinor,c=w.currencyCode;const lines=[this.walletLine(b.walletId,'available',c,a,0),this.walletLine(b.walletId,'reserved',c,0,a)];const p=this.basePayload(WalletOperationType.RESERVE,WalletDocumentType.RESERVATION,[{walletId:b.walletId,availableDelta:-a,reservedDelta:a,amountMinor:a,direction:'move'}],[w],lines,{description:b.description,referenceType:b.referenceType??'order',referenceId:b.referenceId,metadata:b.metadata});return this.operation(p,b.idempotencyKey,actor);}
 async release(b:any,actor:Actor){this.positiveAmount(b.amountMinor);const w=await this.getActiveWallet(b.walletId),a=b.amountMinor,c=w.currencyCode;const lines=[this.walletLine(b.walletId,'reserved',c,a,0),this.walletLine(b.walletId,'available',c,0,a)];const p=this.basePayload(WalletOperationType.RELEASE,WalletDocumentType.RESERVATION_RELEASE,[{walletId:b.walletId,availableDelta:a,reservedDelta:-a,amountMinor:a,direction:'move'}],[w],lines,{description:b.description,referenceType:b.referenceType??'order',referenceId:b.referenceId,metadata:b.metadata});return this.operation(p,b.idempotencyKey,actor);}
 async settleWithdrawal(b:any,actor:Actor){this.positiveAmount(b.amountMinor);const w=await this.getActiveWallet(b.walletId),a=b.amountMinor,c=w.currencyCode;const lines=[this.walletLine(b.walletId,'reserved',c,a,0),this.systemLine('cash-clearing','1000','وجوه نقد و درگاه‌های پرداخت',WalletAccountType.ASSET,'credit',c,0,a)];const p=this.basePayload(WalletOperationType.WITHDRAWAL,WalletDocumentType.WITHDRAWAL,[{walletId:b.walletId,availableDelta:0,reservedDelta:-a,amountMinor:a,direction:'debit'}],[w],lines,{description:b.description??'تسویه درخواست برداشت',referenceType:'withdrawal',referenceId:b.referenceId,metadata:b.metadata});return this.operation(p,b.idempotencyKey,actor);}
 async capture(b:any,actor:Actor){this.positiveAmount(b.amountMinor);const w=await this.getActiveWallet(b.walletId),a=b.amountMinor,c=w.currencyCode;const lines=[this.walletLine(b.walletId,'reserved',c,a,0),this.systemLine('cash-clearing','1000','وجوه نقد و درگاه‌های پرداخت',WalletAccountType.ASSET,'credit',c,0,a)];const p=this.basePayload(WalletOperationType.CAPTURE,WalletDocumentType.RESERVATION_CAPTURE,[{walletId:b.walletId,availableDelta:0,reservedDelta:-a,amountMinor:a,direction:'debit'}],[w],lines,{description:b.description,referenceType:b.referenceType??'order',referenceId:b.referenceId,metadata:b.metadata});return this.operation(p,b.idempotencyKey,actor);}
 async adjust(b:any,actor:Actor){if(!Number.isSafeInteger(b.amountMinor)||b.amountMinor===0||Math.abs(b.amountMinor)>Number.MAX_SAFE_INTEGER)throw new BadRequestException('amountMinor must be a non-zero safe integer.');if(!b.reason?.trim())throw new BadRequestException('A reason is required for a financial adjustment.');const w=await this.getActiveWallet(b.walletId),a=Math.abs(b.amountMinor),c=w.currencyCode;const lines=b.amountMinor>0?[this.systemLine('adjustment-clearing','3900','حساب تعدیلات مالی',WalletAccountType.EQUITY,'debit',c,a,0),this.walletLine(b.walletId,'available',c,0,a)]:[this.walletLine(b.walletId,'available',c,a,0),this.systemLine('adjustment-clearing','3900','حساب تعدیلات مالی',WalletAccountType.EQUITY,'credit',c,0,a)];const p=this.basePayload(WalletOperationType.ADJUSTMENT,WalletDocumentType.ADJUSTMENT,[{walletId:b.walletId,availableDelta:b.amountMinor,reservedDelta:0,amountMinor:a,direction:b.amountMinor>0?'credit':'debit'}],[w],lines,{description:b.reason,referenceType:b.referenceType??'manual_adjustment',referenceId:b.referenceId,metadata:b.metadata});return this.operation(p,b.idempotencyKey,actor);}
 async fxTransfer(b:any,actor:Actor){this.positiveAmount(b.amountMinor);if(b.fromWalletId===b.toWalletId)throw new BadRequestException('Source and destination wallets must differ.');const from=await this.getActiveWallet(b.fromWalletId),to=await this.getActiveWallet(b.toWalletId);if(from.currencyCode===to.currencyCode)throw new BadRequestException('Use a regular transfer for wallets with the same currency.');const rate=await this.rates.findOne({sourceCurrencyCode:from.currencyCode,targetCurrencyCode:to.currencyCode,isActive:true,validFrom:{$lte:new Date()},$or:[{validUntil:null},{validUntil:{$gt:new Date()}}]}).sort({validFrom:-1}).lean().exec();if(!rate)throw new BadRequestException('No active exchange rate exists for this currency pair.');let targetAmountMinor:number;try{targetAmountMinor=convertMinorUnits(b.amountMinor,rate.numerator,rate.denominator);}catch(e:any){throw new BadRequestException(e.message);}const src=from.currencyCode,dst=to.currencyCode;const lines=[this.walletLine(b.fromWalletId,'available',src,b.amountMinor,0),this.systemLine('fx-clearing','1100','حساب واسط تبدیل ارز',WalletAccountType.ASSET,'credit',src,0,b.amountMinor),this.systemLine('fx-clearing','1100','حساب واسط تبدیل ارز',WalletAccountType.ASSET,'debit',dst,targetAmountMinor,0),this.walletLine(b.toWalletId,'available',dst,0,targetAmountMinor)];const p=this.basePayload(WalletOperationType.FX_TRANSFER,WalletDocumentType.FX_TRANSFER,[{walletId:b.fromWalletId,availableDelta:-b.amountMinor,reservedDelta:0,amountMinor:b.amountMinor,direction:'debit'},{walletId:b.toWalletId,availableDelta:targetAmountMinor,reservedDelta:0,amountMinor:targetAmountMinor,direction:'credit'}],[from,to],lines,{description:b.description??'تبدیل و انتقال بین واحدهای مالی',referenceType:b.referenceType??'fx_transfer',referenceId:b.referenceId,metadata:{...(b.metadata??{}),sourceAmountMinor:b.amountMinor,targetAmountMinor,rateNumerator:rate.numerator,rateDenominator:rate.denominator,exchangeRateId:String(rate._id)}});return this.operation(p,b.idempotencyKey,actor);}
 async setCreditLimit(walletId:string,creditLimitMinor:number,reason:string,actor:Actor){if(!Number.isSafeInteger(creditLimitMinor)||creditLimitMinor<0)throw new BadRequestException('creditLimitMinor must be a non-negative safe integer.');if(!reason?.trim())throw new BadRequestException('A reason is required.');const w=await this.wallets.findById(this.oid(walletId)).select('+lockOperationId').exec();if(!w||w.status===WalletStatus.CLOSED)throw new NotFoundException('Active wallet not found.');if(w.lockOperationId)throw new ConflictException('Wallet is busy with a financial operation.');if(creditLimitMinor < Math.max(0,-w.availableMinor))throw new BadRequestException('Credit limit cannot be lower than the currently used credit.');const before={creditLimitMinor:w.creditLimitMinor};const updated=await this.wallets.findOneAndUpdate({_id:w._id,lockOperationId:null,creditLimitMinor:w.creditLimitMinor},{$set:{creditLimitMinor}},{returnDocument: 'after',runValidators:true}).exec();if(!updated)throw new ConflictException('Wallet changed while updating its credit limit. Retry.');await this.auditEvent('wallet.credit_limit.updated','wallet',walletId,actor,before,{creditLimitMinor,reason});return this.publicWallet(updated);}
 async setStatus(walletId:string,status:WalletStatus,reason:string,actor:Actor){if(!reason?.trim())throw new BadRequestException('A reason is required.');const w=await this.wallets.findById(this.oid(walletId)).select('+lockOperationId').exec();if(!w||w.status===WalletStatus.CLOSED)throw new NotFoundException('Active wallet not found.');if(w.lockOperationId)throw new ConflictException('Wallet is busy with a financial operation.');if(status===WalletStatus.CLOSED&&(w.availableMinor!==0||w.reservedMinor!==0))throw new ConflictException('A wallet with a non-zero balance cannot be closed.');const before={status:w.status};const d=await this.wallets.findOneAndUpdate({_id:w._id,lockOperationId:null,status:w.status},{$set:{status,closedAt:status===WalletStatus.CLOSED?new Date():null}},{returnDocument: 'after'}).exec();if(!d)throw new ConflictException('Wallet changed while updating status. Retry.');await this.auditEvent('wallet.status.changed','wallet',walletId,actor,before,{status,reason});return this.publicWallet(d);}
 async createWithdrawal(b:any,actor:Actor){this.positiveAmount(b.amountMinor);const w=await this.getActiveWallet(b.walletId);const key=String(b.idempotencyKey);const reserve=await this.reserve({walletId:b.walletId,amountMinor:b.amountMinor,idempotencyKey:`withdrawal-reserve:${key}`,description:'رزرو وجه برای درخواست برداشت',referenceType:'withdrawal',referenceId:key},actor);if(!reserve)throw new ServiceUnavailableException('Withdrawal reservation was not posted.');const request=await this.withdrawals.findOneAndUpdate({requestKey:key},{$setOnInsert:{walletId:w._id,currencyCode:w.currencyCode,amountMinor:b.amountMinor,requestKey:key,status:WalletWithdrawalStatus.PENDING,destination:b.destination,customerNote:b.customerNote,requestedAt:new Date(),reserveOperationId:reserve.operationId}},{upsert:true,returnDocument: 'after'}).exec();if(String(request.walletId)!==String(w._id)||request.amountMinor!==b.amountMinor||(request.destination??'')!==(b.destination??''))throw new ConflictException('Withdrawal idempotency key was already used with different details.');return request;}
 async listWithdrawals(status?:string){if(status&&!Object.values(WalletWithdrawalStatus).includes(status as WalletWithdrawalStatus))throw new BadRequestException('Invalid withdrawal status.');return this.withdrawals.find(status?{status:status as WalletWithdrawalStatus}:{}).sort({createdAt:-1}).limit(300).lean().exec();}
 async reviewWithdrawal(id:string,decision:'paid'|'rejected',reviewNote:string,payoutReference:string|undefined,actor:Actor){const req=await this.withdrawals.findById(this.oid(id)).exec();if(!req)throw new NotFoundException('Withdrawal request not found.');if(req.status!==WalletWithdrawalStatus.PENDING)throw new ConflictException('Withdrawal request has already been reviewed.');if(!reviewNote?.trim())throw new BadRequestException('A review note is required.');const payload={walletId:String(req.walletId),amountMinor:req.amountMinor,idempotencyKey:`withdrawal:${id}:${decision}`,description:decision==='paid'?'تسویه درخواست برداشت':'آزادسازی وجه درخواست برداشت',referenceType:'withdrawal',referenceId:id};if(decision==='paid'){if(!payoutReference?.trim())throw new BadRequestException('A payoutReference is required when marking a withdrawal as paid.');await this.settleWithdrawal(payload,actor);}else await this.release(payload,actor);const updated=await this.withdrawals.findOneAndUpdate({_id:req._id,status:WalletWithdrawalStatus.PENDING},{$set:{status:decision=== 'paid'?WalletWithdrawalStatus.PAID:WalletWithdrawalStatus.REJECTED,reviewNote,payoutReference:payoutReference??null,reviewedBy:actor.actorId?this.oid(actor.actorId):null,reviewedAt:new Date()}},{returnDocument: 'after'}).exec();if(!updated)throw new ConflictException('Withdrawal request was concurrently reviewed.');await this.auditEvent(`withdrawal.${decision}`,'withdrawal',id,actor,{status:'pending'},{status:updated.status,reviewNote,payoutReference});return updated;}
 async createExchangeRate(b:any,actor:Actor){const src=String(b.sourceCurrencyCode).toUpperCase(),dst=String(b.targetCurrencyCode).toUpperCase();if(b.validUntil&&new Date(b.validUntil)<=new Date(b.validFrom))throw new BadRequestException('validUntil must be later than validFrom.');if(src===dst)throw new BadRequestException('Source and target currencies must differ.');if(!Number.isSafeInteger(b.numerator)||b.numerator<=0||!Number.isSafeInteger(b.denominator)||b.denominator<=0)throw new BadRequestException('Rate numerator and denominator must be positive safe integers.');if(!await this.currencies.exists({code:src,isActive:true})||!await this.currencies.exists({code:dst,isActive:true}))throw new BadRequestException('Both currencies must be active.');const d=await this.rates.create({...b,sourceCurrencyCode:src,targetCurrencyCode:dst,createdBy:actor.actorId?this.oid(actor.actorId):null});await this.auditEvent('exchange_rate.created','exchange_rate',String(d._id),actor,null,{sourceCurrencyCode:src,targetCurrencyCode:dst,numerator:b.numerator,denominator:b.denominator});return d;}
 async transactionsForWallet(id:string,limit=100){return this.transactions.find({walletId:this.oid(id)}).sort({occurredAt:-1}).limit(Math.min(500,Math.max(1,limit))).lean().exec();}
 async withdrawalsForWallet(id:string,limit=100){return this.withdrawals.find({walletId:this.oid(id)}).sort({requestedAt:-1}).limit(Math.min(300,Math.max(1,limit))).lean().exec();}
 async listDocuments(q:any={}){const f:any={};if(q.documentType)f.documentType=q.documentType;if(q.referenceType)f.referenceType=q.referenceType;if(q.referenceId)f.referenceId=q.referenceId;if(q.from||q.to){f.postedAt={};if(q.from)f.postedAt.$gte=new Date(q.from);if(q.to)f.postedAt.$lt=new Date(q.to);}return this.documents.find(f).sort({postedAt:-1}).limit(Math.min(300,Math.max(1,Number(q.limit)||100))).lean().exec();}
 async listTransactionsByReference(referenceType:string,referenceId:string,limit=200){if(!referenceType?.trim()||!referenceId?.trim())throw new BadRequestException('referenceType and referenceId are required.');return this.transactions.find({referenceType,referenceId}).sort({occurredAt:-1}).limit(Math.min(500,Math.max(1,Number(limit)||200))).lean().exec();}
 async getDocument(id:string){const d=await this.documents.findById(this.oid(id)).lean().exec();if(!d)throw new NotFoundException('Financial document not found.');return d;}
 async reconcileWallet(id:string){const w=await this.wallets.findById(this.oid(id)).lean().exec();if(!w)throw new NotFoundException('Wallet not found.');const keys=[`wallet:${id}:available`,`wallet:${id}:reserved`];const rows=await this.documents.aggregate([{$unwind:'$lines'},{$match:{'lines.accountKey':{$in:keys},'lines.currencyCode':w.currencyCode}},{$group:{_id:'$lines.accountKey',debitMinor:{$sum:'$lines.debitMinor'},creditMinor:{$sum:'$lines.creditMinor'}}}]).exec();const map=new Map(rows.map((x:any)=>[x._id,x]));const av=map.get(keys[0]) as any,res=map.get(keys[1]) as any;const ledgerAvailable=(av?.creditMinor??0)-(av?.debitMinor??0),ledgerReserved=(res?.creditMinor??0)-(res?.debitMinor??0);return {walletId:id,currencyCode:w.currencyCode,snapshot:{availableMinor:w.availableMinor,reservedMinor:w.reservedMinor,totalMinor:w.availableMinor+w.reservedMinor},ledger:{availableMinor:ledgerAvailable,reservedMinor:ledgerReserved,totalMinor:ledgerAvailable+ledgerReserved},balanced:ledgerAvailable===w.availableMinor&&ledgerReserved===w.reservedMinor};}
 async trialBalance(){return this.documents.aggregate([{$unwind:'$lines'},{$group:{_id:{currencyCode:'$lines.currencyCode',accountKey:'$lines.accountKey',accountCode:'$lines.accountCode',accountName:'$lines.accountName'},debitMinor:{$sum:'$lines.debitMinor'},creditMinor:{$sum:'$lines.creditMinor'}}},{$sort:{'_id.currencyCode':1,'_id.accountCode':1}}]).exec();}
 async getOperationStatus(idempotencyKey:string){if(!idempotencyKey?.trim())throw new BadRequestException('idempotencyKey is required.');const operation=await this.operations.findOne({idempotencyKey}).select('status').lean().exec();return operation?.status??null;}
 async pendingOperations(){return this.operations.find({status:WalletOperationStatus.PENDING}).select('-payload').sort({createdAt:1}).limit(200).lean().exec();}
}


