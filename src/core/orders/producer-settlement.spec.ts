import { OrderService } from './order.service';
const orderCode='D0510000001';
const producerId='507f1f77bcf86cd799439012';
const buyerId='507f1f77bcf86cd799439011';
const stateId='507f1f77bcf86cd799439015';
const documentId='507f1f77bcf86cd799439016';
function setup() {
  const svc:any=Object.create(OrderService.prototype);
  const state={_id:stateId,producerSettlementStatus:'pending',orderStatus:'delivered',paymentStatus:'paid',fulfillmentStatus:'fulfilled',refundStatus:'not_requested'};
  const order={channel:'b2c',sellerSnapshot:{type:'producer',id:producerId},sellerOrganizationId:producerId,buyerId,buyerType:'customer',paymentMethod:'wallet',paymentTerms:'prepaid',currencyCode:'IRR',sellerSubtotalMinor:1000,customerSubtotalMinor:1000,grandTotalMinor:1200,shippingMinor:200,taxMinor:0,discountMinor:0,platformFeeMinor:0};
  svc.getOrderDetail=jest.fn().mockResolvedValue({order,meta:state});
  svc.meta={
    findOneAndUpdate:jest.fn().mockReturnValue({exec:async()=>state}),
    findOne:jest.fn().mockReturnValue({lean:()=>({exec:async()=>({_id:'delivery'})})}),
    updateOne:jest.fn().mockReturnValue({exec:async()=>({modifiedCount:1})}),
  };
  svc.wallet={settleProducerSale:jest.fn().mockResolvedValue({_id:documentId})};
  return {svc,state,order};
}
describe('delivered producer order orchestration',()=>{
  it('settles seller merchandise only and records the posted document',async()=>{
    const {svc}=setup();
    expect(await svc.settleDeliveredProducerOrder(orderCode,{actorType:'system'})).toEqual({status:'posted',documentId});
    expect(svc.wallet.settleProducerSale).toHaveBeenCalledWith({orderCode,buyerId,producerId,paidMinor:1200,amountMinor:1000},{actorType:'system'});
    expect(svc.meta.updateOne).toHaveBeenCalledWith(expect.objectContaining({_id:stateId}),{$set:{producerSettlementStatus:'posted',producerSettlementDocumentId:documentId,producerSettlementError:null}});
  });
  it('does not re-credit an already posted order',async()=>{
    const {svc,state}=setup();Object.assign(state,{producerSettlementStatus:'posted',producerSettlementDocumentId:documentId});
    expect(await svc.settleDeliveredProducerOrder(orderCode,{actorType:'system'})).toMatchObject({duplicate:true});
    expect(svc.wallet.settleProducerSale).not.toHaveBeenCalled();
  });
  it('does not settle when the payment/delivery/refund lock predicate fails',async()=>{
    const {svc}=setup();svc.meta.findOneAndUpdate.mockReturnValue({exec:async()=>null});
    await expect(svc.settleDeliveredProducerOrder(orderCode,{actorType:'system'})).rejects.toThrow();
    expect(svc.wallet.settleProducerSale).not.toHaveBeenCalled();
  });
  it('does not settle uncertain discounts or platform fees',async()=>{
    const {svc,order}=setup();order.discountMinor=100;
    await expect(svc.settleDeliveredProducerOrder(orderCode,{actorType:'system'})).rejects.toThrow(/finance reconciliation/);
    expect(svc.wallet.settleProducerSale).not.toHaveBeenCalled();
  });
  it('records a failed posting for recovery without claiming settlement was posted',async()=>{
    const {svc}=setup();svc.wallet.settleProducerSale.mockRejectedValue(new Error('wallet busy'));
    await expect(svc.settleDeliveredProducerOrder(orderCode,{actorType:'system'})).rejects.toThrow('wallet busy');
    expect(svc.meta.updateOne).toHaveBeenCalledWith(expect.objectContaining({_id:stateId}),{$set:{producerSettlementError:'wallet busy'}});
  });
});
