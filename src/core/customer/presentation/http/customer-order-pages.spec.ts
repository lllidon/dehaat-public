import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { Request } from 'express';
import { CustomerProfileController } from './customer-profile.controller';
import { customerOrderPipeline } from './customer-order-pages';

const buyer = new Types.ObjectId();
const orderId = new Types.ObjectId();
const query = (value:unknown)=>({select(){return this;},sort(){return this;},lean(){return this;},exec:async()=>value});
const order = {
  _id:orderId, buyerId:buyer, orderCode:'D0000000001', placedAt:new Date(), currencyCode:'IRR',
  buyerSnapshot:{name:'Customer',mobile:'123'},sellerSnapshot:{name:'Farm',privateToken:'private'},
  customerSubtotalMinor:100,discountMinor:10,taxMinor:5,shippingMinor:20,grandTotalMinor:115,
};
function controller(owned:boolean) {
  const instance = Object.create(CustomerProfileController.prototype);
  const items = jest.fn(()=>query([{lineNo:1,productName:'Product',lineTotalMinor:95}]));
  Object.assign(instance, {
    resolveCustomer:async()=>({customer:{_id:buyer}}),
    orders:{findOne:jest.fn(()=>query(owned?order:null))},
    orderItems:{find:items},
    orderMeta:{findOne:()=>query({paymentStatus:'paid'})},
    wallets:{listCurrencies:async()=>[]},
  });
  return {instance,items};
}
describe('customer orders',()=>{
  it('scopes invoice lookup to an authenticated buyer and returns original totals',async()=>{
    const {instance,items}=controller(true);
    const invoice=await instance.customerInvoice({} as Request,order.orderCode);
    expect(instance.orders.findOne).toHaveBeenCalledWith({orderCode:order.orderCode,buyerId:buyer,buyerType:'customer',creationStatus:'ready'});
    expect(items).toHaveBeenCalledWith({orderId});
    expect(invoice.grandTotalMinor).toBe(115);
    expect(invoice.seller).toEqual({name:'Farm',code:undefined});
  });
  it('never fetches lines for a missing or unowned order',async()=>{
    const {instance,items}=controller(false);
    await expect(instance.customerInvoice({} as Request,order.orderCode)).rejects.toBeInstanceOf(NotFoundException);
    expect(items).not.toHaveBeenCalled();
  });
  it('applies buyer scope and filters before skipping or limiting the visible page',()=>{
    const pipeline=customerOrderPipeline(buyer,'returned',8,8);
    expect(pipeline[0]).toEqual({$match:{buyerId:buyer,buyerType:'customer',creationStatus:'ready'}});
    expect(pipeline[pipeline.length-1]).toMatchObject({$facet:{items:[{$match:{group:'returned'}},{$skip:56},{$limit:8},{$project:{_id:0}}]}});
  });
});
