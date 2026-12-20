import { Types } from 'mongoose';
import { DriverSettlementService } from './driver-settlement.service';

const oid = () => new Types.ObjectId();
const query = (value: any) => ({ lean: () => ({ exec: async () => value }) });
function setup() {
  const requestId = oid(), tripId = oid(), driverId = oid(), memberId = oid(), customerId = oid(), buyerId = oid(), orderId = oid();
  const row: any = { _id: requestId, tripId, orderId: String(orderId), orderCode: 'D0509000004', freightPaid: true, currencyCode: 'IRR', customerFreightMinor: 200 };
  const order: any = { _id: orderId, buyerId, channel: 'b2c', buyerType: 'customer', paymentMethod: 'wallet', paymentTerms: 'prepaid', currencyCode: 'IRR', grandTotalMinor: 1200, sellerSubtotalMinor: 1000, taxMinor: 0, platformFeeMinor: 0, shippingMinor: 200 };
  const meta: any = { orderStatus: 'delivered', paymentStatus: 'paid', fulfillmentStatus: 'fulfilled', refundStatus: 'not_requested' };
  const updates: any[] = [];
  const requests: any = { findOneAndUpdate: jest.fn().mockReturnValue(query(row)), updateOne: jest.fn((_q: any, change: any) => ({ exec: async () => { updates.push(change); } })),
    db: { collection: (name: string) => ({ findOne: async () => name === 'member_accounts' ? { customerId } : name === 'customers' ? { _id: customerId } : { _id: oid() } }) } };
  const trips: any = { findById: jest.fn().mockReturnValue(query({ driverId, requestIds: [requestId] })) };
  const drivers: any = { findById: jest.fn().mockReturnValue(query({ userId: memberId })) };
  const orders: any = { getOrderDetail: jest.fn().mockImplementation(async () => ({ order, meta })) };
  const wallet: any = { settleDriverFreight: jest.fn().mockResolvedValue({ _id: oid() }), verifiedMarketplacePayment: jest.fn().mockResolvedValue({}) };
  const service = new DriverSettlementService(requests, trips, drivers, orders, wallet);
  return { service, row, order, meta, wallet, updates, requests, trips, drivers };
}

describe('driver freight settlement', () => {
  it('credits the linked account after a trusted delivery, and records the document', async () => {
    const t = setup(); await t.service.trySettle(String(t.row._id));
    expect(t.wallet.settleDriverFreight).toHaveBeenCalledWith(expect.objectContaining({ orderCode: t.row.orderCode, paidMinor: 1200, amountMinor: 200 }), { actorType: 'system' });
    expect(t.updates.some(x => x.$set?.driverSettlementStatus === 'posted')).toBe(true);
  });
  it.each(['pending', 'refunded'])('keeps unpaid or refunded orders pending (%s)', async status => {
    const t = setup(); if (status === 'pending') t.meta.paymentStatus = status; else t.meta.refundStatus = status;
    await t.service.trySettle(String(t.row._id));
    expect(t.wallet.settleDriverFreight).not.toHaveBeenCalled();
    expect(t.updates.some(x => x.$set?.driverSettlementStatus === 'posted')).toBe(false);
  });
  it('does not pay when the recorded freight differs from the canonical order', async () => {
    const t = setup(); t.order.shippingMinor = 201;
    await t.service.trySettle(String(t.row._id));
    expect(t.wallet.settleDriverFreight).not.toHaveBeenCalled();
  });
  it('records a zero fare only after verifying the customer payment', async () => {
    const t = setup(); t.row.customerFreightMinor = 0; t.order.shippingMinor = 0;
    await t.service.trySettle(String(t.row._id));
    expect(t.wallet.verifiedMarketplacePayment).toHaveBeenCalled();
    expect(t.wallet.settleDriverFreight).not.toHaveBeenCalled();
    expect(t.updates.some(x => x.$set?.driverSettlementStatus === 'zero')).toBe(true);
  });
});
