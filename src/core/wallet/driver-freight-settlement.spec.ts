import { WalletService } from './wallet.service';
import { WalletDocumentType, WalletOperationStatus, WalletOperationType } from './domain/wallet.enums';

const input = { orderCode: 'D0509000004', buyerId: '507f1f77bcf86cd799439011', driverCustomerId: '507f1f77bcf86cd799439012', driverMemberId: '507f1f77bcf86cd799439013', paidMinor: 1200, amountMinor: 200 };
const walletId = '507f1f77bcf86cd799439014';
const query = (value: any) => ({ lean: () => ({ exec: async () => value }) });
function setup() {
  const service: any = Object.create(WalletService.prototype);
  service.operations = { findOne: jest.fn().mockReturnValue(query(null)), updateOne: jest.fn() };
  service.verifiedMarketplacePayment = jest.fn().mockResolvedValue({ document: { _id: 'capture' }, legacy: false, documents: [{ documentType: WalletDocumentType.MARKETPLACE_PAYMENT, lines: [{ accountKey: 'system:marketplace-order:' + input.orderCode, currencyCode: 'IRR', debitMinor: 0, creditMinor: 1200 }] }, { documentType: WalletDocumentType.PRODUCER_SALE_SETTLEMENT, lines: [{ accountKey: 'system:marketplace-order:' + input.orderCode, currencyCode: 'IRR', debitMinor: 1000, creditMinor: 0 }] }] });
  service.getCustomerRialWallet = jest.fn().mockResolvedValue({ _id: walletId, currencyCode: 'IRR' });
  service.operation = jest.fn().mockResolvedValue({ _id: 'settlement' });
  return service;
}
describe('driver freight wallet settlement', () => {
  it('credits the exact freight once using the account wallet and a stable order key', async () => {
    const s = setup(); await s.settleDriverFreight(input, { actorType: 'system' });
    expect(s.getCustomerRialWallet).toHaveBeenCalledWith(input.driverCustomerId, { actorType: 'system' });
    const [payload, key] = s.operation.mock.calls[0];
    expect(key).toBe('marketplace-order:' + input.orderCode + ':driver-freight:v1');
    expect(payload.deltas).toEqual([{ walletId, availableDelta: 200, reservedDelta: 0, amountMinor: 200, direction: 'credit' }]);
    expect(payload.journalLines).toMatchObject([{ accountKey: 'system:marketplace-order:' + input.orderCode, debitMinor: 200, creditMinor: 0 }, { accountKey: 'wallet:' + walletId + ':available', debitMinor: 0, creditMinor: 200 }]);
  });
  it('replays a matching posted operation rather than creating another credit', async () => {
    const s = setup(), payload = { metadata: { ...input } };
    s.operations.findOne.mockReturnValue(query({ status: WalletOperationStatus.POSTED, operationType: WalletOperationType.DRIVER_FREIGHT_SETTLEMENT, payload }));
    await s.settleDriverFreight(input, { actorType: 'system' });
    expect(s.operation).toHaveBeenCalledWith(payload, 'marketplace-order:' + input.orderCode + ':driver-freight:v1', { actorType: 'system' });
    expect(s.getCustomerRialWallet).not.toHaveBeenCalled();
  });
  it('blocks a different driver on retry and amounts exceeding the order balance', async () => {
    const s = setup();
    s.operations.findOne.mockReturnValue(query({ status: WalletOperationStatus.POSTED, operationType: WalletOperationType.DRIVER_FREIGHT_SETTLEMENT, payload: { metadata: { ...input, driverCustomerId: 'different' } } }));
    await expect(s.settleDriverFreight(input, { actorType: 'system' })).rejects.toThrow();
    s.operations.findOne.mockReturnValue(query(null));
    await expect(s.settleDriverFreight({ ...input, amountMinor: 201 }, { actorType: 'system' })).rejects.toThrow();
    expect(s.operation).not.toHaveBeenCalled();
  });
});
