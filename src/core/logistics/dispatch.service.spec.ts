import { Types } from 'mongoose';
import { compare } from 'bcryptjs';
import { DispatchService } from './dispatch.service';

jest.mock('../orders/order.service',()=>({OrderService:class{}}));
jest.mock('./logistics.service',()=>({LogisticsService:class{}}));

const memberId=new Types.ObjectId(), orgId=new Types.ObjectId(), orderId=new Types.ObjectId(), buyerId=new Types.ObjectId(), productId=new Types.ObjectId();
const principal={sub:String(memberId),audience:'dehaat-service-api',clientId:'service',scope:[],name:'راننده',phone:'09120000000',tokenVersion:0};
const detail=()=>({order:{_id:orderId,orderCode:'D0000000001',creationStatus:'ready',channel:'b2c',fulfillmentMode:'delivery',
 shippingMethod:'platform_weekly',currencyCode:'IRR',shippingMinor:0,buyerId,buyerType:'customer',sellerOrganizationId:orgId,
 sellerSnapshot:{name:'تولیدکننده'},deliverySnapshot:{location:{coordinates:[52.6,36.5]},provinceCode:'22',cityCode:'220',fullAddress:'نشانی مقصد',origins:[[52.4,36.4]]}},
 meta:{orderStatus:'ready_for_dispatch',shipmentStatus:'ready',paymentStatus:'paid',refundStatus:'not_requested'},
 items:[{productId,quantityMilli:20000,baseUnitCode:'KG'}]});
const chain=(result:any)=>({lean:()=>({exec:async()=>result}),select:()=>chain(result),exec:async()=>result});
function setup(physical:any={standardDensityKgM3:500},allowed=true,orderDetail=detail()){
 let saved:any=null;
 const db={collection:(name:string)=>{
   if(name==='organizations')return {findOne:async()=>({_id:orgId,status:'approved',addresses:[{longitude:52.4,latitude:36.4,provinceCode:'21',cityCode:'210',address:'باغ'}]})};
   if(name==='account_upgrade_requests')return {find:()=>({sort:()=>({limit:()=>({toArray:async()=>[]})})})};
   if(name==='products')return {find:()=>({toArray:async()=>[{_id:productId,physical}]})};
   if(name==='organization_memberships')return {findOne:async()=>({})};
   if(name==='pickup_delivery_attempts')return {updateOne:async()=>({modifiedCount:1})};
   if(name==='capability_grants')return {findOne:async()=>allowed?{}:null};
   return {};
 }};
 const requests={findOne:jest.fn((filter:any)=>chain(saved&&(!filter.status||saved.status===filter.status)?saved:null)),updateOne:jest.fn((_:any,update:any)=>({exec:async()=>{if(!saved)saved={...update.$setOnInsert,_id:new Types.ObjectId()};else if(update.$set)Object.assign(saved,update.$set);}}))};
 const applyMetaEvent=jest.fn();
 const svc=new DispatchService(db as any,{} as any,{} as any,requests as any,{} as any,{getOrderDetail:async()=>orderDetail,getSellerOrderDetail:async()=>orderDetail,applyMetaEvent} as any,{} as any,{get:()=>undefined,getOrThrow:()=> 'test-key'} as any);
 return {svc,requests,applyMetaEvent,get saved(){return saved;}};
}
describe('canonical order publication',()=>{
 it('publishes a paid ready weekly order at zero IRR freight exactly once, with correct physical quantities',async()=>{
   const t=setup(), d=detail();
   const published=await (t.svc as any).publication(d);
   expect(published.request).toMatchObject({orderId:String(orderId),orderCode:d.order.orderCode,deliveryMethod:'platform_weekly',customerFreightMinor:0,currencyCode:'IRR',driverSettlementStatus:'pending',weightKg:20,volumeM3:.04});
   const duplicate=await (t.svc as any).publication(d);
   expect(duplicate.request._id).toBe(published.request._id);expect(t.requests.updateOne).toHaveBeenCalledTimes(1);
 });
 it('recovers the old unassigned request without duplicating it or changing its payload',async()=>{
   const t=setup(),d=detail();await (t.svc as any).publication(d);const original=t.saved._id;
   delete t.saved.deliveryMethod;delete t.saved.currencyCode;delete t.saved.deliveryCodeNonce;
   const result=await (t.svc as any).publication(d);
   expect(result.request).toMatchObject({_id:original,deliveryMethod:'platform_weekly',currencyCode:'IRR',customerFreightMinor:0,weightKg:20,volumeM3:.04});
   expect(t.saved.deliveryCodeNonce).toBeTruthy();expect(t.requests.updateOne).toHaveBeenCalledTimes(2);
   await (t.svc as any).publication(d);expect(t.requests.updateOne).toHaveBeenCalledTimes(2);
 });
 it('does not upgrade a stale or mismatched legacy request',async()=>{
   const t=setup(),d=detail();await (t.svc as any).publication(d);delete t.saved.deliveryMethod;
   t.saved.orderId=String(new Types.ObjectId());
   expect((await (t.svc as any).publication(d)).request).toBeNull();expect(t.requests.updateOne).toHaveBeenCalledTimes(1);
 });
 it('does not publish an unpaid, pickup, cancelled or refund-requested order',async()=>{
   for (const change of [(d:any)=>d.meta.paymentStatus='pending',(d:any)=>d.order.shippingMethod='customer_pickup',
     (d:any)=>d.meta.orderStatus='cancelled',(d:any)=>d.meta.refundStatus='requested']){
     const t=setup(),d=detail();change(d);
     expect((await (t.svc as any).publication(d)).request).toBeNull();expect(t.requests.updateOne).not.toHaveBeenCalled();
   }
 });
 it('requires known load or a producer declaration instead of inventing volume',async()=>{
   const t=setup({}),d=detail();
   expect((await (t.svc as any).publication(d)).request).toBeNull();
   const result=await (t.svc as any).publication(d,{pickupIndex:0,volumeM3:.1,weightKg:20,requiresRefrigeration:false});
   expect(result.request).toMatchObject({weightKg:20,volumeM3:.1});
 });
 it('keeps the code issued before dispatch valid during delivery',async()=>{
   const t=setup(), d=detail();
   const result=await t.svc.customerCode(String(buyerId),d.order.orderCode);
   await expect(t.svc.customerCode(String(new Types.ObjectId()),d.order.orderCode)).rejects.toThrow();
   await (t.svc as any).publication(d);
   expect(result.code).toMatch(/^\d{6}$/);
   expect(await compare(result.code,t.saved.deliveryCodeHash)).toBe(true);
   t.saved.status='in_transit';
   expect(await t.svc.customerCode(String(buyerId),d.order.orderCode)).toEqual(result);
 });
 it('requires the producer and correct code to finish a pickup order',async()=>{
   const d=detail();
   Object.assign(d.order,{shippingMethod:'customer_pickup',fulfillmentMode:'pickup'});
   Object.assign(d.meta,{fulfillmentStatus:'ready'});
   const t=setup(undefined,true,d);
   const {code}=await t.svc.customerCode(String(buyerId),d.order.orderCode);
   await expect(t.svc.confirmPickup(principal,String(new Types.ObjectId()),d.order.orderCode,code)).rejects.toThrow();
   await expect(t.svc.confirmPickup(principal,String(orgId),d.order.orderCode,code==='000000'?'000001':'000000')).rejects.toThrow();
   expect(t.applyMetaEvent).not.toHaveBeenCalled();
   await t.svc.confirmPickup(principal,String(orgId),d.order.orderCode,code);
   expect(t.applyMetaEvent.mock.calls.map(([,event])=>event.toStatus)).toEqual(['in_fulfillment','fulfilled','delivered']);
 });
 it('denies access without active driver capability or service audience',async()=>{
   await expect(setup({},false).svc.board(principal)).rejects.toThrow('دسترسی فعال راننده');
   await expect(setup().svc.board({...principal,audience:'dehaat-business-api'})).rejects.toThrow('دسترسی فعال راننده');
 });
});

describe('driver board visibility and historical dossiers',()=>{
 const dossier={vehicleType:'pickup',capacityKg:500,cargoVolumeM3:5,refrigerated:false,plateNumber:'12ب345',driverLicenseNumber:'1234567890',
   driverLicenseExpiresAt:'2099-01-01',insuranceExpiresAt:'2099-01-01',serviceProvinceCodes:['مازندران'],serviceCityCodes:[]};
 it('resolves an approved legacy province name without creating additional coverage; permits missing map pin',async()=>{
   const db={collection:(name:string)=>name==='capability_grants'?{findOne:async()=>({})}:name==='account_upgrade_requests'?{findOne:async()=>({details:dossier})}:name==='provinces'?{find:()=>({toArray:async()=>[{code:'21',name:'مازندران'},{code:'22',name:'تهران'}]})}:null};
   const applyMetaEvent=jest.fn();
 const svc=new DispatchService(db as any,{findOne:()=>chain(null)} as any,{} as any,{} as any,{} as any,{} as any,{} as any,{} as any);
   const ctx=await (svc as any).driverContext(principal);
   expect(ctx.cap.provinces).toEqual(['21']);expect(ctx.point).toBeNull();
   await expect((svc as any).approvedCoverage(['نام نامعتبر'],'provinces')).rejects.toThrow('محدوده فعالیت');
 });
 it('shows a compatible order without a GPS pin while separating orders still waiting for publication',async()=>{
   const t=setup();const d=detail();await (t.svc as any).publication(d);
   const r=t.saved;
   const cap={capacityKg:500,capacityM3:5,classes:['produce','small_parcel'],provinces:['21','22'],cities:[],refrigerated:false};
   const svc=t.svc as any;
   jest.spyOn(svc,'driverContext').mockResolvedValue({memberId,d:dossier,cap,point:null,vehicleClass:'pickup'});
   const reconcile=jest.spyOn(svc,'reconcile').mockResolvedValue(false);
   jest.spyOn(svc,'ownedTrips').mockResolvedValue([]);
   svc.requests.find=()=>({sort:()=>({limit:()=>chain([r])})});
   svc.requests.countDocuments=()=>({exec:async()=>1});
   svc.requests.aggregate=()=>({exec:async()=>[{pickup:[{count:2}],capacity:[{count:1}]}]});
   svc.db.collection=(name:string)=>name==='orders'?{find:()=>({toArray:async()=>[d.order]})}:name==='orderMeta'?{find:()=>({toArray:async()=>[{...d.meta,orderCode:d.order.orderCode}]}),aggregate:()=>({toArray:async()=>[{pending:[{count:1}],preparing:[{count:3}],shipmentNotReady:[{count:1}]}]})}:name==='provinces'?{find:()=>({toArray:async()=>[{code:'21',name:'مازندران'},{code:'22',name:'تهران'}]})}:null;
   const board=await svc.board(principal);
   expect(reconcile).toHaveBeenCalledWith(['21','22']);
   expect(board).toMatchObject({origin:null,locationRequired:true,coverage:[{code:'21',name:'مازندران'},{code:'22',name:'تهران'}],availability:{compatible:1,publishedInRegion:1,pendingPublication:1,preparing:3,shipmentNotReady:1,blocked:{pickup:2,capacity:1}}});
   expect(board.requests[0]).toMatchObject({orderCode:d.order.orderCode,distanceKm:null});expect(board.suggestions).toEqual([]);
 });
 it('publishes an older order with no saved offer origin when it has exactly one approved pickup and known load',async()=>{
   const t=setup();const d=detail();d.order.deliverySnapshot.origins=[];
   expect((await (t.svc as any).publication(d)).request).toMatchObject({orderCode:d.order.orderCode,pickup:{coordinates:[52.4,36.4]}});
 });
});

describe('read-only unfiltered dispatch diagnostic',()=>{
 const code='D0509000001';
 const d=detail();d.order.orderCode=code;
 const cap={capacityKg:100,capacityM3:50,classes:['produce'],provinces:['21'],cities:['210'],refrigerated:false};
 function fixture(env:Record<string,string>,opts:{owned?:boolean;allowed?:boolean;orphan?:boolean;published?:boolean}={}) {
   const header={...d.order,shippingMethod:'platform_weekly',deliverySnapshot:{...d.order.deliverySnapshot,provinceCode:'22',recipientMobile:'SECRET_PHONE'}};
   const snapshot={...d.meta,orderCode:code,orderStatus:'accepted',shipmentStatus:'not_ready',paymentStatus:'pending'};
   const request={orderCode:code,orderId:String(orderId),status:'ready',deliveryMethod:'platform_weekly',currencyCode:'IRR',deliveryCodeNonce:'SECRET_NONCE',freightPaid:true,
     weightKg:200,volumeM3:1,shipmentClass:'produce',pickup:{provinceCode:'21',cityCode:'210',address:'SECRET_ADDRESS',coordinates:[52.4,36.4]},delivery:{provinceCode:'22',cityCode:'220',address:'SECRET_ADDRESS',coordinates:[52.6,36.5]}};
   const queries:Record<string,any>={};
   const cursor=(rows:any[])=>({sort:()=>({limit:()=>({toArray:async()=>rows})}),toArray:async()=>rows});
   const db={collection:(name:string)=>({findOne:async()=>opts.allowed===false?null:{},find:(filter:any,options:any)=>{
     queries[name]={filter,options};
     if(name==='organization_memberships')return cursor(opts.owned?[{organizationId:orgId}]:[]);
     if(name==='organization_memberships')return {findOne:async()=>({})};
   if(name==='pickup_delivery_attempts')return {updateOne:async()=>({modifiedCount:1})};
   if(name==='capability_grants')return cursor(opts.owned?[{organizationId:orgId}]:[]);
     if(name==='orders')return cursor(!opts.orphan&&(!filter.sellerOrganizationId||filter.sellerOrganizationId.$in.some((v:any)=>String(v)===String(orgId)))?[header]:[]);
     if(name==='orderMeta')return cursor(filter.orderCode.$in.includes(code)?[snapshot]:[]);
     if(name==='logistics_requests')return cursor(filter.orderCode.$in.includes(code)&&(opts.published||opts.orphan)?[request]:[]);
     return cursor([]);
   }})};
   const applyMetaEvent=jest.fn();
 const svc=new DispatchService(db as any,{} as any,{} as any,{} as any,{} as any,{} as any,{} as any,{get:(key:string)=>env[key]} as any);
   jest.spyOn(svc as any,'driverContext').mockResolvedValue({cap});
   return {svc,queries};
 }
 it('finds an unpaid order not ready for shipment and without a load, without filtering it',async()=>{
   const t=fixture({LOGISTICS_DIAGNOSTICS:'true',NODE_ENV:'development'});
   const result=await t.svc.diagnostic(principal,code);
   expect(result.scope).toBe('all');expect(t.queries.orders.filter).toEqual({orderCode:code});
   expect(result.orders).toHaveLength(1);expect(result.orders[0]).toMatchObject({orderCode:code,orderExists:true,stateExists:true,requestExists:false,orderStatus:'accepted',shipmentStatus:'not_ready',checks:{payment:false,readiness:false,publication:false,territory:null}});
   expect(JSON.stringify(result)).not.toContain('SECRET_PHONE');
 });
 it('lists recent orders without eligibility filters and reports capacity/territory mismatch without exposing PII or secrets',async()=>{
   const t=fixture({LOGISTICS_DIAGNOSTICS:'true'}, {published:true});
   const result=await t.svc.diagnostic(principal);
   expect(t.queries.orders.filter).toEqual({});expect(result.orders[0].checks).toMatchObject({territory:false,capacity:false,vehicle:true,coordinates:true});
   expect(JSON.stringify(result)).not.toMatch(/SECRET_|52\.4|52\.6/);
 });
 it('detects an orphaned transport/state record in local exact search',async()=>{
   const t=fixture({LOGISTICS_DIAGNOSTICS:'true'}, {orphan:true});
   const result=await t.svc.diagnostic(principal,code);
   expect(result.orders[0]).toMatchObject({orderExists:false,stateExists:true,requestExists:true});
 });
 it('does not disclose orders outside the authorized producer scope even with the flag in production',async()=>{
   const t=fixture({LOGISTICS_DIAGNOSTICS:'true',NODE_ENV:'production'});
   expect(await t.svc.diagnostic(principal,code)).toMatchObject({scope:'own',orders:[]});
   expect(t.queries.orders.filter).toEqual({orderCode:code,sellerOrganizationId:{$in:[]}});
   expect(t.queries.logistics_requests.filter.orderCode.$in).toEqual([]);
   const owned=fixture({}, {owned:true});expect((await owned.svc.diagnostic(principal,code)).orders).toHaveLength(1);
 });
 it('still requires driver grant and service audience; rejects invalid code input',async()=>{
   await expect(fixture({LOGISTICS_DIAGNOSTICS:'true'},{allowed:false}).svc.diagnostic(principal,code)).rejects.toThrow('دسترسی فعال راننده');
   const t=fixture({LOGISTICS_DIAGNOSTICS:'true'});
   await expect(t.svc.diagnostic({...principal,audience:'dehaat-business-api'},code)).rejects.toThrow('دسترسی فعال راننده');
   await expect(t.svc.diagnostic(principal,'invalid')).rejects.toThrow('کد سفارش معتبر نیست');
 });
});

