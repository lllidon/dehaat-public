const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=path.resolve(__dirname,'../../..');
const ts=require(path.join(root,'node_modules/typescript'));
const filename=path.join(root,'apps/api/src/modules/tax/tax.service.ts');
const output=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true
}}).outputText;
const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(output,filename);
const service=new m.exports.TaxService();
test('outside-scope classification requires legal basis and evidence',async()=>{
  const invoice={status:'issued'};
  const r={tenantConnection:{db:{collection:()=>({findOne:async()=>invoice})}}};
  await assert.rejects(service.prepare(r,'000000000000000000000001',{classification:'outside_scope',basis:'',evidence:''}));
});
test('outside-scope approval requires a different reviewer',async()=>{
  const r={actor:{id:'a'},tenantConnection:{db:{collection:()=>({findOne:async()=>({
    status:'review_pending',createdBy:'a',snapshot:{classification:'outside_scope'}
  })})}}};
  await assert.rejects(service.review(r,'000000000000000000000001',{note:'Legal review evidence'}));
});
test('invalid seller identifiers are rejected',async()=>{
  await assert.rejects(service.seller({}, {memoryId:'bad',economicCode:'1',postalCode:'2',branchCode:'1'}));
});
