const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=process.env.FINANCE_API_ROOT||path.resolve(__dirname,'../../..');
const ts=require(path.join(root,'node_modules/typescript'));
const filename=path.join(root,'apps/api/src/modules/accounting/treasury.service.ts');
const output=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true
}}).outputText;
const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(output,filename);
const service=new m.exports.TreasuryService({});
test('profit and loss uses account nature and includes cost of goods',async()=>{
  const db={collection(name){
    if(name==='chart_of_accounts')return {find:()=>({toArray:async()=>[
      {code:'4100',name:'فروش',type:'income'},{code:'5100',name:'بهای کالا',type:'expense'},
      {code:'5300',name:'پورسانت',type:'expense'}
    ]})};
    if(name==='journal_entries')return {aggregate:()=>({toArray:async()=>[
      {_id:'4100',debit:100,credit:10100},{_id:'5100',debit:6000,credit:0},{_id:'5300',debit:200,credit:0}
    ]})};
    if(name==='finance_sync_warnings')return {find:()=>({limit:()=>({toArray:async()=>[]})})};
    if(name==='purchase_invoices')return {countDocuments:async()=>0};
    throw Error(name);
  }};
  const r=await service.profitLoss({tenantConnection:{db}});
  assert.equal(r.incomeMinor,10000);assert.equal(r.expenseMinor,6200);assert.equal(r.profitMinor,3800);
});
test('rejects invalid date ranges and amounts',async()=>{
  await assert.rejects(service.profitLoss({},'2026-02-31'));
  await assert.rejects(service.operation({}, {idempotencyKey:'12345678',amountMinor:-1}));
});
test('unpriced purchases do not create a payable',async()=>{
  assert.deepEqual(await service.postPurchase({}, {status:'received',unpricedItemCount:1}),{status:'unpriced'});
});
