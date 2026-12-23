import { Injectable } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { fiscalDate, tehranDay } from './fiscal-year.service';
import { TreasuryService } from './treasury.service';

@Injectable()
export class ControlReportsService {
  constructor(private readonly treasury:TreasuryService){}
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  async balance(r:TenantRequest,asOf?:string){
    const day=asOf?fiscalDate(asOf):tehranDay(new Date()),db=this.db(r);
    const [accounts,rows]=await Promise.all([
      db.collection<any>('chart_of_accounts').find().toArray(),
      db.collection<any>('journal_entries').aggregate([
        {$match:{currencyCode:'IRR',$expr:{$lte:[{$dateToString:{format:'%Y-%m-%d',date:{$ifNull:['$effectiveAt','$createdAt']},timezone:'Asia/Tehran'}},day]}}},
        {$unwind:'$lines'},{$group:{_id:'$lines.accountCode',d:{$sum:'$lines.debitMinor'},c:{$sum:'$lines.creditMinor'}}}
      ]).toArray()
    ]);
    const chart=new Map(accounts.map(a=>[a.code,a]));
    const items=rows.map(x=>{const a=chart.get(x._id);return {code:x._id,name:a?.name||x._id,type:a?.type||'unknown',balanceMinor:Number(x.d)-Number(x.c)};});
    const sum=(type:string)=>items.filter(x=>x.type===type).reduce((n,x)=>n+x.balanceMinor,0);
    const assets=sum('asset'),liabilities=-sum('liability'),equity=-sum('equity'),result=-sum('income')-sum('expense');
    return {day,currencyCode:'IRR',items:items.filter(x=>['asset','liability','equity','unknown'].includes(x.type)),
      assets,liabilities,equity,result,difference:assets-liabilities-equity-result,unknown:items.filter(x=>x.type==='unknown').length};
  }
  async aging(r:TenantRequest){
    const db=this.db(r), today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const part=(type:string)=>today.find(p=>p.type===type)?.value;
    const day=[part('year'),part('month'),part('day')].join('-');
    const [sales,purchases,dates]=await Promise.all([
      db.collection<any>('invoices').find({currencyCode:'IRR',status:{$in:['issued','partially_paid']},dueMinor:{$gt:0},
        'marketplaceSource.provider':{$exists:false}},{projection:{number:1,customerSnapshot:1,dueMinor:1}}).toArray(),
      this.treasury.payables(r),db.collection<any>('finance_due_dates').find().toArray()
    ]);
    const due=new Map(dates.map(x=>[(x.kind||'payable')+':'+x.invoiceId,x.dueDate]));
    const make=(kind:string,id:string,number:string,party:string,amountMinor:number)=>{
      const dueDate=String(due.get(kind+':'+id)||'');
      const days=/^\d{4}-\d{2}-\d{2}$/.test(dueDate)?Math.max(0,Math.floor((Date.parse(day)-Date.parse(dueDate))/86400000)):null;
      const bucket=days===null?'unscheduled':days===0?'current':days<=30?'1_30':days<=60?'31_60':days<=90?'61_90':'over_90';
      return {id,number,party,amountMinor,dueDate,days,bucket};
    };
    return {day,currencyCode:'IRR',
      receivables:sales.map(x=>make('receivable',String(x._id),x.number,x.customerSnapshot?.displayName||'',x.dueMinor)),
      payables:purchases.map(x=>make('payable',x.invoiceId,x.number,x.supplierName,x.amountMinor))};
  }
  async inventory(r:TenantRequest){
    const db=this.db(r);
    const [values,ledger,pending]=await Promise.all([
      db.collection<any>('inventory_balances').aggregate([{$group:{_id:null,
        value:{$sum:{$multiply:[{$ifNull:['$quantityBase',0]},{$ifNull:['$averageCostMinor',0]}]}},
        unknown:{$sum:{$cond:[{$and:[{$gt:['$quantityBase',0]},{$lte:[{$ifNull:['$averageCostMinor',0]},0]}]},1,0]}}}}]).toArray(),
      db.collection<any>('journal_entries').aggregate([{$match:{currencyCode:'IRR','lines.accountCode':'1300'}},
        {$unwind:'$lines'},{$match:{'lines.accountCode':'1300'}},{$group:{_id:null,debit:{$sum:'$lines.debitMinor'},credit:{$sum:'$lines.creditMinor'}}}]).toArray(),
      db.collection<any>('inventory_movements').aggregate([
        {$match:{financialPostingRequired:true,status:'applied'}},
        {$addFields:{sourceId:{$toString:'$_id'}}},
        {$lookup:{from:'journal_entries',let:{id:'$sourceId'},pipeline:[{$match:{$expr:{$and:[
          {$eq:['$sourceType','inventory_movement']},{$eq:['$sourceId','$$id']},{$eq:['$sourceEvent','posted']}
        ]}}}],as:'journal'}},{$match:{journal:{$size:0}}},{$project:{_id:1,type:1,quantityDeltaBase:1,createdAt:1}},{$limit:100}
      ]).toArray()
    ]);
    const inventoryValueMinor=Math.round(Number(values[0]?.value||0)),ledgerMinor=Number(ledger[0]?.debit||0)-Number(ledger[0]?.credit||0);
    return {inventoryValueMinor,ledgerMinor,differenceMinor:inventoryValueMinor-ledgerMinor,unknownCostBalances:Number(values[0]?.unknown||0),pending,currencyCode:'IRR'};
  }
}
