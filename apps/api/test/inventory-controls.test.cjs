const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=process.env.FINANCE_API_ROOT||path.resolve(__dirname,'../../..');
const ts=require(path.join(root,'node_modules/typescript'));
function load(relative){
  const filename=path.join(root,'apps/api/src/modules',relative);
  const output=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true
  }}).outputText;
  const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(output,filename);
  return m.exports;
}
const {FiscalYearService,fiscalDate,tehranDay}=load('accounting/fiscal-year.service.ts');
const {InventoryControlService}=load('inventory/inventory-control.service.ts');

test('fiscal dates reject invalid calendar days and use Tehran local dates',()=>{
  assert.equal(fiscalDate('2028-02-29'),'2028-02-29');
  assert.throws(()=>fiscalDate('2027-02-29'));
  assert.throws(()=>fiscalDate('2026-13-01'));
  assert.equal(tehranDay(new Date('2026-01-01T22:00:00Z')),'2026-01-02');
});
test('closed and uncovered fiscal dates block posting; unconfigured tenants remain usable',async()=>{
  let year=null,total=0;
  const db={collection:()=>({findOne:async()=>year,countDocuments:async()=>total})};
  const r={tenantConnection:{db}}, service=new FiscalYearService();
  await service.assertOpen(r,new Date('2026-01-01T12:00:00Z'));
  total=1;await assert.rejects(service.assertOpen(r));
  year={status:'closed'};await assert.rejects(service.assertOpen(r));
  year={status:'open'};await service.assertOpen(r);
});
test('alerts use available quantity after reservations and inclusive thresholds',async()=>{
  const productId='000000000000000000000001',warehouseId='000000000000000000000002';
  const data={
    inventory_alert_rules:[{productId,warehouseId,minimum:10,critical:3,isActive:true}],
    inventory_balances:[{productId,warehouseId,quantityBase:8,reservedQuantityBase:5}],
    business_products:[{_id:productId,name:'کالا'}],warehouses:[{_id:warehouseId,name:'انبار'}]
  };
  const r={tenantConnection:{db:{collection:n=>({find:()=>({toArray:async()=>data[n]})})}}};
  const [alert]=await new InventoryControlService({}).alerts(r);
  assert.equal(alert.available,3);assert.equal(alert.level,'critical');
});
