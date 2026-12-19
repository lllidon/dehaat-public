import { ShippingService, validateRates } from './shipping';
import { ConflictException } from '@nestjs/common';

const rates = {base:100,km:0,kg:10,unit:5,cubicMeter:0,coldPercent:20,fragilePercent:0,roadPercent:100};
const productId='abc123abc123abc123abc123';
function setup(method:string, policyRates:typeof rates|null = rates) {
  const db = {collection:()=>({findOne:async()=>policyRates?({rates:{...policyRates},version:'v1'}):null,
    find:()=>({toArray:async()=>[{_id:productId,physical:{requiresRefrigeration:true}}]})})};
  const service = new ShippingService(db as any);
  const input:any = {orders:['a','b'].map(id=>({
    buyerId:'c',sellerSnapshot:{id},shippingMethod:method,fulfillmentMode:method==='customer_pickup'?'pickup':'delivery',
    deliverySnapshot:method==='customer_pickup'?{}:{addressId:'x',origins:[[51,35]],location:{coordinates:[52,35]}},
    items:[{productId,quantityMilli:2000,baseUnitCode:'KG'}],
  }))};
  return {service,input};
}

describe('customer shipping',()=>{
  it.each([['customer_pickup',0],['platform_weekly',0],['platform_express',312],['platform_shared',104]] as const)('%s',async(method,total)=>{
    const {service,input}=setup(method);
    const quote=await service.quote('c',input);
    expect(quote.shippingMinor).toBe(total);
    for(const order of input.orders){order.shippingQuoteId=quote.quoteId;order.shippingMinor=999;}
    await service.quote('c',input,true);
    expect(input.orders.map((o:any)=>o.shippingMinor)).toEqual([total/2,total/2]);
  });
  it('rejects stale quantities before charging',async()=>{
    const {service,input}=setup('platform_express');
    const quote=await service.quote('c',input);
    for(const order of input.orders)order.shippingQuoteId=quote.quoteId;
    input.orders[0].items[0].quantityMilli++;
    await expect(service.quote('c',input,true)).rejects.toBeInstanceOf(ConflictException);
  });
  it('rejects legacy methods and invalid rates',async()=>{
    const {service,input}=setup('seller_delivery');
    await expect(service.quote('c',input)).rejects.toThrow();
    expect(()=>validateRates({...rates,km:-1})).toThrow();
  });
  it('requires a configured tariff for paid delivery',async()=>{
    const {service,input}=setup('platform_express',null);
    await expect(service.quote('c',input)).rejects.toThrow('تعرفه معتبر حمل');
    expect(()=>validateRates({...rates,base:0,km:0,kg:0,cubicMeter:0,unit:0})).toThrow();
  });
});
