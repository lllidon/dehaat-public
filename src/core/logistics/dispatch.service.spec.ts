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
function setup(physical:any={standardDensityKgM3:500},allowed=true){
 let saved:any=null;
 const db={collection:(name:string)=>{
   if(name==='organizations')return {findOne:async()=>({_id:orgId,status:'approved',addresses:[{longitude:52.4,latitude:36.4,provinceCode:'21',cityCode:'210',address:'باغ'}]})};
   if(name==='account_upgrade_requests')return {find:()=>({sort:()=>({limit:()=>({toArray:async()=>[]})})})};
   if(name==='products')return {find:()=>({toArray:async()=>[{_id:productId,physical}]})};
   if(name==='capability_grants')return {findOne:async()=>allowed?{}:null};
   return {};
 }};
 const requests={findOne:jest.fn((filter:any)=>chain(saved&&(!filter.status||saved.status===filter.status)?saved:null)),updateOne:jest.fn((_:any,update:any)=>({exec:async()=>{if(!saved)saved={...update.$setOnInsert,_id:new Types.ObjectId()};else if(update.$set)Object.assign(saved,update.$set);}}))};
 const svc=new DispatchService(db as any,{} as any,{} as any,requests as any,{} as any,{getOrderDetail:async()=>detail()} as any,{} as any,{get:()=>undefined,getOrThrow:()=> 'test-key'} as any);
 return {svc,requests,get saved(){return saved;}};
}
describe('canonical order publication',()=>{
 it('publishes a paid ready weekly order at zero IRR freight exactly once, with correct physical quantities',async()=>{
   const t=setup(), d=detail();
   const published=await (t.svc as any).publication(d);
   expect(published.request).toMatchObject({orderId:String(orderId),orderCode:d.order.orderCode,deliveryMethod:'platform_weekly',customerFreightMinor:0,currencyCode:'IRR',weightKg:20,volumeM3:.04});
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
 it('never reveals delivery code for another customer and validates the real code hash',async()=>{
   const t=setup();await (t.svc as any).publication(detail());
   await expect(t.svc.customerCode(String(new Types.ObjectId()),detail().order.orderCode)).rejects.toThrow();
   await expect(t.svc.customerCode(String(buyerId),detail().order.orderCode)).rejects.toThrow();
   t.saved.status='in_transit';
   const result=await t.svc.customerCode(String(buyerId),detail().order.orderCode);
   expect(result.code).toMatch(/^\d{6}$/);expect(await compare(result.code,t.saved.deliveryCodeHash)).toBe(true);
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
