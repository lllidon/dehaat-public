const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=process.env.FINANCE_API_ROOT||path.resolve(__dirname,'../../..');
const ts=require(path.join(root,'node_modules/typescript'));
const filename=path.join(root,'apps/api/src/modules/accounting/bank.service.ts');
const output=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true
}}).outputText;
const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(output,filename);
const {BankService}=m.exports;
test('bank reconciliation rejects an unbalanced statement and matches a balanced one',async()=>{
  let inserted;
  const service=new BankService({locked:async(r,work)=>work()},{});
  const id='000000000000000000000001';
  service.bankLedger=async()=>({bank:{code:'1120'},statements:[],rows:[
    {id,date:new Date('2026-01-01T10:00:00Z'),amountMinor:100,matched:false}]});
  const r={actor:{id:'staff'},tenantConnection:{db:{collection:()=>({insertOne:async x=>{inserted=x;return {insertedId:id}}})}}};
  await assert.rejects(service.reconcile(r,'1120',{statementDate:'2026-01-02',reference:'S1',balanceMinor:90,journalIds:[id]}));
  assert.equal(inserted,undefined);
  await service.reconcile(r,'1120',{statementDate:'2026-01-02',reference:'S1',balanceMinor:100,journalIds:[id]});
  assert.deepEqual(inserted.journalIds,[id]);
});
test('bank reconciliation rejects future or already matched entries',async()=>{
  const service=new BankService({locked:async(r,work)=>work()},{});
  const id='000000000000000000000001',row={id,date:new Date('2026-01-03T10:00:00Z'),amountMinor:100,matched:false};
  service.bankLedger=async()=>({bank:{code:'1120'},statements:[],rows:[row]});
  const body={statementDate:'2026-01-02',reference:'S1',balanceMinor:100,journalIds:[id]};
  await assert.rejects(service.reconcile({},'1120',body));
  row.date=new Date('2026-01-01T10:00:00Z');row.matched=true;
  await assert.rejects(service.reconcile({},'1120',body));
});
test('check creation rejects invalid dates and amounts',async()=>{
  const service=new BankService({},{});
  await assert.rejects(service.create({}, {dueDate:'2026-02-30',amountMinor:1,invoiceId:'000000000000000000000001'}));
  await assert.rejects(service.create({}, {dueDate:'2026-02-01',amountMinor:0,invoiceId:'000000000000000000000001'}));
});
