import { WalletService } from './wallet.service';
import { WalletDocumentType, WalletOperationStatus, WalletOperationType } from './domain/wallet.enums';

const order = { orderCode: 'D0510000001', buyerId: '507f1f77bcf86cd799439011', producerId: '507f1f77bcf86cd799439012', paidMinor: 1200, amountMinor: 1000 };
const buyerWalletId = '507f1f77bcf86cd799439013';
const sellerWalletId = '507f1f77bcf86cd799439014';
const query = (value: any) => ({ lean: () => ({ exec: async () => value }) });
function setup() {
  const service: any = Object.create(WalletService.prototype);
  service.operations = { findOne: jest.fn().mockImplementation((filter:any)=>query(filter._id ? {payload:{metadata:{buyerId:order.buyerId,amountMinor:1200}},walletChanges:[{walletId:buyerWalletId,ownerType:'customer',ownerId:order.buyerId,direction:'debit',currencyCode:'IRR',amountMinor:1200}]} : null)), exists: jest.fn().mockResolvedValue(true) };
  service.getCustomerRialWallet = jest.fn().mockImplementation((id:any,actor:any)=>service.getOrCreateWallet('customer',id,'IRR',actor));
  service.findWallet = jest.fn().mockResolvedValue({ _id: buyerWalletId });
  service.getOrCreateWallet = jest.fn().mockResolvedValue({ _id: sellerWalletId, currencyCode: 'IRR' });
  service.wallets = { find: jest.fn().mockReturnValue({ select: () => query([{ _id: sellerWalletId }]) }) };
  const capture = { _id: 'capture-document', operationId: 'capture-operation', documentType: WalletDocumentType.MARKETPLACE_PAYMENT, lines: [
    { accountKey: 'wallet:' + buyerWalletId + ':available', currencyCode: 'IRR', debitMinor: 1200, creditMinor: 0 },
    { accountKey: 'system:marketplace-order:' + order.orderCode, currencyCode: 'IRR', debitMinor: 0, creditMinor: 1200 },
  ] };
  service.documents = { find: jest.fn().mockReturnValue(query([capture])) };
  service.transactions = { findOne: jest.fn().mockReturnValue(query({availableBeforeMinor:1500,availableAfterMinor:300})) };
  service.operation = jest.fn().mockResolvedValue({ _id: 'settlement' });
  return { service, capture };
}
describe('producer sale settlement', () => {
  it('credits only merchandise in the producer IRR wallet with balanced clearing and a stable key', async () => {
    const { service } = setup();
    await service.settleProducerSale(order, { actorType: 'system' });
    expect(service.getOrCreateWallet).toHaveBeenCalledWith('organization', order.producerId, 'IRR', { actorType: 'system' });
    const [payload, key] = service.operation.mock.calls[0];
    expect(key).toBe('marketplace-order:' + order.orderCode + ':producer-sale:v1');
    expect(payload.deltas).toEqual([{walletId:sellerWalletId,availableDelta:1000,reservedDelta:0,amountMinor:1000,direction:'credit'}]);
    expect(payload.journalLines).toMatchObject([{accountKey:'system:marketplace-order:'+order.orderCode, debitMinor:1000, creditMinor:0,currencyCode:'IRR'}, {accountKey:'wallet:'+sellerWalletId+':available', debitMinor:0,creditMinor:1000,currencyCode:'IRR'}]);
    expect(payload.referenceId).toBe(order.orderCode);
  });
  it('replays the persisted operation instead of constructing a second credit', async () => {
    const { service } = setup();
    const payload={metadata:{...order}, operationType:WalletOperationType.PRODUCER_SALE_SETTLEMENT};
    service.operations.findOne.mockReturnValue(query({ status:WalletOperationStatus.POSTED,operationType:WalletOperationType.PRODUCER_SALE_SETTLEMENT,payload }));
    await service.settleProducerSale(order, {actorType:'system'});
    expect(service.operation).toHaveBeenCalledWith(payload,'marketplace-order:'+order.orderCode+':producer-sale:v1',{actorType:'system'});
    expect(service.getOrCreateWallet).not.toHaveBeenCalled();
  });
  it('refuses missing, mismatched and unposted capture documents', async () => {
    const { service, capture } = setup();
    service.documents.find.mockReturnValue(query([]));
    await expect(service.settleProducerSale(order,{actorType:'system'})).rejects.toThrow();
    service.documents.find.mockReturnValue(query([{...capture,lines:[{...capture.lines[0],debitMinor:1100},capture.lines[1]]}]));
    await expect(service.settleProducerSale(order,{actorType:'system'})).rejects.toThrow();
    service.documents.find.mockReturnValue(query([capture]));
    service.operations.exists.mockResolvedValue(false);
    await expect(service.settleProducerSale(order,{actorType:'system'})).rejects.toThrow();
    expect(service.operation).not.toHaveBeenCalled();
  });
  it('blocks existing order-linked credits rather than issuing another sale payment', async () => {
    const { service, capture } = setup();
    service.documents.find.mockReturnValue(query([capture,{documentType:'adjustment',lines:[{walletId:sellerWalletId,creditMinor:1000}]}]));
    await expect(service.settleProducerSale(order,{actorType:'system'})).rejects.toThrow(/existing order-linked producer credit/);
    expect(service.operation).not.toHaveBeenCalled();
  });
});

describe('marketplace checkout debit',()=>{
  it('moves available IRR to the order liability, not cash or seller, and uses a stable order key',async()=>{
    const {service}=setup();
    service.documents.find.mockReturnValue(query([]));
    service.getOrCreateWallet.mockResolvedValue({_id:buyerWalletId,currencyCode:'IRR',status:'active',availableMinor:2000});
    service.verifiedMarketplacePayment=jest.fn().mockResolvedValue({document:{_id:'paid'}});
    await service.chargeMarketplaceOrder({orderCode:order.orderCode,buyerId:order.buyerId,amountMinor:1200},{actorType:'system'});
    const [payload,key]=service.operation.mock.calls[0];
    expect(key).toBe('marketplace-order:'+order.orderCode+':payment:v1');
    expect(payload.deltas).toEqual([{walletId:buyerWalletId,availableDelta:-1200,reservedDelta:0,amountMinor:1200,direction:'debit'}]);
    expect(payload.journalLines).toMatchObject([
      {accountKey:'wallet:'+buyerWalletId+':available',debitMinor:1200,creditMinor:0},
      {accountKey:'system:marketplace-order:'+order.orderCode,accountType:'liability',debitMinor:0,creditMinor:1200},
    ]);
  });
  it('does not trust an order payment status without a verified customer debit transaction',async()=>{
    const {service}=setup();
    service.transactions.findOne.mockReturnValue(query(null));
    await expect(service.verifiedMarketplacePayment(order.orderCode,order.buyerId,1200)).rejects.toThrow();
  });
  it('replays a posted payment even when available balance has already been spent',async()=>{
    const {service}=setup();
    const payload={metadata:{buyerId:order.buyerId,amountMinor:1200},operationType:WalletOperationType.MARKETPLACE_PAYMENT};
    service.operations.findOne.mockReturnValue(query({status:WalletOperationStatus.POSTED,operationType:WalletOperationType.MARKETPLACE_PAYMENT,payload}));
    service.verifiedMarketplacePayment=jest.fn().mockResolvedValue({document:{_id:'paid'}});
    await service.chargeMarketplaceOrder({orderCode:order.orderCode,buyerId:order.buyerId,amountMinor:1200},{actorType:'system'});
    expect(service.operation).toHaveBeenCalledWith(payload,'marketplace-order:'+order.orderCode+':payment:v1',{actorType:'system'});
    expect(service.getOrCreateWallet).not.toHaveBeenCalled();
  });
});

describe('shared producer buyer wallet',()=>{
  it('uses the original posted organization debit even if ownership subsequently changes',async()=>{
    const {service}=setup();
    service.operations.findOne.mockReturnValue(query({payload:{metadata:{buyerId:order.buyerId,walletId:buyerWalletId,amountMinor:1200}},walletChanges:[{walletId:buyerWalletId,ownerType:'organization',ownerId:order.producerId,direction:'debit',currencyCode:'IRR',amountMinor:1200}]}));
    await expect(service.verifiedMarketplacePayment(order.orderCode,order.buyerId,1200)).resolves.toMatchObject({walletId:buyerWalletId});
    await expect(service.verifiedMarketplacePayment(order.orderCode,order.producerId,1200)).rejects.toThrow();
  });
});

describe('customer rial wallet selection',()=>{
  const member='507f1f77bcf86cd799439015';
  it('shares the single approved owned producer wallet and leaves other customers personal',async()=>{
    const service:any=Object.create(WalletService.prototype);
    const members={find:jest.fn().mockReturnValue({limit:()=>({toArray:async()=>[{_id:member}]})})};
    const memberships={find:jest.fn().mockReturnValue({toArray:async()=>[{organizationId:order.producerId}]})};
    const organizations={find:jest.fn().mockReturnValue({toArray:async()=>[{_id:order.producerId}]})};
    service.wallets={db:{collection:(name:string)=>name==='member_accounts'?members:name==='organization_memberships'?memberships:organizations}};
    service.getOrCreateWallet=jest.fn().mockResolvedValue({_id:sellerWalletId});
    await service.getCustomerRialWallet(order.buyerId);
    expect(service.getOrCreateWallet).toHaveBeenLastCalledWith('organization',order.producerId,'IRR',{actorType:'system'});
    memberships.find.mockReturnValue({toArray:async()=>[]});
    await service.getCustomerRialWallet(order.buyerId);
    expect(service.getOrCreateWallet).toHaveBeenLastCalledWith('customer',order.buyerId,'IRR',{actorType:'system'});
    memberships.find.mockReturnValue({toArray:async()=>[{organizationId:order.producerId}]});
    organizations.find.mockReturnValue({toArray:async()=>[{_id:order.producerId},{_id:buyerWalletId}]});
    await expect(service.getCustomerRialWallet(order.buyerId)).rejects.toThrow();
  });
});
