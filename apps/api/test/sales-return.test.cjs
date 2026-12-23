const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=process.env.FINANCE_API_ROOT||path.resolve(__dirname,'../../..');
const ts=require(path.join(root,'node_modules/typescript'));
const filename=path.join(root,'apps/api/src/modules/sales/sales-return.service.ts');
const output=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true
}}).outputText;
const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(output,filename);
const {SalesReturnService,returnSlice,returnDeadline}=m.exports;
test('history filters and pagination use the same query for items and count',async()=>{
  let filter,countFilter,skip,limit;
  const cursor={sort(){return this},skip(n){skip=n;return this},limit(n){limit=n;return this},async toArray(){return []}};
  const db={collection:()=>({find:f=>{filter=f;return cursor},countDocuments:async f=>{countFilter=f;return 12}})};
  const result=await new SalesReturnService({},{}).list({tenantConnection:{db}},2,{
    search:'RET.[1]',status:'completed',from:'2026-01-01',to:'2026-01-31',limit:10
  });
  assert.equal(result.total,12);assert.equal(skip,10);assert.equal(limit,10);
  assert.equal(filter,countFilter);assert.equal(filter.status,'completed');
  assert.ok(filter.$or[0].number.test('RET.[1]'));assert.ok(!filter.$or[0].number.test('RETx1'));
  assert.equal(filter.$expr.$and.length,2);
});
test('history rejects invalid dates, reversed ranges and unknown statuses',async()=>{
  const service=new SalesReturnService({},{});
  for(const options of [{from:'2026-02-30'},{from:'2026-02-01',to:'2026-01-01'},{status:'unknown'}])
    await assert.rejects(service.list({},1,options));
});
test('return deadline is 24 hours after issue',()=>{
  assert.equal(+returnDeadline({issuedAt:'2026-01-01T10:00:00Z'}),Date.parse('2026-01-02T10:00:00Z'));
  assert.throws(()=>returnDeadline({}));
});
test('expired invoices cannot create a return',async()=>{
  let inserted=false;
  const db={collection:n=>n==='invoices'?{findOne:async()=>({issuedAt:'2000-01-01T00:00:00Z'})}:
    {createIndex:async()=>{},findOne:async()=>null,insertOne:async()=>{inserted=true}}};
  await assert.rejects(new SalesReturnService({},{}).create({tenantConnection:{db}},{invoiceId:'000000000000000000000001',
    idempotencyKey:'test-return-expired',reason:'آزمون',items:[{lineId:'000000000000000000000002',quantity:1}]}));
  assert.equal(inserted,false);
});
test('partial returns allocate rounded amounts without exceeding original totals',()=>{
  const amounts=[returnSlice(101,0,1,3),returnSlice(101,1,2,3),returnSlice(101,2,3,3)];
  assert.equal(amounts.reduce((a,b)=>a+b,0),101);
  assert.throws(()=>returnSlice(101,2,4,3));
});
test('local eligibility always excludes marketplace invoices',async()=>{
  let filter;
  const cursor={sort(){return this},skip(){return this},limit(){return this},async toArray(){return []}};
  const db={collection:()=>({find:f=>{filter=f;return cursor},countDocuments:async()=>0})};
  await new SalesReturnService({},{}).eligible({tenantConnection:{db}});
  assert.deepEqual(filter['marketplaceSource.provider'],{$exists:false});
});
test('a marketplace invoice cannot be used to create a return',async()=>{
  let filter,inserted=false;
  const db={collection:n=>n==='invoices'?{findOne:async f=>{filter=f;return null}}:
    {createIndex:async()=>{},findOne:async()=>null,insertOne:async()=>{inserted=true}}};
  const service=new SalesReturnService({},{});
  await assert.rejects(service.create({tenantConnection:{db}},{invoiceId:'000000000000000000000001',
    idempotencyKey:'test-return-1',reason:'آزمون',items:[{lineId:'000000000000000000000002',quantity:1}]}));
  assert.deepEqual(filter['marketplaceSource.provider'],{$exists:false});
  assert.equal(inserted,false);
});
test('retry after invoice update releases only the matching return lock',async()=>{
  const id='000000000000000000000003',invoiceId='000000000000000000000001';
  const updates=[];
  const doc={_id:id,status:'pending',payload:{invoiceId}};
  const db={collection:n=>n==='invoices'?{
    updateOne:async(f,u)=>{updates.push([f,u]);},
    findOne:async()=>({returnLock:id,returnAppliedIds:[id]})
  }:{findOne:async()=>doc,updateOne:async()=>{}}};
  await new SalesReturnService({},{}).resume({tenantConnection:{db}},id);
  assert.equal(updates[1][0].returnLock,id);
  assert.equal(updates[1][0].returnAppliedIds,id);
  assert.ok('returnLock' in updates[1][1].$unset);
});
test('confirmed cost for a zero-cost source is posted as valuation correction',async()=>{
  const id='000000000000000000000003',invoiceId='000000000000000000000001',lineId='000000000000000000000002';
  const doc={_id:id,number:'RET-1',status:'pending',payload:{invoiceId,reason:'برگشت',refundAccount:'',
    items:[{lineId,quantity:1,restock:true,unitCostMinor:80,costReason:'فاکتور خرید'}]}};
  const invoice={_id:invoiceId,issuedAt:new Date(),issueAttemptId:'attempt',currencyCode:'IRR',customerId:'customer',
    dueMinor:200,paidMinor:0,warehouseId:'warehouse',items:[{_id:lineId,productId:'product',
      quantity:2,baseQuantity:2,grossMinor:200,discountMinor:0,taxMinor:0}]};
  const db={collection:n=>{
    if(n==='invoices')return {findOne:async()=>invoice,updateOne:async(f,u)=>{
      if(u.$set?.returnLock)invoice.returnLock=u.$set.returnLock;
      if(u.$inc?.returnedMinor!==undefined){Object.assign(invoice,u.$set);invoice.returnAppliedIds=[id];delete invoice.returnLock;}
      return {modifiedCount:1};
    }};
    if(n==='inventory_movements')return {findOne:async()=>({unitCostMinor:0})};
    if(n==='local_sales_returns')return {findOne:async()=>doc,updateOne:async(f,u)=>{Object.assign(doc,u.$set);return {modifiedCount:1};}};
    throw Error(n);
  }};
  let movement,journal,accountCreated=false;
  const inventory={postMovement:async(r,m)=>{movement=m;}};
  const treasury={assertLocalPosting:async()=>{},ensureReturnValuationAccount:async()=>{accountCreated=true;},
    postSalesReturn:async(r,j)=>{journal=j;}};
  await new SalesReturnService(inventory,treasury).resume({tenantConnection:{db},actor:{id:'staff'}},id);
  assert.equal(accountCreated,true);assert.equal(movement.unitCostMinor,80);
  assert.equal(journal.plan.valuation,80);assert.equal(journal.plan.cogs,0);
  assert.equal(invoice.dueMinor,100);assert.equal(doc.status,'completed');
});
