const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=process.env.FINANCE_API_ROOT||path.resolve(__dirname,'../../..');
const ts=require(path.join(root,'node_modules/typescript'));
require.extensions['.ts']=(m,filename)=>m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}
}).outputText,filename);
function load(name){
  const filename=path.join(root,'apps/api/src/modules/accounting',name+'.ts');
  const output=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true
  }}).outputText;
  const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));
  m._compile(output,filename);return m.exports;
}
test('balance sheet includes unclosed result and identifies unknown accounts',async()=>{
  const {ControlReportsService}=load('control-reports.service');
  const db={collection(name){
    if(name==='chart_of_accounts')return {find:()=>({toArray:async()=>[
      {code:'1100',name:'cash',type:'asset'},{code:'2200',name:'payable',type:'liability'},
      {code:'4100',name:'sales',type:'income'},{code:'5100',name:'cost',type:'expense'}
    ]})};
    if(name==='journal_entries')return {aggregate:()=>({toArray:async()=>[
      {_id:'1100',d:100,c:0},{_id:'2200',d:0,c:40},{_id:'4100',d:0,c:80},
      {_id:'5100',d:20,c:0},{_id:'9999',d:0,c:0}
    ]})};
    throw Error(name);
  }};
  const result=await new ControlReportsService({}).balance({tenantConnection:{db}},'2026-01-01');
  assert.equal(result.assets,100);assert.equal(result.liabilities,40);
  assert.equal(result.result,60);assert.equal(result.difference,0);assert.equal(result.unknown,1);
});
test('fiscal dates reject invalid calendar days',()=>{
  const {fiscalDate}=load('fiscal-year.service');
  assert.equal(fiscalDate('2024-02-29'),'2024-02-29');
  assert.throws(()=>fiscalDate('2025-02-29'));
});
test('inventory adjustment posts a balanced journal and rejects unmarked history',async()=>{
  const {InventoryService}=load('../inventory/inventory.service');
  let posted;
  const chart=new Map();
  const db={collection:()=>({
    updateOne:async(q,u)=>{chart.set(q.code,u.$setOnInsert);},
    findOne:async q=>chart.get(q.code)
  })};
  const service=new InventoryService({}, {insertBalancedJournal:async(r,x)=>{posted=x;return x;}});
  const r={tenantConnection:{db}};
  await assert.rejects(service.postInventoryJournal(r,{status:'applied'}));
  await service.postInventoryJournal(r,{_id:'movement',financialPostingRequired:true,status:'applied',
    type:'adjustment',quantityDeltaBase:-2,unitCostMinor:50,createdAt:new Date()});
  assert.equal(posted.lines[0].creditMinor,100);
  assert.equal(posted.lines[1].debitMinor,100);
  assert.equal(posted.sourceId,'movement');
});
