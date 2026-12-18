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
 const requests={findOne:jest.fn((filter:any)=>chain(saved&&(!filter.status||saved.status===filter.status)?saved:null)),updateOne:jest.fn((_:any,update:any)=>({exec:async()=>{if(!saved)saved={...update.$setOnInsert,_id:new Types.ObjectId()};}}))};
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
