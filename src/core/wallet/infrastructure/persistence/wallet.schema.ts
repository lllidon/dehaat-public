import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { WalletAccountType, WalletDocumentType, WalletOperationStatus, WalletOperationType, WalletOwnerType, WalletStatus, WalletWithdrawalStatus, WalletDepositRequestStatus, WalletGatewayPaymentStatus } from '../../domain/wallet.enums';
@Schema({collection:'wallet_currencies',timestamps:true,versionKey:false,strict:'throw'}) export class WalletCurrencyRecord {
 @Prop({required:true,trim:true,uppercase:true,match:/^[A-Z][A-Z0-9]{1,11}$/}) code!:string;
 @Prop({required:true,trim:true,maxlength:100}) name!:string;
 @Prop({required:true,trim:true,maxlength:20}) symbol!:string;
 @Prop({required:true,min:0,max:6,default:0}) decimals!:number;
 @Prop({type:Boolean,default:false}) isBase!:boolean;
 @Prop({type:Boolean,default:true}) isActive!:boolean;
 @Prop({trim:true,maxlength:300}) description?:string;
}
export const WalletCurrencySchema=SchemaFactory.createForClass(WalletCurrencyRecord);
WalletCurrencySchema.index({code:1},{unique:true,name:'uniq_wallet_currency_code'});
WalletCurrencySchema.index({isActive:1,isBase:1});
WalletCurrencySchema.index({isBase:1},{unique:true,partialFilterExpression:{isBase:true},name:'uniq_wallet_base_currency'});
@Schema({collection:'wallets',timestamps:true,versionKey:'revision',optimisticConcurrency:true,strict:'throw'}) export class WalletRecord {
 @Prop({required:true,enum:Object.values(WalletOwnerType)}) ownerType!:WalletOwnerType;
 @Prop({type:MongoSchema.Types.ObjectId,required:true}) ownerId!:Types.ObjectId;
 @Prop({required:true,uppercase:true,trim:true}) currencyCode!:string;
 @Prop({type:String,enum:Object.values(WalletStatus),default:WalletStatus.ACTIVE}) status!:WalletStatus;
 @Prop({required:true,min:-Number.MAX_SAFE_INTEGER,max:Number.MAX_SAFE_INTEGER,default:0}) availableMinor!:number;
 @Prop({required:true,min:0,max:Number.MAX_SAFE_INTEGER,default:0}) reservedMinor!:number;
 @Prop({required:true,min:0,max:Number.MAX_SAFE_INTEGER,default:0}) creditLimitMinor!:number;
 @Prop({type:MongoSchema.Types.ObjectId,default:null,select:false}) lockOperationId?:Types.ObjectId|null;
 @Prop({type:MongoSchema.Types.ObjectId,default:null,select:false}) lastAppliedOperationId?:Types.ObjectId|null;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) createdBy?:Types.ObjectId|null;
 @Prop({type:Date,default:null}) closedAt?:Date|null;
 createdAt:Date;updatedAt:Date;revision?:number;
}
export const WalletSchema=SchemaFactory.createForClass(WalletRecord);
WalletSchema.index({ownerType:1,ownerId:1,currencyCode:1},{unique:true,name:'uniq_owner_wallet_currency'});
WalletSchema.index({status:1,currencyCode:1,createdAt:-1});
@Schema({collection:'wallet_ledger_accounts',timestamps:true,versionKey:false,strict:'throw'}) export class WalletLedgerAccountRecord {
 @Prop({required:true,trim:true,maxlength:180}) accountKey!:string;
 @Prop({required:true,trim:true,maxlength:20}) accountCode!:string;
 @Prop({required:true,trim:true,maxlength:160}) name!:string;
 @Prop({required:true,enum:Object.values(WalletAccountType)}) accountType!:WalletAccountType;
 @Prop({required:true,enum:['debit','credit']}) normalSide!:string;
 @Prop({required:true,uppercase:true,trim:true}) currencyCode!:string;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) walletId?:Types.ObjectId|null;
 @Prop({type:Boolean,default:false}) isSystem!:boolean;
 @Prop({type:Boolean,default:true}) isActive!:boolean;
}
export const WalletLedgerAccountSchema=SchemaFactory.createForClass(WalletLedgerAccountRecord);
WalletLedgerAccountSchema.index({accountKey:1,currencyCode:1},{unique:true,name:'uniq_ledger_account_key_currency'});
WalletLedgerAccountSchema.index({currencyCode:1,accountCode:1});
@Schema({_id:false,strict:'throw'}) export class WalletJournalLine {
 @Prop({type:MongoSchema.Types.ObjectId,required:true}) ledgerAccountId!:Types.ObjectId;
 @Prop({required:true,trim:true,maxlength:180}) accountKey!:string;
 @Prop({required:true,trim:true,maxlength:20}) accountCode!:string;
 @Prop({required:true,trim:true,maxlength:160}) accountName!:string;
 @Prop({required:true,enum:Object.values(WalletAccountType)}) accountType!:WalletAccountType;
 @Prop({required:true,enum:['debit','credit']}) normalSide!:string;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) walletId?:Types.ObjectId|null;
 @Prop({required:true,uppercase:true,trim:true}) currencyCode!:string;
 @Prop({required:true,min:0,max:Number.MAX_SAFE_INTEGER}) debitMinor!:number;
 @Prop({required:true,min:0,max:Number.MAX_SAFE_INTEGER}) creditMinor!:number;
 @Prop({trim:true,maxlength:300}) description?:string;
}
const WalletJournalLineSchema=SchemaFactory.createForClass(WalletJournalLine);
@Schema({_id:false,strict:'throw'}) export class WalletCurrencyTotal {
 @Prop({required:true,uppercase:true}) currencyCode!:string;
 @Prop({required:true,min:0}) debitMinor!:number;
 @Prop({required:true,min:0}) creditMinor!:number;
}
const WalletCurrencyTotalSchema=SchemaFactory.createForClass(WalletCurrencyTotal);
@Schema({collection:'wallet_financial_documents',timestamps:true,versionKey:false,strict:'throw'}) export class WalletFinancialDocumentRecord {
 @Prop({required:true,trim:true,unique:true,maxlength:40}) documentNo!:string;
 @Prop({required:true,enum:Object.values(WalletDocumentType)}) documentType!:WalletDocumentType;
 @Prop({type:MongoSchema.Types.ObjectId,required:true,unique:true}) operationId!:Types.ObjectId;
 @Prop({required:true,trim:true,unique:true,maxlength:160}) idempotencyKey!:string;
 @Prop({type:[WalletJournalLineSchema],required:true}) lines!:WalletJournalLine[];
 @Prop({type:[WalletCurrencyTotalSchema],required:true}) currencyTotals!:WalletCurrencyTotal[];
 @Prop({required:true,enum:['posted'],default:'posted'}) status!:string;
 @Prop({type:Date,required:true,immutable:true}) postedAt!:Date;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) createdBy?:Types.ObjectId|null;
 @Prop({type:String,default:'service',enum:['user','service','system']}) actorType!:string;
 @Prop({trim:true,maxlength:120}) referenceType?:string;
 @Prop({trim:true,maxlength:160}) referenceId?:string;
 @Prop({trim:true,maxlength:1000}) description?:string;
 @Prop({type:MongoSchema.Types.Mixed,default:null}) metadata?:Record<string,unknown>|null;
}
export const WalletFinancialDocumentSchema=SchemaFactory.createForClass(WalletFinancialDocumentRecord);
WalletFinancialDocumentSchema.index({postedAt:-1,documentType:1});
WalletFinancialDocumentSchema.index({referenceType:1,referenceId:1});
@Schema({collection:'wallet_transactions',timestamps:true,versionKey:false,strict:'throw'}) export class WalletTransactionRecord {
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) walletId!:Types.ObjectId;
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) operationId!:Types.ObjectId;
 @Prop({type:MongoSchema.Types.ObjectId,required:true}) documentId!:Types.ObjectId;
 @Prop({required:true,enum:Object.values(WalletOperationType)}) transactionType!:WalletOperationType;
 @Prop({required:true,uppercase:true}) currencyCode!:string;
 @Prop({required:true,min:1,max:Number.MAX_SAFE_INTEGER}) amountMinor!:number;
 @Prop({required:true,enum:['credit','debit','move']}) direction!:string;
 @Prop({required:true}) availableBeforeMinor!:number;
 @Prop({required:true}) availableAfterMinor!:number;
 @Prop({required:true,min:0}) reservedBeforeMinor!:number;
 @Prop({required:true,min:0}) reservedAfterMinor!:number;
 @Prop({trim:true,maxlength:300}) description?:string;
 @Prop({trim:true,maxlength:120}) referenceType?:string;
 @Prop({trim:true,maxlength:160}) referenceId?:string;
 @Prop({type:Date,required:true,immutable:true}) occurredAt!:Date;
}
export const WalletTransactionSchema=SchemaFactory.createForClass(WalletTransactionRecord);
WalletTransactionSchema.index({walletId:1,operationId:1},{unique:true,name:'uniq_wallet_operation_transaction'});
WalletTransactionSchema.index({walletId:1,occurredAt:-1});
WalletTransactionSchema.index({referenceType:1,referenceId:1,occurredAt:-1});
@Schema({collection:'wallet_operations',timestamps:true,versionKey:false,strict:'throw'}) export class WalletOperationRecord {
 @Prop({required:true,trim:true,unique:true,maxlength:160}) idempotencyKey!:string;
 @Prop({required:true,enum:Object.values(WalletOperationType)}) operationType!:WalletOperationType;
 @Prop({required:true,enum:Object.values(WalletOperationStatus),default:WalletOperationStatus.PENDING}) status!:WalletOperationStatus;
 @Prop({type:MongoSchema.Types.Mixed,required:true}) payload!:Record<string,any>;
 @Prop({type:[MongoSchema.Types.Mixed],default:[]}) walletChanges!:Record<string,any>[];
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) createdBy?:Types.ObjectId|null;
 @Prop({type:String,default:'service',enum:['user','service','system']}) actorType!:string;
 @Prop({trim:true,maxlength:1000}) errorMessage?:string;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) documentId?:Types.ObjectId|null;
 @Prop({type:Date,default:null}) postedAt?:Date|null;
}
export const WalletOperationSchema=SchemaFactory.createForClass(WalletOperationRecord);
WalletOperationSchema.index({status:1,createdAt:1});
@Schema({collection:'wallet_exchange_rates',timestamps:true,versionKey:false,strict:'throw'}) export class WalletExchangeRateRecord {
 @Prop({required:true,uppercase:true,trim:true}) sourceCurrencyCode!:string;
 @Prop({required:true,uppercase:true,trim:true}) targetCurrencyCode!:string;
 @Prop({required:true,min:1,max:Number.MAX_SAFE_INTEGER}) numerator!:number;
 @Prop({required:true,min:1,max:Number.MAX_SAFE_INTEGER}) denominator!:number;
 @Prop({type:Date,required:true}) validFrom!:Date;
 @Prop({type:Date,default:null}) validUntil?:Date|null;
 @Prop({type:Boolean,default:true}) isActive!:boolean;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) createdBy?:Types.ObjectId|null;
 @Prop({trim:true,maxlength:300}) note?:string;
}
export const WalletExchangeRateSchema=SchemaFactory.createForClass(WalletExchangeRateRecord);
WalletExchangeRateSchema.index({sourceCurrencyCode:1,targetCurrencyCode:1,validFrom:-1});
WalletExchangeRateSchema.index({isActive:1,validFrom:1,validUntil:1});
@Schema({collection:'wallet_withdrawal_requests',timestamps:true,versionKey:false,strict:'throw'}) export class WalletWithdrawalRequestRecord {
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) walletId!:Types.ObjectId;
 @Prop({required:true,uppercase:true}) currencyCode!:string;
 @Prop({required:true,min:1,max:Number.MAX_SAFE_INTEGER}) amountMinor!:number;
 @Prop({required:true,trim:true,unique:true,maxlength:160}) requestKey!:string;
 @Prop({required:true,enum:Object.values(WalletWithdrawalStatus),default:WalletWithdrawalStatus.PENDING}) status!:WalletWithdrawalStatus;
 @Prop({trim:true,maxlength:300}) destination?:string;
 @Prop({trim:true,maxlength:1000}) customerNote?:string;
 @Prop({trim:true,maxlength:1000}) reviewNote?:string;
 @Prop({trim:true,maxlength:160}) payoutReference?:string;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) reviewedBy?:Types.ObjectId|null;
 @Prop({type:Date,default:null}) reviewedAt?:Date|null;
 @Prop({type:Date,required:true}) requestedAt!:Date;
 @Prop({type:MongoSchema.Types.ObjectId,required:true}) reserveOperationId!:Types.ObjectId;
}
export const WalletWithdrawalRequestSchema=SchemaFactory.createForClass(WalletWithdrawalRequestRecord);
WalletWithdrawalRequestSchema.index({walletId:1,status:1,createdAt:-1});
@Schema({collection:'wallet_audit_events',timestamps:false,versionKey:false,strict:'throw'}) export class WalletAuditEventRecord {
 @Prop({required:true,trim:true,maxlength:100}) action!:string;
 @Prop({required:true,trim:true,maxlength:80}) resourceType!:string;
 @Prop({required:true,trim:true,maxlength:160}) resourceId!:string;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) actorId?:Types.ObjectId|null;
 @Prop({required:true,enum:['user','service','system']}) actorType!:string;
 @Prop({type:MongoSchema.Types.Mixed,default:null}) before?:Record<string,unknown>|null;
 @Prop({type:MongoSchema.Types.Mixed,default:null}) after?:Record<string,unknown>|null;
 @Prop({trim:true,maxlength:120}) correlationId?:string;
 @Prop({type:Date,required:true,immutable:true}) occurredAt!:Date;
}
export const WalletAuditEventSchema=SchemaFactory.createForClass(WalletAuditEventRecord);
WalletAuditEventSchema.index({resourceType:1,resourceId:1,occurredAt:-1});
WalletAuditEventSchema.index({actorId:1,occurredAt:-1});
@Schema({collection:'wallet_document_counters',versionKey:false,strict:'throw'}) export class WalletDocumentCounterRecord {
 @Prop({required:true,unique:true}) key!:string;
 @Prop({required:true,min:0}) value!:number;
}
export const WalletDocumentCounterSchema=SchemaFactory.createForClass(WalletDocumentCounterRecord);


@Schema({collection:'wallet_card_transfer_requests',timestamps:true,versionKey:false,strict:'throw'})
export class WalletCardTransferRequestRecord {
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) walletId!:Types.ObjectId;
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) customerId!:Types.ObjectId;
 @Prop({required:true,uppercase:true}) currencyCode!:string;
 @Prop({required:true,min:1,max:Number.MAX_SAFE_INTEGER}) amountMinor!:number;
 @Prop({required:true,trim:true,unique:true,maxlength:160}) requestKey!:string;
 @Prop({required:true,trim:true,maxlength:160}) requestFingerprint!:string;
 @Prop({required:true,trim:true,uppercase:true,maxlength:100}) bankName!:string;
 @Prop({required:true,trim:true,match:/^\d{4}$/,maxlength:4}) senderCardLast4!:string;
 @Prop({required:true,trim:true,maxlength:120}) referenceNumber!:string;
 @Prop({type:Date,required:true}) transferredAt!:Date;
 @Prop({trim:true,maxlength:500}) receiptReference?:string;
 @Prop({required:true,enum:Object.values(WalletDepositRequestStatus),default:WalletDepositRequestStatus.PENDING}) status!:WalletDepositRequestStatus;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) submittedBy?:Types.ObjectId|null;
 @Prop({trim:true,maxlength:1000}) reviewNote?:string;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) reviewedBy?:Types.ObjectId|null;
 @Prop({type:Date,default:null}) reviewedAt?:Date|null;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) walletOperationId?:Types.ObjectId|null;
 @Prop({trim:true,maxlength:180}) walletDepositAttemptKey?:string;
 @Prop({type:MongoSchema.Types.ObjectId,default:null,select:false}) reviewLockId?:Types.ObjectId|null;
 @Prop({type:Date,default:null,select:false}) reviewLockAt?:Date|null;
}
export const WalletCardTransferRequestSchema=SchemaFactory.createForClass(WalletCardTransferRequestRecord);
WalletCardTransferRequestSchema.index({walletId:1,status:1,createdAt:-1});
WalletCardTransferRequestSchema.index({customerId:1,createdAt:-1});
WalletCardTransferRequestSchema.index({bankName:1,referenceNumber:1},{unique:true,name:'uniq_wallet_card_transfer_bank_reference'});

@Schema({collection:'wallet_gateway_payments',timestamps:true,versionKey:false,strict:'throw'})
export class WalletGatewayPaymentRecord {
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) walletId!:Types.ObjectId;
 @Prop({type:MongoSchema.Types.ObjectId,required:true,index:true}) customerId!:Types.ObjectId;
 @Prop({required:true,uppercase:true}) currencyCode!:string;
 @Prop({required:true,min:1,max:Number.MAX_SAFE_INTEGER}) amountMinor!:number;
 @Prop({required:true,trim:true,unique:true,maxlength:160}) requestKey!:string;
 @Prop({required:true,trim:true,maxlength:160}) requestFingerprint!:string;
 @Prop({required:true,trim:true,lowercase:true,default:'zarinpal'}) provider!:string;
 @Prop({required:true,trim:true,enum:['wallet_topup','cart_checkout'],default:'wallet_topup',index:true}) purpose!:string;
 @Prop({trim:true,maxlength:120,index:true}) checkoutGroupId?:string;
 @Prop({trim:true,unique:true,sparse:true,maxlength:80}) authority?:string;
 @Prop({trim:true,unique:true,sparse:true,select:false,maxlength:64}) testTokenHash?:string;
 @Prop({type:Date,default:null}) expiresAt?:Date|null;
 @Prop({trim:true,maxlength:500}) redirectUrl?:string;
 @Prop({required:true,enum:Object.values(WalletGatewayPaymentStatus),default:WalletGatewayPaymentStatus.INITIATING}) status!:WalletGatewayPaymentStatus;
 @Prop({trim:true,maxlength:100}) gatewayReference?:string;
 @Prop({trim:true,maxlength:30}) maskedCardPan?:string;
 @Prop({trim:true,maxlength:100}) failureCode?:string;
 @Prop({trim:true,maxlength:500}) failureMessage?:string;
 @Prop({type:Date,default:null}) initiatedAt?:Date|null;
 @Prop({type:Date,default:null}) verifiedAt?:Date|null;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) walletOperationId?:Types.ObjectId|null;
 @Prop({trim:true,maxlength:180}) walletDepositAttemptKey?:string;
}
export const WalletGatewayPaymentSchema=SchemaFactory.createForClass(WalletGatewayPaymentRecord);
WalletGatewayPaymentSchema.index({walletId:1,createdAt:-1});
WalletGatewayPaymentSchema.index({customerId:1,checkoutGroupId:1},{unique:true,partialFilterExpression:{purpose:'cart_checkout',status:WalletGatewayPaymentStatus.PENDING},name:'uniq_pending_checkout_gateway_payment'});
@Schema({collection:'wallet_payment_settings',timestamps:true,versionKey:false,strict:'throw'})
export class WalletPaymentSettingsRecord {
 @Prop({required:true,trim:true,unique:true,default:'primary',maxlength:40}) key!:string;
 @Prop({type:Boolean,default:false}) cardTransferEnabled!:boolean;
 @Prop({trim:true,maxlength:40,default:''}) cardTransferBankCode!:string;
 @Prop({trim:true,maxlength:100,default:''}) cardTransferBankName!:string;
 @Prop({trim:true,maxlength:16,default:''}) cardNumber!:string;
 @Prop({trim:true,maxlength:160,default:''}) accountHolder!:string;
 @Prop({trim:true,maxlength:26,default:''}) iban!:string;
 @Prop({type:Boolean,default:false}) gatewayEnabled!:boolean;
 @Prop({type:MongoSchema.Types.ObjectId,default:null}) updatedBy?:Types.ObjectId|null;
}
export const WalletPaymentSettingsSchema=SchemaFactory.createForClass(WalletPaymentSettingsRecord);

WalletGatewayPaymentSchema.index({customerId:1,createdAt:-1});
WalletGatewayPaymentSchema.index({status:1,createdAt:-1});
