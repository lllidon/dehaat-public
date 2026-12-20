import { ConflictException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { OrderService } from '../orders/order.service';
import { WalletService } from '../wallet/wallet.service';
import { LogisticsRequestStatus } from './domain/logistics.enums';
import { LogisticsDriverRecord, LogisticsRequestRecord, LogisticsTripRecord } from './infrastructure/persistence/logistics.schema';

/** Settles only requests published after driver settlement was enabled. */
@Injectable()
export class DriverSettlementService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DriverSettlementService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    @InjectModel(LogisticsRequestRecord.name) private readonly requests: Model<LogisticsRequestRecord>,
    @InjectModel(LogisticsTripRecord.name) private readonly trips: Model<LogisticsTripRecord>,
    @InjectModel(LogisticsDriverRecord.name) private readonly drivers: Model<LogisticsDriverRecord>,
    private readonly orders: OrderService,
    private readonly wallet: WalletService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => { void this.recover(); }, 30_000);
    this.timer.unref();
    void this.recover();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async recover() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await this.requests.find({ status: LogisticsRequestStatus.DELIVERED, driverSettlementStatus: 'pending',
        $or: [{ driverSettlementAttemptAt: null }, { driverSettlementAttemptAt: { $lt: new Date(Date.now() - 60_000) } }],
      }).select('_id').sort({ driverSettlementAttemptAt: 1, _id: 1 }).limit(50).lean().exec();
      for (const row of rows) await this.trySettle(String(row._id));
    } catch (error: any) { this.logger.warn('Driver settlement recovery: ' + (error?.message ?? 'unknown error')); }
    finally { this.running = false; }
  }

  async trySettle(requestId: string) {
    if (!Types.ObjectId.isValid(requestId)) throw new ConflictException('شناسه درخواست حمل معتبر نیست.');
    const lockId = new Types.ObjectId(), now = new Date();
    const row = await this.requests.findOneAndUpdate({ _id: new Types.ObjectId(requestId), status: LogisticsRequestStatus.DELIVERED, driverSettlementStatus: 'pending',
      $or: [{ driverSettlementLockId: null }, { driverSettlementLockAt: { $lt: new Date(+now - 5 * 60_000) } }],
    }, { $set: { driverSettlementLockId: lockId, driverSettlementLockAt: now, driverSettlementAttemptAt: now } }, { returnDocument: 'after' }).lean().exec();
    if (!row) return;
    try {
      if (!row.tripId || !row.freightPaid || row.currencyCode !== 'IRR' || !Number.isSafeInteger(row.customerFreightMinor) || Number(row.customerFreightMinor) < 0)
        throw new ConflictException('اطلاعات مالی یا سفر حمل کامل نیست.');
      const trip = await this.trips.findById(row.tripId).lean().exec();
      if (!trip || !trip.requestIds.some(id => String(id) === String(row._id))) throw new ConflictException('سفر راننده با درخواست حمل تطبیق ندارد.');
      const driver = await this.drivers.findById(trip.driverId).lean().exec();
      if (!driver?.userId) throw new ConflictException('حساب راننده مشخص نیست.');
      const member = await this.requests.db.collection('member_accounts').findOne({ _id: driver.userId, status: 'active' });
      if (!member?.customerId || !Types.ObjectId.isValid(String(member.customerId))) throw new ConflictException('حساب کاربری راننده به کیف پول مشتری متصل نیست.');
      const customer = await this.requests.db.collection('customers').findOne({ _id: member.customerId, status: { $ne: 'archived' } });
      if (!customer) throw new ConflictException('پروفایل حساب کاربری راننده فعال نیست.');
      const { order, meta } = await this.orders.getOrderDetail(row.orderCode);
      if (String(order._id) !== row.orderId || order.channel !== 'b2c' || order.buyerType !== 'customer' || order.paymentMethod !== 'wallet' || order.paymentTerms !== 'prepaid' || order.currencyCode !== 'IRR' ||
          !meta || !['delivered', 'closed'].includes(String(meta.orderStatus ?? '')) || meta.paymentStatus !== 'paid' || meta.fulfillmentStatus !== 'fulfilled' || !['not_requested', 'rejected'].includes(String(meta.refundStatus ?? '')))
        throw new ConflictException('سفارش برای تسویه خودکار واجد شرایط نیست.');
      const amount = Number(row.customerFreightMinor), paid = Number(order.grandTotalMinor);
      if (order.shippingMinor !== amount || !Number.isSafeInteger(paid) || paid <= 0 || !Number.isSafeInteger(order.sellerSubtotalMinor) || !Number.isSafeInteger(order.taxMinor) ||
          order.platformFeeMinor !== 0 || amount > paid - order.sellerSubtotalMinor - order.taxMinor || !Types.ObjectId.isValid(String(order.buyerId)))
        throw new ConflictException('مبلغ کرایه یا مانده مالی سفارش نیازمند بررسی است.');
      const delivery = await this.requests.db.collection('orderMeta').findOne({ orderCode: row.orderCode, recordType: 'event', scope: 'order',
        toStatus: 'delivered', processingStatus: 'applied', sourceSystem: 'dehaat-logistics', eventType: 'logistics_order_delivered' });
      if (!delivery) throw new ConflictException('سند تحویل نهایی سفارش یافت نشد.');
      if (amount === 0) {
        await this.wallet.verifiedMarketplacePayment(row.orderCode, String(order.buyerId), paid);
        await this.requests.updateOne({ _id: row._id, driverSettlementLockId: lockId }, { $set: { driverSettlementStatus: 'zero', driverSettlementError: null } }).exec();
        return;
      }
      const document = await this.wallet.settleDriverFreight({ orderCode: row.orderCode, buyerId: String(order.buyerId),
        driverCustomerId: String(member.customerId), driverMemberId: String(driver.userId), paidMinor: paid, amountMinor: amount }, { actorType: 'system' });
      if (!document?._id) throw new ConflictException('سند تسویه راننده هنوز ثبت نشده است.');
      await this.requests.updateOne({ _id: row._id, driverSettlementLockId: lockId }, { $set: {
        driverSettlementStatus: 'posted', driverSettlementDocumentId: document._id, driverSettlementError: null,
      } }).exec();
    } catch (error: any) {
      this.logger.warn('Driver settlement pending for ' + row.orderCode + ': ' + (error?.message ?? 'unknown error'));
      await this.requests.updateOne({ _id: row._id, driverSettlementLockId: lockId }, { $set: { driverSettlementError: String(error?.message ?? 'Settlement failed').slice(0, 500) } }).exec();
    } finally {
      await this.requests.updateOne({ _id: row._id, driverSettlementLockId: lockId }, { $set: { driverSettlementLockId: null, driverSettlementLockAt: null } }).exec();
    }
  }
}
