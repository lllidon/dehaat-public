import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import { Model, Types } from 'mongoose';
import {
  OrderBuyerType,
  OrderChannel,
  OrderCreationStatus,
  OrderCreationJobStatus,
  OrderFulfillmentStatus,
  OrderMetaProcessingStatus,
  OrderMetaRecordType,
  OrderMetaScope,
  OrderPaymentMethod,
  OrderPaymentTerms,
  OrderPaymentStatus,
  OrderRefundStatus,
  OrderShipmentStatus,
  OrderSourceSystem,
  OrderStatus,
} from './domain/order.enums';
import { formatDehaatOrderCode, getJalaliOrderPeriod } from './domain/order-number';
import { PRODUCT_QUALITY_OPTIONS } from '../catalog/domain/catalog.enums';
import { multiplyMinorByQuantityMilli, sumMinorAmounts } from './domain/order-money';
import {
  OrderCounterRecord,
  OrderCreationJobRecord,
  OrderItemRecord,
  OrderMetaRecord,
  OrderRecord,
  OrderBranchAssignmentRecord,
  OrderPaymentTransactionRecord,
} from './infrastructure/persistence/order.schema';
import { AttachBusinessOrderReferenceDto, CreateOrderDto, CreateOrderMetaEventDto, CreateOrderPaymentTransactionDto, ReviewOrderPaymentTransactionDto } from './presentation/http/dto/order.dto';
import { WalletService } from '../wallet/wallet.service';
import { BranchDirectory } from '../branch-network/application/branch-network.service';
import { CustomerRecord } from '../customer/infrastructure/persistence/customer.schema';

type OrderActor = {
  actorType: 'user' | 'service' | 'system';
  actorId?: string | null;
};

const UNCLASSIFIED_QUALITY_LABEL = 'طبقه‌بندی‌نشده';

const STATUS_FIELD: Record<OrderMetaScope, string> = {
  [OrderMetaScope.ORDER]: 'orderStatus',
  [OrderMetaScope.PAYMENT]: 'paymentStatus',
  [OrderMetaScope.FULFILLMENT]: 'fulfillmentStatus',
  [OrderMetaScope.SHIPMENT]: 'shipmentStatus',
  [OrderMetaScope.REFUND]: 'refundStatus',
};

const TRANSITIONS: Record<OrderMetaScope, Record<string, string[]>> = {
  [OrderMetaScope.ORDER]: {
    [OrderStatus.PENDING_ACCEPTANCE]: [OrderStatus.ACCEPTED, OrderStatus.REJECTED, OrderStatus.CANCELLED],
    [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
    [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_DISPATCH, OrderStatus.CANCELLED],
    [OrderStatus.READY_FOR_DISPATCH]: [OrderStatus.IN_FULFILLMENT, OrderStatus.CANCELLED],
    [OrderStatus.IN_FULFILLMENT]: [OrderStatus.PARTIALLY_DELIVERED, OrderStatus.DELIVERED, OrderStatus.CANCELLED],
    [OrderStatus.PARTIALLY_DELIVERED]: [OrderStatus.DELIVERED, OrderStatus.RETURN_REQUESTED],
    [OrderStatus.DELIVERED]: [OrderStatus.RETURN_REQUESTED, OrderStatus.CLOSED],
    [OrderStatus.RETURN_REQUESTED]: [OrderStatus.RETURNED, OrderStatus.CLOSED],
    [OrderStatus.RETURNED]: [OrderStatus.CLOSED],
  },
  [OrderMetaScope.PAYMENT]: {
    [OrderPaymentStatus.PENDING]: [OrderPaymentStatus.AUTHORIZED, OrderPaymentStatus.PARTIALLY_PAID, OrderPaymentStatus.PAID, OrderPaymentStatus.FAILED, OrderPaymentStatus.CANCELLED],
    [OrderPaymentStatus.AUTHORIZED]: [OrderPaymentStatus.PARTIALLY_PAID, OrderPaymentStatus.PAID, OrderPaymentStatus.FAILED, OrderPaymentStatus.CANCELLED],
    [OrderPaymentStatus.PARTIALLY_PAID]: [OrderPaymentStatus.PAID, OrderPaymentStatus.FAILED, OrderPaymentStatus.CANCELLED],
    [OrderPaymentStatus.FAILED]: [OrderPaymentStatus.PENDING, OrderPaymentStatus.CANCELLED],
    [OrderPaymentStatus.PAID]: [OrderPaymentStatus.PARTIALLY_REFUNDED, OrderPaymentStatus.REFUNDED],
    [OrderPaymentStatus.PARTIALLY_REFUNDED]: [OrderPaymentStatus.REFUNDED],
  },
  [OrderMetaScope.FULFILLMENT]: {
    [OrderFulfillmentStatus.NOT_STARTED]: [OrderFulfillmentStatus.ACCEPTED],
    [OrderFulfillmentStatus.ACCEPTED]: [OrderFulfillmentStatus.PREPARING],
    [OrderFulfillmentStatus.PREPARING]: [OrderFulfillmentStatus.READY],
    [OrderFulfillmentStatus.READY]: [OrderFulfillmentStatus.PARTIALLY_FULFILLED, OrderFulfillmentStatus.FULFILLED],
    [OrderFulfillmentStatus.PARTIALLY_FULFILLED]: [OrderFulfillmentStatus.FULFILLED],
  },
  [OrderMetaScope.SHIPMENT]: {
    [OrderShipmentStatus.NOT_READY]: [OrderShipmentStatus.READY, OrderShipmentStatus.CANCELLED],
    [OrderShipmentStatus.READY]: [OrderShipmentStatus.ASSIGNED, OrderShipmentStatus.CANCELLED],
    [OrderShipmentStatus.ASSIGNED]: [OrderShipmentStatus.PICKED_UP, OrderShipmentStatus.CANCELLED, OrderShipmentStatus.READY],
    [OrderShipmentStatus.PICKED_UP]: [OrderShipmentStatus.IN_TRANSIT],
    [OrderShipmentStatus.IN_TRANSIT]: [OrderShipmentStatus.PARTIALLY_DELIVERED, OrderShipmentStatus.DELIVERED, OrderShipmentStatus.FAILED],
    [OrderShipmentStatus.PARTIALLY_DELIVERED]: [OrderShipmentStatus.DELIVERED, OrderShipmentStatus.RETURNED],
    [OrderShipmentStatus.FAILED]: [OrderShipmentStatus.READY, OrderShipmentStatus.CANCELLED],
    [OrderShipmentStatus.DELIVERED]: [OrderShipmentStatus.RETURNED],
  },
  [OrderMetaScope.REFUND]: {
    [OrderRefundStatus.NOT_REQUESTED]: [OrderRefundStatus.REQUESTED],
    [OrderRefundStatus.REQUESTED]: [OrderRefundStatus.APPROVED, OrderRefundStatus.REJECTED],
    [OrderRefundStatus.APPROVED]: [OrderRefundStatus.PROCESSING],
    [OrderRefundStatus.PROCESSING]: [OrderRefundStatus.PARTIALLY_REFUNDED, OrderRefundStatus.REFUNDED, OrderRefundStatus.FAILED],
    [OrderRefundStatus.PARTIALLY_REFUNDED]: [OrderRefundStatus.REFUNDED],
    [OrderRefundStatus.FAILED]: [OrderRefundStatus.REQUESTED],
  },
};

function canonicalize(value: any): any {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.keys(value).sort().reduce((result: Record<string, unknown>, key) => {
      result[key] = canonicalize(value[key]);
      return result;
    }, {});
  }
  return value;
}

function fingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(canonicalize(value))).digest('hex');
}

function objectId(value?: string | null): Types.ObjectId | null {
  if (!value) return null;
  if (!Types.ObjectId.isValid(value)) throw new BadRequestException('A valid MongoDB ObjectId is required.');
  return new Types.ObjectId(value);
}

@Injectable()
export class OrderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderService.name);
  private settlementTimer?: ReturnType<typeof setInterval>;
  private recoveringSettlements = false;
  constructor(
    @InjectModel(OrderRecord.name) private readonly orders: Model<OrderRecord>,
    @InjectModel(OrderItemRecord.name) private readonly items: Model<OrderItemRecord>,
    @InjectModel(OrderCounterRecord.name) private readonly counters: Model<OrderCounterRecord>,
    @InjectModel(OrderCreationJobRecord.name) private readonly creationJobs: Model<OrderCreationJobRecord>,
    @InjectModel(OrderMetaRecord.name) private readonly meta: Model<OrderMetaRecord>,
    @InjectModel(OrderBranchAssignmentRecord.name) private readonly branchAssignments: Model<OrderBranchAssignmentRecord>,
    @InjectModel(OrderPaymentTransactionRecord.name) private readonly paymentTransactions: Model<OrderPaymentTransactionRecord>,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    private readonly branchDirectory: BranchDirectory,
    private readonly wallet: WalletService,
  ) {}

  private async nextOrderCode(now = new Date()): Promise<string> {
    const period = getJalaliOrderPeriod(now);
    const prefix = 'D';
    const key = prefix + ':' + period.year + ':' + period.month;
    let counter: any;
    try {
      counter = await this.counters.findOneAndUpdate(
        { key },
        {
          $inc: { value: 1 },
          $setOnInsert: { key, jalaliYear: period.year, jalaliMonth: Number(period.month), prefix },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      ).exec();
    } catch (error: any) {
      // Concurrent first writers can race on the unique period key; retry against the winner.
      if (error?.code !== 11000) throw error;
      counter = await this.counters.findOneAndUpdate(
        { key },
        { $inc: { value: 1 } },
        { returnDocument: 'after' },
      ).exec();
    }
    if (!counter || counter.value > 999999) {
      throw new ServiceUnavailableException('The monthly Dehaat order number capacity has been exhausted.');
    }
    return formatDehaatOrderCode(period.year2, period.month, counter.value, prefix);
  }

  private validateSource(dto: CreateOrderDto): void {
    const expected: Record<OrderChannel, OrderSourceSystem> = {
      [OrderChannel.B2C]: OrderSourceSystem.B2C,
      [OrderChannel.BUSINESS]: OrderSourceSystem.BUSINESS,
      [OrderChannel.TRADE]: OrderSourceSystem.TRADE,
    };
    if (dto.sourceSystem !== OrderSourceSystem.CORE_PANEL && expected[dto.channel] !== dto.sourceSystem) {
      throw new BadRequestException('The sourceSystem does not match the order channel.');
    }
    const itemSellerTenantIds = [...new Set(dto.items.map((item) => item.sellerTenantId).filter((value): value is string => Boolean(value)))];
    if (itemSellerTenantIds.length > 1) {
      throw new BadRequestException('A canonical order is seller-specific. Split multi-seller checkout into separate orders and share checkoutGroupId.');
    }
    if (dto.sellerTenantId && itemSellerTenantIds.some((id) => id !== dto.sellerTenantId)) {
      throw new BadRequestException('All order items must belong to the order seller tenant.');
    }
    const itemSellerOrganizationIds = [...new Set(dto.items.map((item) => item.sellerOrganizationId).filter((value): value is string => Boolean(value)))];
    if (itemSellerOrganizationIds.length > 1 || (dto.sellerOrganizationId && itemSellerOrganizationIds.some((id) => id !== dto.sellerOrganizationId))) {
      throw new BadRequestException('All order items must belong to the order seller organization.');
    }
    if (dto.channel === OrderChannel.BUSINESS && (!dto.sellerTenantId || !dto.businessOrderCode?.trim())) {
      throw new BadRequestException('Business orders require sellerTenantId and businessOrderCode.');
    }
    if (dto.channel !== OrderChannel.BUSINESS && dto.businessOrderCode) {
      throw new BadRequestException('businessOrderCode is reserved for orders originating in a Business tenant.');
    }
    if (dto.buyerType === OrderBuyerType.GUEST && dto.buyerId) {
      throw new BadRequestException('Guest orders must not contain a registered buyerId.');
    }
  }

  private resolveSellerTenantId(dto: CreateOrderDto): string | undefined {
    return dto.sellerTenantId ?? dto.items.find((item) => item.sellerTenantId)?.sellerTenantId;
  }

  private resolveSellerOrganizationId(dto: CreateOrderDto): string | undefined {
    return dto.sellerOrganizationId ?? dto.items.find((item) => item.sellerOrganizationId)?.sellerOrganizationId;
  }

  private buildTotals(dto: CreateOrderDto) {
    const sellerLines: number[] = [];
    const customerLines: number[] = [];
    const discounts: number[] = [];
    const taxes: number[] = [];
    const quantitiesByUnit = new Map<string, number>();

    for (const item of dto.items) {
      const sellerSubtotal = multiplyMinorByQuantityMilli(item.sellerUnitPriceMinor, item.quantityMilli);
      const customerSubtotal = multiplyMinorByQuantityMilli(item.customerUnitPriceMinor, item.quantityMilli);
      const discount = item.lineDiscountMinor ?? 0;
      const tax = item.lineTaxMinor ?? 0;
      if (discount > customerSubtotal) {
        throw new BadRequestException('A line discount cannot exceed its customer subtotal.');
      }
      sellerLines.push(sellerSubtotal);
      customerLines.push(customerSubtotal);
      discounts.push(discount);
      taxes.push(tax);
      const unitCode = item.unitCode.toUpperCase();
      const currentQuantity = quantitiesByUnit.get(unitCode) ?? 0;
      const nextQuantity = BigInt(currentQuantity) + BigInt(item.quantityMilli);
      if (nextQuantity > BigInt(Number.MAX_SAFE_INTEGER)) throw new BadRequestException('Quantity total exceeds the safe integer range.');
      quantitiesByUnit.set(unitCode, Number(nextQuantity));
    }

    const sellerSubtotalMinor = sumMinorAmounts(sellerLines);
    const customerSubtotalMinor = sumMinorAmounts(customerLines);
    const discountMinor = sumMinorAmounts([...discounts, dto.discountMinor ?? 0]);
    const taxMinor = sumMinorAmounts([...taxes, dto.taxMinor ?? 0]);
    const shippingMinor = dto.shippingMinor ?? 0;
    const platformFeeMinor = dto.platformFeeMinor ?? 0;
    if (discountMinor > customerSubtotalMinor) {
      throw new BadRequestException('Total discounts cannot exceed the customer subtotal.');
    }
    const grandTotalMinor = customerSubtotalMinor - discountMinor + taxMinor + shippingMinor;
    if (!Number.isSafeInteger(grandTotalMinor) || grandTotalMinor < 0 || grandTotalMinor > Number.MAX_SAFE_INTEGER) {
      throw new BadRequestException('The calculated order total is outside the safe monetary range.');
    }
    return {
      sellerSubtotalMinor,
      customerSubtotalMinor,
      discountMinor,
      taxMinor,
      shippingMinor,
      platformFeeMinor,
      grandTotalMinor,
      quantityTotals: [...quantitiesByUnit.entries()].map(([unitCode, quantityMilli]) => ({ unitCode, quantityMilli })),
    };
  }

  async onModuleInit(): Promise<void> {
    const pendingJobs = await this.creationJobs.find({ status: OrderCreationJobStatus.PENDING })
      .sort({ createdAt: 1 }).limit(100).exec();
    for (const job of pendingJobs) {
      try {
        await this.resumeCreationJob(job);
      } catch (error: any) {
        this.logger.warn('Order creation recovery is pending for ' + job.orderCode + ': ' + (error?.message ?? 'unknown error'));
      }
    }

    const pendingEvents = await this.meta.find({
      recordType: OrderMetaRecordType.EVENT,
      processingStatus: OrderMetaProcessingStatus.PENDING,
    }).sort({ occurredAt: 1 }).limit(500).exec();
    for (const event of pendingEvents) {
      try {
        await this.processMetaEvent(event);
      } catch (error: any) {
        this.logger.warn('Order meta event recovery is pending for ' + event.orderCode + ': ' + (error?.message ?? 'unknown error'));
      }
    }
    this.settlementTimer = setInterval(() => {
      void this.recoverProducerSettlements().catch(error => this.logger.warn('Producer settlement recovery: ' + error?.message));
    }, 60_000);
    this.settlementTimer.unref();
    void this.recoverProducerSettlements().catch(error => this.logger.warn('Producer settlement recovery: ' + error?.message));
  }

  onModuleDestroy() {
    if (this.settlementTimer) clearInterval(this.settlementTimer);
  }

  private isProducerDeliveryEvent(event: any): boolean {
    return event.scope === OrderMetaScope.ORDER && event.toStatus === OrderStatus.DELIVERED &&
      ((event.sourceSystem === OrderSourceSystem.SERVICE_PROVIDER && event.eventType === 'seller_pickup_confirmed') ||
       (event.sourceSystem === OrderSourceSystem.LOGISTICS && event.eventType === 'logistics_order_delivered'));
  }

  private async recoverProducerSettlements() {
    if (this.recoveringSettlements) return;
    this.recoveringSettlements = true;
    try {
      const states = await this.meta.find({
        recordType: OrderMetaRecordType.STATE, producerSettlementStatus: 'pending',
        $or: [{ producerSettlementAttemptAt: null }, { producerSettlementAttemptAt: { $lt: new Date(Date.now() - 60_000) } }],
      }).sort({ producerSettlementAttemptAt: 1 }).limit(100).lean().exec();
      for (const state of states) await this.tryProducerSettlement(state.orderCode);
    } finally { this.recoveringSettlements = false; }
  }

  private async tryProducerSettlement(orderCode: string) {
    try { await this.settleDeliveredProducerOrder(orderCode, { actorType: 'system' }, false); }
    catch (error: any) { this.logger.warn('Producer settlement pending for ' + orderCode + ': ' + (error?.message ?? 'unknown error')); }
  }

  /**
   * Retry a delivered producer sale; explicit finance retry also allows legacy
   * deliveries before the settlement marker was introduced.
   */
  async settleDeliveredProducerOrder(orderCode: string, actor: OrderActor, explicit = true) {
    const { order, meta } = await this.getOrderDetail(orderCode);
    if (!meta) throw new ConflictException('Order state is missing.');
    if (meta.producerSettlementStatus === 'posted') return { status: 'posted', documentId: meta.producerSettlementDocumentId, duplicate: true };
    if (!explicit && meta.producerSettlementStatus !== 'pending') return { status: 'not_applicable' };
    const eligible = order.channel === OrderChannel.B2C && order.sellerSnapshot?.type === 'producer' &&
      order.buyerType === OrderBuyerType.CUSTOMER && order.paymentMethod === OrderPaymentMethod.WALLET &&
      order.paymentTerms === OrderPaymentTerms.PREPAID && order.currencyCode === 'IRR';
    if (!eligible) {
      if (explicit) throw new ConflictException('Only prepaid rial producer wallet sales are supported.');
      await this.meta.updateOne({ _id: meta._id, producerSettlementStatus: 'pending' }, { $set: { producerSettlementStatus: 'not_applicable' } }).exec();
      return { status: 'not_applicable' };
    }
    const now = new Date(), lockId = new Types.ObjectId();
    const state = await this.meta.findOneAndUpdate({
      _id: meta._id, producerSettlementStatus: { $ne: 'posted' },
      orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.CLOSED] },
      paymentStatus: OrderPaymentStatus.PAID, fulfillmentStatus: OrderFulfillmentStatus.FULFILLED,
      refundStatus: { $in: [OrderRefundStatus.NOT_REQUESTED, OrderRefundStatus.REJECTED] },
      $or: [{ producerSettlementLockId: null }, { producerSettlementLockAt: { $lt: new Date(+now - 5 * 60_000) } }],
    }, { $set: { producerSettlementStatus: 'pending', producerSettlementLockId: lockId,
      producerSettlementLockAt: now, producerSettlementAttemptAt: now } }, { returnDocument: 'after' }).exec();
    if (!state) {
      if (explicit) throw new ConflictException('Order is not fully paid and delivered, is being refunded, or settlement is currently locked.');
      // Avoid repeatedly selecting blocked/refunded orders at the head of the queue.
      await this.meta.updateOne({ _id: meta._id, producerSettlementStatus: 'pending' }, { $set: { producerSettlementAttemptAt: now } }).exec();
      return { status: 'pending' };
    }
    try {
      const delivery = await this.meta.findOne({
        orderCode, recordType: OrderMetaRecordType.EVENT, scope: OrderMetaScope.ORDER, toStatus: OrderStatus.DELIVERED,
        processingStatus: OrderMetaProcessingStatus.APPLIED, $or: [
          { sourceSystem: OrderSourceSystem.SERVICE_PROVIDER, eventType: 'seller_pickup_confirmed' },
          { sourceSystem: OrderSourceSystem.LOGISTICS, eventType: 'logistics_order_delivered' },
        ],
      }).lean().exec();
      if (!delivery) throw new ConflictException('A trusted final delivery event is required for producer settlement.');
      const producerId = String(order.sellerOrganizationId ?? ''), buyerId = String(order.buyerId ?? '');
      if (!Types.ObjectId.isValid(producerId) || !Types.ObjectId.isValid(buyerId)) throw new ConflictException('Order buyer or producer organization is missing.');
      if (order.sellerSnapshot?.id && String(order.sellerSnapshot.id) !== producerId) throw new ConflictException('Producer snapshot and organization differ.');
      const amountMinor = order.sellerSubtotalMinor;
      // Seller amount is the immutable merchandise subtotal, not freight or tax.
      // No policy for allocating discounts/platform fees is implemented here.
      if (order.platformFeeMinor !== 0 || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 ||
          amountMinor > order.customerSubtotalMinor - order.discountMinor ||
          amountMinor > order.grandTotalMinor - order.shippingMinor - order.taxMinor) {
        throw new ConflictException('Producer entitlement requires manual finance reconciliation.');
      }
      const document = await this.wallet.settleProducerSale({ orderCode, producerId, buyerId,
        paidMinor: order.grandTotalMinor, amountMinor }, actor);
      if (!document?._id) throw new ServiceUnavailableException('Producer settlement document is not posted yet.');
      await this.meta.updateOne({ _id: state._id, producerSettlementLockId: lockId }, { $set: {
        producerSettlementStatus: 'posted', producerSettlementDocumentId: document._id, producerSettlementError: null,
      } }).exec();
      return { status: 'posted', documentId: document._id };
    } catch (error: any) {
      await this.meta.updateOne({ _id: state._id, producerSettlementLockId: lockId }, { $set: {
        producerSettlementError: String(error?.message ?? 'Settlement failed').slice(0, 500),
      } }).exec();
      throw error;
    } finally {
      await this.meta.updateOne({ _id: state._id, producerSettlementLockId: lockId }, { $set: {
        producerSettlementLockId: null, producerSettlementLockAt: null,
      } }).exec();
    }
  }


  private async resolveBranchRouting(dto: CreateOrderDto) {
    const buyer = dto.buyerId
      ? await this.customers.findById(dto.buyerId).select('zoneId provinceCode').lean().exec()
      : null;
    const provinceCode = String((buyer as any)?.provinceCode ?? (dto.deliverySnapshot as any)?.provinceCode ?? (dto.buyerSnapshot as any)?.provinceCode ?? '');
    let zoneId: Types.ObjectId | null = (buyer as any)?.zoneId ? new Types.ObjectId(String((buyer as any).zoneId)) : null;
    if (!zoneId && provinceCode) {
      const zone = await this.branchDirectory.resolveActiveZoneByProvince(provinceCode);
      if (zone) zoneId = new Types.ObjectId(String(zone._id));
    }
    let branchId: Types.ObjectId | null = null;
    if (dto.branchId) {
      const branch = await this.branchDirectory.getActiveBranch(dto.branchId);
      if (zoneId && String(branch.zoneId) !== String(zoneId)) {
        throw new BadRequestException('The selected branch does not belong to the buyer province zone.');
      }
      zoneId = new Types.ObjectId(String(branch.zoneId));
      branchId = new Types.ObjectId(String(branch._id));
    }
    return { zoneId, branchId };
  }

  async assignOrderBranch(orderCode: string, branchId: string, actorId: string, note?: string) {
    this.assertOrderCode(orderCode);
    const order = await this.orders.findOne({ orderCode, creationStatus: OrderCreationStatus.READY }).exec();
    if (!order) throw new NotFoundException('Order not found.');
    const branch = await this.branchDirectory.getActiveBranch(branchId);
    let orderZoneId = order.zoneId ? new Types.ObjectId(String(order.zoneId)) : null;
    if (!orderZoneId && order.buyerId) {
      const buyer = await this.customers.findById(String(order.buyerId)).select('zoneId').lean().exec();
      if ((buyer as any)?.zoneId) orderZoneId = new Types.ObjectId(String((buyer as any).zoneId));
    }
    if (!orderZoneId) {
      const provinceCode = String((order.deliverySnapshot as any)?.provinceCode ?? '');
      if (provinceCode) {
        const zone = await this.branchDirectory.resolveActiveZoneByProvince(provinceCode);
        if (zone) orderZoneId = new Types.ObjectId(String(zone._id));
      }
    }
    if (!orderZoneId) throw new ConflictException('This order has no province zone. Update the buyer delivery province before assigning a branch.');
    if (String(branch.zoneId) !== String(orderZoneId)) throw new BadRequestException('The target branch must belong to the order zone.');
    order.zoneId = orderZoneId;
    const previousBranchId = order.branchId ? new Types.ObjectId(String(order.branchId)) : null;
    order.branchId = new Types.ObjectId(String(branch._id));
    order.branchAssignedAt = new Date();
    order.branchAssignedBy = new Types.ObjectId(actorId);
    await order.save();
    await this.branchAssignments.create({
      orderId: order._id,
      orderCode: order.orderCode,
      zoneId: order.zoneId,
      previousBranchId,
      branchId: branch._id,
      assignedBy: new Types.ObjectId(actorId),
      note: note?.trim() || undefined,
    });
    return { orderCode: order.orderCode, zoneId: String(order.zoneId), branchId: String(branch._id), branchName: branch.name, assignedAt: order.branchAssignedAt };
  }

  async createOrder(dto: CreateOrderDto) {
    this.validateSource(dto);
    const requestFingerprint = fingerprint(dto);
    let job = await this.creationJobs.findOne({ sourceSystem: dto.sourceSystem, idempotencyKey: dto.idempotencyKey }).exec();

    if (job && job.requestFingerprint !== requestFingerprint) {
      throw new ConflictException('This order idempotencyKey has already been used with a different payload.');
    }

    if (!job) {
      const existingOrder = await this.orders.findOne({ sourceSystem: dto.sourceSystem, idempotencyKey: dto.idempotencyKey }).exec();
      if (existingOrder && existingOrder.requestFingerprint !== requestFingerprint) {
        throw new ConflictException('This order idempotencyKey has already been used with a different payload.');
      }
      const orderCode = existingOrder?.orderCode ?? await this.nextOrderCode();
      try {
        job = await this.creationJobs.create({
          idempotencyKey: dto.idempotencyKey,
          sourceSystem: dto.sourceSystem,
          orderCode,
          requestFingerprint,
          payload: dto as unknown as Record<string, unknown>,
          status: OrderCreationJobStatus.PENDING,
          attempts: 0,
        });
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        job = await this.creationJobs.findOne({ sourceSystem: dto.sourceSystem, idempotencyKey: dto.idempotencyKey }).exec();
        if (!job || job.requestFingerprint !== requestFingerprint) {
          throw new ConflictException('The order idempotency key or generated order code is already registered.');
        }
      }
    }

    if (!job) throw new ServiceUnavailableException('The order creation job could not be persisted.');
    if (job.status === OrderCreationJobStatus.COMPLETED) {
      return this.getOrderDetail(job.orderCode);
    }
    await this.resumeCreationJob(job);
    return this.getOrderDetail(job.orderCode);
  }

  private async resumeCreationJob(job: any): Promise<void> {
    const dto = job.payload as CreateOrderDto | null;
    if (!dto) {
      if (job.status === OrderCreationJobStatus.COMPLETED) return;
      throw new ServiceUnavailableException('The pending order creation job has no recovery payload.');
    }
    this.validateSource(dto);
    const totals = this.buildTotals(dto);
    let order = await this.orders.findOne({ sourceSystem: job.sourceSystem, idempotencyKey: job.idempotencyKey }).exec();

    if (!order) {
      const routing = await this.resolveBranchRouting(dto);
      try {
        order = await this.orders.create({
          orderCode: job.orderCode,
          idempotencyKey: job.idempotencyKey,
          sourceSystem: job.sourceSystem,
          requestFingerprint: job.requestFingerprint,
          channel: dto.channel,
          sourceOrderId: dto.sourceOrderId ?? undefined,
          businessOrderCode: dto.businessOrderCode ?? undefined,
          sellerTenantId: objectId(this.resolveSellerTenantId(dto)),
          sellerOrganizationId: objectId(this.resolveSellerOrganizationId(dto)),
          businessSourceOrderId: dto.channel === OrderChannel.BUSINESS ? dto.sourceOrderId ?? undefined : undefined,
          checkoutGroupId: dto.checkoutGroupId ?? undefined,
          buyerType: dto.buyerType,
          buyerId: objectId(dto.buyerId),
          zoneId: routing.zoneId,
          branchId: routing.branchId,
          branchAssignedAt: routing.branchId ? new Date() : null,
          branchAssignedBy: null,
          sourceBuyerId: dto.sourceBuyerId ?? undefined,
          businessSourceBuyerId: dto.sourceSystem === OrderSourceSystem.BUSINESS ? dto.sourceBuyerId ?? undefined : undefined,
          buyerSnapshot: dto.buyerSnapshot,
          sellerSnapshot: dto.sellerSnapshot ?? null,
          deliverySnapshot: dto.deliverySnapshot ?? null,
          paymentMethod: dto.paymentMethod ?? undefined,
          paymentTerms: dto.paymentTerms ?? undefined,
          fulfillmentMode: dto.fulfillmentMode ?? undefined,
          shippingMethod: dto.shippingMethod ?? undefined,
          requestedDeliveryAt: dto.requestedDeliveryAt ? new Date(dto.requestedDeliveryAt) : null,
          promisedDeliveryAt: dto.promisedDeliveryAt ? new Date(dto.promisedDeliveryAt) : null,
          buyerReference: dto.buyerReference ?? undefined,
          couponCode: dto.couponCode ?? undefined,
          shippingQuoteId: dto.shippingQuoteId ?? undefined,
          currencyCode: dto.currencyCode.toUpperCase(),
          itemsCount: dto.items.length,
          ...totals,
          creationStatus: OrderCreationStatus.CREATING,
          placedAt: dto.placedAt ? new Date(dto.placedAt) : new Date(),
          actorType: 'service',
          note: dto.note ?? undefined,
        });
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        order = await this.orders.findOne({ sourceSystem: job.sourceSystem, idempotencyKey: job.idempotencyKey }).exec();
        if (!order || order.orderCode !== job.orderCode) {
          throw new ConflictException('The source order or generated Dehaat order code is already registered.');
        }
      }
    }

    if (!order || order.requestFingerprint !== job.requestFingerprint || order.orderCode !== job.orderCode) {
      throw new ConflictException('The persisted order does not match its durable creation job.');
    }

    await this.persistItems(order, dto);
    await this.ensureInitialMeta(order, dto.sourceSystem);
    const itemCount = await this.items.countDocuments({ orderCode: order.orderCode });
    if (itemCount !== dto.items.length) {
      throw new ServiceUnavailableException('Order items are incomplete. The durable creation job will be retried.');
    }

    if (order.creationStatus !== OrderCreationStatus.READY) {
      await this.orders.updateOne(
        { _id: order._id, creationStatus: OrderCreationStatus.CREATING },
        { $set: { creationStatus: OrderCreationStatus.READY, readyAt: new Date() } },
      ).exec();
    }

    await this.creationJobs.updateOne(
      { _id: job._id, status: OrderCreationJobStatus.PENDING },
      {
        $set: {
          status: OrderCreationJobStatus.COMPLETED,
          payload: null,
          completedAt: new Date(),
          lastError: null,
        },
        $inc: { attempts: 1 },
      },
    ).exec();
  }

  private async persistItems(order: OrderRecord, dto: CreateOrderDto): Promise<void> {
    const operations = dto.items.map((item, index) => {
      const lineSellerSubtotalMinor = multiplyMinorByQuantityMilli(item.sellerUnitPriceMinor, item.quantityMilli);
      const lineCustomerSubtotalMinor = multiplyMinorByQuantityMilli(item.customerUnitPriceMinor, item.quantityMilli);
      const lineDiscountMinor = item.lineDiscountMinor ?? 0;
      const lineTaxMinor = item.lineTaxMinor ?? 0;
      if (lineDiscountMinor > lineCustomerSubtotalMinor) {
        throw new BadRequestException('A line discount cannot exceed its customer subtotal.');
      }
      const lineTotalMinor = lineCustomerSubtotalMinor - lineDiscountMinor + lineTaxMinor;
      return {
        updateOne: {
          filter: { orderCode: order.orderCode, lineNo: index + 1 },
          update: {
            $setOnInsert: {
              orderId: order._id,
              orderCode: order.orderCode,
              lineNo: index + 1,
              sourceItemId: item.sourceItemId ?? null,
              sourceProductId: item.sourceProductId ?? null,
              productId: objectId(item.productId),
              productSku: item.productSku ?? null,
              lineSku: item.productSku ? item.productSku + (item.qualityCode ?? '0') : null,
              qualityCode: String(item.qualityCode ?? '0').toUpperCase(),
              qualityLabel: PRODUCT_QUALITY_OPTIONS.find((quality) => quality.code === String(item.qualityCode ?? '0').toUpperCase())?.label ||
                (String(item.qualityCode ?? '0') === '0' ? UNCLASSIFIED_QUALITY_LABEL : 'کیفیت قدیمی ' + String(item.qualityCode)),
              productName: item.productName,
              brandId: objectId(item.brandId),
              brandName: item.brandName ?? null,
              categoryId: objectId(item.categoryId),
              categoryName: item.categoryName ?? null,
              variantSnapshot: item.variantSnapshot ?? null,
              productSnapshot: item.productSnapshot ?? null,
              sellerTenantId: objectId(item.sellerTenantId ?? this.resolveSellerTenantId(dto)),
              sellerOrganizationId: objectId(item.sellerOrganizationId ?? this.resolveSellerOrganizationId(dto)),
              quantityMilli: item.quantityMilli,
              lineStatus: 'pending',
              acceptedQuantityMilli: 0,
              preparedQuantityMilli: 0,
              shippedQuantityMilli: 0,
              deliveredQuantityMilli: 0,
              cancelledQuantityMilli: 0,
              returnedQuantityMilli: 0,
              taxCode: item.taxCode ?? undefined,
              taxRateBps: item.taxRateBps ?? undefined,
              discountCode: item.discountCode ?? undefined,
              offerId: item.offerId ?? undefined,
              shippingAllocationMinor: item.shippingAllocationMinor ?? 0,
              unitCode: item.unitCode.toUpperCase(),
              unitName: item.unitName,
              baseUnitCode: item.baseUnitCode.toUpperCase(),
              unitConversionNumerator: item.unitConversionNumerator ?? 1,
              unitConversionDenominator: item.unitConversionDenominator ?? 1,
              sellerUnitPriceMinor: item.sellerUnitPriceMinor,
              customerUnitPriceMinor: item.customerUnitPriceMinor,
              lineSellerSubtotalMinor,
              lineCustomerSubtotalMinor,
              lineDiscountMinor,
              lineTaxMinor,
              lineTotalMinor,
              imageUrl: item.imageUrl ?? null,
              note: item.note ?? null,
            },
          },
          upsert: true,
        },
      };
    });
    if (operations.length) {
      await this.items.bulkWrite(operations as any, { ordered: true });
    }
  }

  private async ensureInitialMeta(order: OrderRecord, sourceSystem: OrderSourceSystem): Promise<void> {
    const now = new Date();
    await this.meta.findOneAndUpdate(
      { orderCode: order.orderCode, recordType: OrderMetaRecordType.STATE },
      {
        $setOnInsert: {
          recordType: OrderMetaRecordType.STATE,
          orderId: order._id,
          orderCode: order.orderCode,
          orderStatus: OrderStatus.PENDING_ACCEPTANCE,
          paymentStatus: OrderPaymentStatus.PENDING,
          fulfillmentStatus: OrderFulfillmentStatus.NOT_STARTED,
          shipmentStatus: OrderShipmentStatus.NOT_READY,
          refundStatus: OrderRefundStatus.NOT_REQUESTED,
          actorType: 'system',
          sourceSystem,
          occurredAt: now,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).exec();

    try {
      await this.meta.create({
        recordType: OrderMetaRecordType.EVENT,
        orderId: order._id,
        orderCode: order.orderCode,
        scope: OrderMetaScope.ORDER,
        eventType: 'order.created',
        toStatus: OrderStatus.PENDING_ACCEPTANCE,
        idempotencyKey: 'order:' + order.orderCode + ':created',
        eventFingerprint: fingerprint({ orderCode: order.orderCode, eventType: 'order.created' }),
        processingStatus: OrderMetaProcessingStatus.APPLIED,
        actorType: 'system',
        sourceSystem,
        occurredAt: now,
        appliedAt: now,
      });
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }
  }

  private assertOrderCode(orderCode: string): void {
    if (!/^D\d{10}$/.test(orderCode)) {
      throw new BadRequestException('orderCode must use the Dehaat format DYYMMNNNNNN.');
    }
  }

  private async requireSellerOrder(orderCode: string, sellerOrganizationId: string) {
    this.assertOrderCode(orderCode);
    const organizationId = objectId(sellerOrganizationId);
    const order = await this.orders.findOne({
      orderCode,
      creationStatus: OrderCreationStatus.READY,
    }).lean().exec();
    if (!order) throw new NotFoundException('Order not found.');
    const headerMatch = String(order.sellerOrganizationId ?? '') === String(organizationId);
    const [sellerLineExists, anyLineHasSeller] = await Promise.all([
      this.items.exists({ orderCode, sellerOrganizationId: organizationId }),
      this.items.exists({ orderCode, sellerOrganizationId: { $exists: true, $ne: null } }),
    ]);
    const legacyHeaderMatch = headerMatch && !anyLineHasSeller;
    if (!sellerLineExists && !legacyHeaderMatch) {
      throw new NotFoundException('Order not found for this seller organization.');
    }
    return order;
  }

  async listSellerOrders(sellerOrganizationId: string, requestedLimit = 50, requestedSkip = 0) {
    const organizationId = objectId(sellerOrganizationId);
    const limit = Math.min(200, Math.max(1, Number(requestedLimit) || 50));
    const skip = Math.min(100000, Math.max(0, Number(requestedSkip) || 0));
    const lineOrderIds = await this.items.distinct('orderId', { sellerOrganizationId: organizationId });
    const filter: Record<string, any> = {
      creationStatus: OrderCreationStatus.READY,
      $or: [
        { sellerOrganizationId: organizationId },
        ...(lineOrderIds.length ? [{ _id: { $in: lineOrderIds } }] : []),
      ],
    };
    const [orders, total] = await Promise.all([
      this.orders.find(filter).sort({ placedAt: -1, _id: -1 }).skip(skip).limit(limit).lean().exec(),
      this.orders.countDocuments(filter).exec(),
    ]);
    if (!orders.length) return { items: [], total, limit, skip };
    const orderIds = orders.map(order => order._id);
    const orderCodes = orders.map(order => order.orderCode);
    const headerOrderIds = orders
      .filter(order => String(order.sellerOrganizationId ?? '') === String(organizationId))
      .map(order => order._id);
    const [headerLines, sellerLines, states] = await Promise.all([
      headerOrderIds.length
        ? this.items.find({ orderId: { $in: headerOrderIds } }).select('orderId sellerOrganizationId').lean().exec()
        : Promise.resolve([]),
      this.items.find({
        orderId: { $in: orderIds },
        sellerOrganizationId: organizationId,
      }).sort({ lineNo: 1 }).lean().exec(),
      this.meta.find({
        orderCode: { $in: orderCodes },
        recordType: OrderMetaRecordType.STATE,
      }).lean().exec(),
    ]);
    const ordersWithAnySellerLine = new Set(
      headerLines.filter(line => line.sellerOrganizationId).map(line => String(line.orderId)),
    );
    const legacyHeaderOrderIds = headerOrderIds.filter(id => !ordersWithAnySellerLine.has(String(id)));
    const legacyLines = legacyHeaderOrderIds.length
      ? await this.items.find({ orderId: { $in: legacyHeaderOrderIds } }).sort({ lineNo: 1 }).lean().exec()
      : [];
    const lines = [...sellerLines, ...legacyLines];
    const linesByOrder = new Map<string, any[]>();
    for (const line of lines) {
      const key = String(line.orderId);
      linesByOrder.set(key, [...(linesByOrder.get(key) ?? []), line]);
    }
    const statesByCode = new Map(states.map(state => [state.orderCode, state]));
    return {
      items: orders.map(order => ({
        order,
        meta: statesByCode.get(order.orderCode) ?? null,
        items: linesByOrder.get(String(order._id)) ?? [],
      })),
      total,
      limit,
      skip,
    };
  }

  async getSellerOrderDetail(orderCode: string, sellerOrganizationId: string) {
    const order = await this.requireSellerOrder(orderCode, sellerOrganizationId);
    const organizationId = objectId(sellerOrganizationId);
    const orderHeaderMatches = String(order.sellerOrganizationId ?? '') === String(organizationId);
    const [allLines, meta, events] = await Promise.all([
      this.items.find({ orderId: order._id }).sort({ lineNo: 1 }).lean().exec(),
      this.meta.findOne({ orderCode, recordType: OrderMetaRecordType.STATE }).lean().exec(),
      this.meta.find({ orderCode, recordType: OrderMetaRecordType.EVENT })
        .sort({ occurredAt: -1, _id: -1 }).limit(100).lean().exec(),
    ]);
    const sellerLines = allLines.filter(line => String(line.sellerOrganizationId ?? '') === String(organizationId));
    const hasAnySellerLine = allLines.some(line => line.sellerOrganizationId);
    const items = sellerLines.length ? sellerLines : (orderHeaderMatches && !hasAnySellerLine ? allLines : []);
    return { order, items, meta, events };
  }

  async updateSellerOrderStatus(
    orderCode: string,
    sellerOrganizationId: string,
    input: { toStatus: 'accepted' | 'rejected' | 'preparing' | 'ready_for_dispatch'; idempotencyKey: string; reason?: string },
  ) {
    const sellerOrder = await this.requireSellerOrder(orderCode, sellerOrganizationId);
    const statusLabels: Record<string, string> = {
      accepted: 'تأیید سفارش توسط فروشنده',
      rejected: 'رد سفارش توسط فروشنده',
      preparing: 'شروع آماده‌سازی سفارش',
      ready_for_dispatch: 'آماده تحویل به حمل‌ونقل',
    };
    const currentState = await this.meta.findOne({
      orderCode,
      recordType: OrderMetaRecordType.STATE,
    }).lean().exec();
    if (!currentState) throw new ServiceUnavailableException('Order status snapshot is not initialized.');
    if (sellerOrder.channel === OrderChannel.B2C && sellerOrder.sellerSnapshot?.type === 'producer' && sellerOrder.paymentTerms === OrderPaymentTerms.PREPAID && input.toStatus !== 'rejected') {
      if (currentState.paymentStatus !== OrderPaymentStatus.PAID) throw new ConflictException('سفارش پیش‌پرداخت تولیدکننده پیش از پرداخت کامل قابل آماده‌سازی نیست.');
      if(sellerOrder.paymentMethod===OrderPaymentMethod.WALLET) await this.wallet.verifiedMarketplacePayment(orderCode,String(sellerOrder.buyerId),sellerOrder.grandTotalMinor);
    }

    if (currentState.orderStatus !== input.toStatus) {
      await this.applyMetaEvent(orderCode, {
        scope: OrderMetaScope.ORDER,
        eventType: 'seller_order_status_changed',
        toStatus: input.toStatus,
        idempotencyKey: input.idempotencyKey,
        reason: input.reason?.trim() || statusLabels[input.toStatus],
        sourceSystem: OrderSourceSystem.SERVICE_PROVIDER,
      }, { actorType: 'service' });
    }

    const fulfillmentStatus = input.toStatus === 'accepted' ? OrderFulfillmentStatus.ACCEPTED
      : input.toStatus === 'preparing' ? OrderFulfillmentStatus.PREPARING
        : input.toStatus === 'ready_for_dispatch' ? OrderFulfillmentStatus.READY : null;
    if (fulfillmentStatus && currentState.fulfillmentStatus !== fulfillmentStatus) {
      await this.applyMetaEvent(orderCode, {
        scope: OrderMetaScope.FULFILLMENT,
        eventType: 'seller_fulfillment_status_changed',
        toStatus: fulfillmentStatus,
        idempotencyKey: input.idempotencyKey.slice(0, 106) + ':fulfillment',
        reason: statusLabels[input.toStatus],
        sourceSystem: OrderSourceSystem.SERVICE_PROVIDER,
      }, { actorType: 'service' });
    }
    if (input.toStatus === 'ready_for_dispatch' && currentState.shipmentStatus === OrderShipmentStatus.NOT_READY) {
      await this.applyMetaEvent(orderCode, {
        scope: OrderMetaScope.SHIPMENT,
        eventType: 'seller_shipment_ready',
        toStatus: OrderShipmentStatus.READY,
        idempotencyKey: input.idempotencyKey.slice(0, 104) + ':shipment',
        reason: statusLabels[input.toStatus],
        sourceSystem: OrderSourceSystem.SERVICE_PROVIDER,
      }, { actorType: 'service' });
    }
    return this.getSellerOrderDetail(orderCode, sellerOrganizationId);
  }

  async getOrderDetail(orderCode: string) {
    this.assertOrderCode(orderCode);
    const order = await this.orders.findOne({ orderCode, creationStatus: OrderCreationStatus.READY }).lean().exec();
    if (!order) throw new NotFoundException('Order not found.');
    const [items, meta] = await Promise.all([
      this.items.find({ orderCode }).sort({ lineNo: 1 }).lean().exec(),
      this.meta.findOne({ orderCode, recordType: OrderMetaRecordType.STATE }).lean().exec(),
    ]);
    return { order, items, meta };
  }

  async listOrders(query: Record<string, any> = {}) {
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
    const skip = Math.min(100000, Math.max(0, Number(query.skip) || 0));
    const filter: Record<string, any> = { creationStatus: OrderCreationStatus.READY };
    if (query.channel) {
      if (!Object.values(OrderChannel).includes(query.channel)) throw new BadRequestException('Invalid order channel.');
      filter.channel = query.channel;
    }
    if (query.orderCode) filter.orderCode = String(query.orderCode).toUpperCase();
    if (query.businessOrderCode) filter.businessOrderCode = String(query.businessOrderCode);
    if (query.businessSourceOrderId) filter.businessSourceOrderId = String(query.businessSourceOrderId);
    if (query.sourceOrderId) filter.sourceOrderId = String(query.sourceOrderId);
    if (query.checkoutGroupId) filter.checkoutGroupId = String(query.checkoutGroupId);
    if (query.sellerTenantId) filter.sellerTenantId = objectId(String(query.sellerTenantId));
    if (Array.isArray(query.zoneIds) || Array.isArray(query.branchIds) || Array.isArray(query.buyerIds)) {
      const scope: Record<string, any>[] = [];
      if (Array.isArray(query.zoneIds) && query.zoneIds.length) scope.push({ zoneId: { $in: query.zoneIds.map((id: string) => objectId(id)) } });
      if (Array.isArray(query.branchIds) && query.branchIds.length) scope.push({ branchId: { $in: query.branchIds.map((id: string) => objectId(id)) } });
      if (Array.isArray(query.buyerIds) && query.buyerIds.length) scope.push({ buyerId: { $in: query.buyerIds.map((id: string) => objectId(id)) } });
      if (!scope.length) return { items: [], total: 0, limit, skip };
      filter.$or = scope;
    }
    if (query.from || query.to) {
      filter.placedAt = {};
      if (query.from) {
        const from = new Date(query.from);
        if (Number.isNaN(from.getTime())) throw new BadRequestException('Invalid from date.');
        filter.placedAt.$gte = from;
      }
      if (query.to) {
        const to = new Date(query.to);
        if (Number.isNaN(to.getTime())) throw new BadRequestException('Invalid to date.');
        filter.placedAt.$lt = to;
      }
    }

    if (query.orderStatus || query.paymentStatus || query.shipmentStatus) {
      const metaFilter: Record<string, any> = { recordType: OrderMetaRecordType.STATE };
      if (query.orderStatus) metaFilter.orderStatus = query.orderStatus;
      if (query.paymentStatus) metaFilter.paymentStatus = query.paymentStatus;
      if (query.shipmentStatus) metaFilter.shipmentStatus = query.shipmentStatus;
      const states = await this.meta.find(metaFilter).select('orderCode').limit(10000).lean().exec();
      const codes = states.map((state: any) => state.orderCode);
      if (!codes.length) return { items: [], total: 0, limit, skip };
      if (typeof filter.orderCode === 'string') {
        if (!codes.includes(filter.orderCode)) return { items: [], total: 0, limit, skip };
      } else {
        filter.orderCode = { $in: codes };
      }
    }

    const [orders, total] = await Promise.all([
      this.orders.find(filter).sort({ placedAt: -1, _id: -1 }).skip(skip).limit(limit).lean().exec(),
      this.orders.countDocuments(filter),
    ]);
    const states = orders.length
      ? await this.meta.find({ recordType: OrderMetaRecordType.STATE, orderCode: { $in: orders.map((x: any) => x.orderCode) } }).lean().exec()
      : [];
    const stateByCode = new Map(states.map((state: any) => [state.orderCode, state]));
    const legacyBuyerIds = orders.filter((order: any) => !order.zoneId && order.buyerId).map((order: any) => order.buyerId);
    const legacyBuyers = legacyBuyerIds.length
      ? await this.customers.find({ _id: { $in: legacyBuyerIds } }).select('_id zoneId').lean().exec()
      : [];
    const zoneByBuyer = new Map(legacyBuyers.filter((buyer: any) => buyer.zoneId).map((buyer: any) => [String(buyer._id), String(buyer.zoneId)]));
    return {
      items: orders.map((order: any) => ({
        order: { ...order, zoneId: order.zoneId ? String(order.zoneId) : (order.buyerId ? zoneByBuyer.get(String(order.buyerId)) ?? null : null) },
        meta: stateByCode.get(order.orderCode) ?? null,
      })),
      total,
      limit,
      skip,
    };
  }

  async listOrderItems(orderCode: string) {
    this.assertOrderCode(orderCode);
    await this.requireOrder(orderCode);
    return this.items.find({ orderCode }).sort({ lineNo: 1 }).lean().exec();
  }

  async getOrderMeta(orderCode: string) {
    this.assertOrderCode(orderCode);
    await this.requireOrder(orderCode);
    return this.meta.findOne({ orderCode, recordType: OrderMetaRecordType.STATE }).lean().exec();
  }

  async listOrderEvents(orderCode: string, limit = 100) {
    this.assertOrderCode(orderCode);
    await this.requireOrder(orderCode);
    return this.meta.find({ orderCode, recordType: OrderMetaRecordType.EVENT })
      .sort({ occurredAt: -1, _id: -1 })
      .limit(Math.min(500, Math.max(1, Number(limit) || 100)))
      .lean().exec();
  }

  private async requireOrder(orderCode: string) {
    const order = await this.orders.findOne({ orderCode, creationStatus: OrderCreationStatus.READY }).select('_id').lean().exec();
    if (!order) throw new NotFoundException('Order not found.');
    return order;
  }

  async attachBusinessReference(orderCode: string, dto: AttachBusinessOrderReferenceDto) {
    this.assertOrderCode(orderCode);
    if (!dto.businessOrderCode?.trim()) throw new BadRequestException('businessOrderCode is required.');
    const order = await this.requireOrder(orderCode);
    const sourceSystem = OrderSourceSystem.BUSINESS;
    const eventFingerprint = fingerprint({
      orderCode,
      sellerTenantId: dto.sellerTenantId,
      sellerOrganizationId: dto.sellerOrganizationId ?? null,
      businessOrderCode: dto.businessOrderCode,
      businessSourceOrderId: dto.businessSourceOrderId ?? null,
      businessSourceBuyerId: dto.businessSourceBuyerId ?? null,
      metadata: dto.metadata ?? null,
    });

    const existingEvent = await this.meta.findOne({
      recordType: OrderMetaRecordType.EVENT,
      sourceSystem,
      idempotencyKey: dto.idempotencyKey,
    }).lean().exec();
    if (existingEvent) {
      if (existingEvent.eventFingerprint !== eventFingerprint) {
        throw new ConflictException('This Business reference idempotencyKey has already been used with a different payload.');
      }
      return { order: await this.getOrderDetail(orderCode), event: existingEvent, duplicate: true };
    }

    const tenantId = objectId(dto.sellerTenantId);
    const organizationId = objectId(dto.sellerOrganizationId);
    const current = await this.orders.findById(order._id).lean().exec();
    if (!current) throw new NotFoundException('Order not found.');
    if (current.sellerTenantId && String(current.sellerTenantId) !== dto.sellerTenantId) {
      throw new ConflictException('The order is already associated with a different seller tenant.');
    }
    if (current.sellerOrganizationId && dto.sellerOrganizationId && String(current.sellerOrganizationId) !== dto.sellerOrganizationId) {
      throw new ConflictException('The order is already associated with a different seller organization.');
    }
    if (current.businessOrderCode && current.businessOrderCode !== dto.businessOrderCode) {
      throw new ConflictException('A different Business local order code is already attached.');
    }
    if (current.businessSourceOrderId && dto.businessSourceOrderId && current.businessSourceOrderId !== dto.businessSourceOrderId) {
      throw new ConflictException('A different Business source order ID is already attached.');
    }
    if (current.businessSourceBuyerId && dto.businessSourceBuyerId && current.businessSourceBuyerId !== dto.businessSourceBuyerId) {
      throw new ConflictException('A different Business source buyer ID is already attached.');
    }

    const update: Record<string, any> = {
      sellerTenantId: tenantId,
      businessOrderCode: dto.businessOrderCode,
    };
    if (organizationId) update.sellerOrganizationId = organizationId;
    if (dto.businessSourceOrderId) update.businessSourceOrderId = dto.businessSourceOrderId;
    if (dto.businessSourceBuyerId) update.businessSourceBuyerId = dto.businessSourceBuyerId;

    const attachConditions: any[] = [
      { $or: [{ sellerTenantId: tenantId }, { sellerTenantId: null }] },
      { $or: [{ businessOrderCode: dto.businessOrderCode }, { businessOrderCode: null }] },
    ];
    if (dto.sellerOrganizationId) attachConditions.push({ $or: [{ sellerOrganizationId: organizationId }, { sellerOrganizationId: null }] });
    if (dto.businessSourceOrderId) attachConditions.push({ $or: [{ businessSourceOrderId: dto.businessSourceOrderId }, { businessSourceOrderId: null }] });
    if (dto.businessSourceBuyerId) attachConditions.push({ $or: [{ businessSourceBuyerId: dto.businessSourceBuyerId }, { businessSourceBuyerId: null }] });

    let updatedOrder: any;
    try {
      updatedOrder = await this.orders.findOneAndUpdate(
        { _id: order._id, $and: attachConditions },
        { $set: update },
        { returnDocument: 'after', runValidators: true },
      ).lean().exec();
    } catch (error: any) {
      if (error?.code === 11000) throw new ConflictException('The Business order code or source order ID is already linked to another Dehaat order.');
      throw error;
    }
    if (!updatedOrder) throw new ConflictException('Business order reference changed concurrently or conflicts with an existing seller mapping.');

    let event: any;
    try {
      event = await this.meta.create({
        recordType: OrderMetaRecordType.EVENT,
        orderId: order._id,
        orderCode,
        scope: OrderMetaScope.ORDER,
        eventType: 'business.reference.attached',
        idempotencyKey: dto.idempotencyKey,
        eventFingerprint,
        processingStatus: OrderMetaProcessingStatus.APPLIED,
        actorType: 'service',
        sourceSystem,
        metadata: {
          ...(dto.metadata ?? {}),
          sellerTenantId: dto.sellerTenantId,
          sellerOrganizationId: dto.sellerOrganizationId ?? null,
          businessOrderCode: dto.businessOrderCode,
          businessSourceOrderId: dto.businessSourceOrderId ?? null,
          businessSourceBuyerId: dto.businessSourceBuyerId ?? null,
        },
        correlationId: dto.correlationId ?? undefined,
        occurredAt: new Date(),
        appliedAt: new Date(),
      });
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      event = await this.meta.findOne({ recordType: OrderMetaRecordType.EVENT, sourceSystem, idempotencyKey: dto.idempotencyKey }).lean().exec();
      if (!event || event.eventFingerprint !== eventFingerprint) {
        throw new ConflictException('The Business reference event idempotency key is already in use.');
      }
    }
    return { order: await this.getOrderDetail(orderCode), event, duplicate: false };
  }

  async applyMetaEvent(orderCode: string, dto: CreateOrderMetaEventDto, actor: OrderActor) {
    this.assertOrderCode(orderCode);
    const order = await this.requireOrder(orderCode);
    const sourceSystem = dto.sourceSystem ?? OrderSourceSystem.CORE_PANEL;
    const eventFingerprint = fingerprint({
      orderCode,
      scope: dto.scope,
      eventType: dto.eventType,
      toStatus: dto.toStatus,
      reason: dto.reason ?? undefined,
      metadata: dto.metadata ?? null,
      sourceSystem,
    });

    let event = await this.meta.findOne({
      recordType: OrderMetaRecordType.EVENT,
      sourceSystem,
      idempotencyKey: dto.idempotencyKey,
    }).exec();

    if (event) {
      if (event.eventFingerprint !== eventFingerprint) {
        throw new ConflictException('This order event idempotencyKey has already been used with a different payload.');
      }
      return this.processMetaEvent(event);
    }

    const state = await this.meta.findOne({
      orderCode,
      recordType: OrderMetaRecordType.STATE,
    }).lean().exec();
    if (!state) throw new ServiceUnavailableException('Order status snapshot is not initialized.');

    const field = STATUS_FIELD[dto.scope];
    const fromStatus = (state as any)[field] as string;
    if (!fromStatus || !TRANSITIONS[dto.scope][fromStatus]?.includes(dto.toStatus)) {
      throw new ConflictException('The requested order status transition is not permitted.');
    }

    try {
      event = await this.meta.create({
        recordType: OrderMetaRecordType.EVENT,
        orderId: order._id,
        orderCode,
        scope: dto.scope,
        eventType: dto.eventType,
        fromStatus,
        toStatus: dto.toStatus,
        idempotencyKey: dto.idempotencyKey,
        eventFingerprint,
        processingStatus: OrderMetaProcessingStatus.PENDING,
        actorType: actor.actorType,
        actorId: objectId(actor.actorId),
        sourceSystem,
        reason: dto.reason ?? undefined,
        metadata: dto.metadata ?? null,
        correlationId: dto.correlationId ?? undefined,
        occurredAt: new Date(),
      });
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      event = await this.meta.findOne({
        recordType: OrderMetaRecordType.EVENT,
        sourceSystem,
        idempotencyKey: dto.idempotencyKey,
      }).exec();
      if (!event || event.eventFingerprint !== eventFingerprint) {
        throw new ConflictException('The order event idempotency key is already in use.');
      }
    }
    if (!event) throw new ServiceUnavailableException('The order event could not be recorded.');
    return this.processMetaEvent(event);
  }

  private async processMetaEvent(event: any) {
    const result = await this.applyMetaEventState(event);
    if (this.isProducerDeliveryEvent(event)) await this.tryProducerSettlement(event.orderCode);
    return result;
  }

  private async applyMetaEventState(event: any) {
    if (event.processingStatus === OrderMetaProcessingStatus.APPLIED) {
      return { event, duplicate: true };
    }
    if (event.processingStatus === OrderMetaProcessingStatus.REJECTED) {
      throw new ConflictException(event.rejectionReason ?? 'The order event was rejected.');
    }
    const field = STATUS_FIELD[event.scope as OrderMetaScope];
    const state = await this.meta.findOne({
      orderCode: event.orderCode,
      recordType: OrderMetaRecordType.STATE,
    }).exec();
    if (!state) throw new ServiceUnavailableException('Order status snapshot is not initialized.');

    // A trusted integration's status flag is not money. Verify the posted
    // checkout debit before recording paid or final delivery of a wallet sale.
    if ((event.scope===OrderMetaScope.PAYMENT&&event.toStatus===OrderPaymentStatus.PAID) || this.isProducerDeliveryEvent(event)) {
      const order=await this.orders.findOne({orderCode:event.orderCode,creationStatus:OrderCreationStatus.READY}).lean().exec();
      if(order?.channel===OrderChannel.B2C&&order.paymentMethod===OrderPaymentMethod.WALLET){
        if(this.isProducerDeliveryEvent(event)&&state.paymentStatus!==OrderPaymentStatus.PAID) throw new ConflictException('تحویل نهایی پیش از پرداخت قطعی مجاز نیست.');
        await this.wallet.verifiedMarketplacePayment(event.orderCode,String(order.buyerId),order.grandTotalMinor);
      }
    }

    const current = (state as any)[field] as string;
    if (current === event.toStatus) {
      const applied = await this.meta.findByIdAndUpdate(
        event._id,
        { $set: { processingStatus: OrderMetaProcessingStatus.APPLIED, appliedAt: new Date() } },
        { returnDocument: 'after' },
      ).exec();
      return { event: applied, duplicate: true };
    }
    if (current !== event.fromStatus) {
      await this.meta.updateOne(
        { _id: event._id, processingStatus: OrderMetaProcessingStatus.PENDING },
        {
          $set: {
            processingStatus: OrderMetaProcessingStatus.REJECTED,
            rejectionReason: 'The order status changed before this event could be applied.',
          },
        },
      ).exec();
      throw new ConflictException('The order status changed before this event could be applied.');
    }

    const updatedState = await this.meta.findOneAndUpdate(
      { _id: state._id, [field]: event.fromStatus },
      { $set: { [field]: event.toStatus, updatedAt: new Date(),
        ...(this.isProducerDeliveryEvent(event) ? { producerSettlementStatus: 'pending' } : {}),
      } },
      { returnDocument: 'after' },
    ).exec();

    if (!updatedState) {
      const latest = await this.meta.findById(state._id).lean().exec();
      if ((latest as any)?.[field] !== event.toStatus) {
        throw new ConflictException('A concurrent order status transition won. Retry with a new event key.');
      }
    }

    const applied = await this.meta.findByIdAndUpdate(
      event._id,
      { $set: { processingStatus: OrderMetaProcessingStatus.APPLIED, appliedAt: new Date() } },
      { returnDocument: 'after' },
    ).exec();
    return { event: applied, duplicate: false };
  }


  async listPaymentTransactions(orderCode: string) {
    this.assertOrderCode(orderCode);
    const order = await this.orders.findOne({ orderCode, creationStatus: OrderCreationStatus.READY }).select('grandTotalMinor currencyCode').lean().exec();
    if (!order) throw new NotFoundException('Order not found.');
    const items = await this.paymentTransactions.find({ orderCode }).sort({ createdAt: -1, _id: -1 }).lean().exec();
    const approvedAmountMinor = items.filter(item => item.status === 'approved').reduce((sum, item) => sum + item.amountMinor, 0);
    const pendingAmountMinor = items.filter(item => item.status === 'pending').reduce((sum, item) => sum + item.amountMinor, 0);
    return {
      orderCode,
      items,
      totals: {
        currencyCode: order.currencyCode,
        grandTotalMinor: order.grandTotalMinor,
        approvedAmountMinor,
        pendingAmountMinor,
        outstandingMinor: Math.max(0, order.grandTotalMinor - approvedAmountMinor),
      },
    };
  }

  async createPaymentTransaction(orderCode: string, dto: CreateOrderPaymentTransactionDto, actor: OrderActor) {
    this.assertOrderCode(orderCode);
    const order = await this.orders.findOne({ orderCode, creationStatus: OrderCreationStatus.READY }).lean().exec();
    if (!order) throw new NotFoundException('Order not found.');
    const manualMethods = [OrderPaymentMethod.BANK_TRANSFER, OrderPaymentMethod.PAY_ON_DELIVERY, OrderPaymentMethod.OTHER];
    if (!manualMethods.includes(dto.paymentMethod)) {
      throw new BadRequestException('Only bank transfer, pay-on-delivery and other manually verifiable payments can be reviewed in the panel.');
    }
    if (order.paymentMethod && order.paymentMethod !== OrderPaymentMethod.MIXED && order.paymentMethod !== dto.paymentMethod) {
      throw new BadRequestException('The submitted payment method does not match the order payment method.');
    }
    const currencyCode = dto.currencyCode.trim().toUpperCase();
    if (currencyCode !== order.currencyCode) throw new BadRequestException('Payment currency must match the order currency.');
    if (!Number.isSafeInteger(dto.amountMinor) || dto.amountMinor <= 0) throw new BadRequestException('Payment amount must be a positive safe integer.');

    const requestFingerprint = fingerprint({
      orderCode,
      paymentMethod: dto.paymentMethod,
      amountMinor: dto.amountMinor,
      currencyCode,
      transactionReference: dto.transactionReference.trim(),
      bankName: dto.bankName?.trim() ?? null,
      payerName: dto.payerName?.trim() ?? null,
      occurredAt: dto.occurredAt ?? null,
      evidenceUrl: dto.evidenceUrl ?? null,
      note: dto.note?.trim() ?? null,
    });
    const existing = await this.paymentTransactions.findOne({ idempotencyKey: dto.idempotencyKey }).lean().exec();
    if (existing) {
      if (existing.requestFingerprint !== requestFingerprint) throw new ConflictException('This payment idempotency key was already used with different details.');
      return { payment: existing, duplicate: true };
    }

    // Serialize receipt registration with reviews so pending reservations cannot overbook the order balance.
    const lockId = new Types.ObjectId();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    const state = await this.meta.findOneAndUpdate(
      {
        orderCode,
        recordType: OrderMetaRecordType.STATE,
        $or: [{ paymentReviewLockId: null }, { paymentReviewLockAt: { $lt: staleBefore } }],
      },
      { $set: { paymentReviewLockId: lockId, paymentReviewLockAt: new Date() } },
      { returnDocument: 'after' },
    ).exec();
    if (!state) throw new ConflictException('Another payment registration or review is in progress for this order. Retry shortly.');

    try {
      if ([OrderStatus.CANCELLED, OrderStatus.REJECTED, OrderStatus.CLOSED].includes(state.orderStatus as OrderStatus)) {
        throw new ConflictException('Payment evidence cannot be registered for a cancelled, rejected or closed order.');
      }
      if (![OrderPaymentStatus.PENDING, OrderPaymentStatus.PARTIALLY_PAID].includes(state.paymentStatus as OrderPaymentStatus)) {
        throw new ConflictException('This order is not accepting additional manual payment evidence.');
      }
      const deliveryComplete = [OrderStatus.DELIVERED, OrderStatus.CLOSED].includes(state.orderStatus as OrderStatus);
      if ((dto.paymentMethod === OrderPaymentMethod.PAY_ON_DELIVERY || order.paymentTerms === OrderPaymentTerms.AFTER_DELIVERY) && !deliveryComplete) {
        throw new ConflictException('Payment evidence for pay-on-delivery or after-delivery terms can only be registered after delivery.');
      }
      const approvedPayments = await this.paymentTransactions.find({ orderCode, status: 'approved' }).select('amountMinor').lean().exec();
      if (state.paymentStatus === OrderPaymentStatus.PARTIALLY_PAID && approvedPayments.length === 0) {
        throw new ConflictException('An externally partially-paid order must be reconciled before manual receipts can be added.');
      }
      const pendingPayments = await this.paymentTransactions.find({ orderCode, status: 'pending' }).select('amountMinor').lean().exec();
      const reservedAmountMinor = [...approvedPayments, ...pendingPayments].reduce((sum, item) => sum + item.amountMinor, 0);
      if (reservedAmountMinor + dto.amountMinor > order.grandTotalMinor) {
        throw new ConflictException('The submitted payment exceeds the remaining order balance after approved and pending receipts.');
      }

      try {
        const payment = await this.paymentTransactions.create({
          orderId: order._id,
          orderCode,
          paymentMethod: dto.paymentMethod,
          amountMinor: dto.amountMinor,
          currencyCode,
          transactionReference: dto.transactionReference.trim(),
          bankName: dto.bankName?.trim() || undefined,
          payerName: dto.payerName?.trim() || undefined,
          occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
          evidenceUrl: dto.evidenceUrl?.trim() || undefined,
          note: dto.note?.trim() || undefined,
          idempotencyKey: dto.idempotencyKey,
          requestFingerprint,
          status: 'pending',
          submittedBy: objectId(actor.actorId),
        });
        return { payment: payment.toObject(), duplicate: false };
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        const duplicate = await this.paymentTransactions.findOne({ idempotencyKey: dto.idempotencyKey }).lean().exec();
        if (duplicate?.requestFingerprint === requestFingerprint) return { payment: duplicate, duplicate: true };
        throw new ConflictException('This transaction reference or idempotency key has already been registered.');
      }
    } finally {
      await this.meta.updateOne(
        { orderCode, recordType: OrderMetaRecordType.STATE, paymentReviewLockId: lockId },
        { $set: { paymentReviewLockId: null, paymentReviewLockAt: null } },
      ).exec();
    }
  }

  async cancelOrderFromPanel(orderCode: string, dto: CreateOrderMetaEventDto, actor: OrderActor) {
    this.assertOrderCode(orderCode);
    const lockId = new Types.ObjectId();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    const state = await this.meta.findOneAndUpdate(
      {
        orderCode,
        recordType: OrderMetaRecordType.STATE,
        $or: [{ paymentReviewLockId: null }, { paymentReviewLockAt: { $lt: staleBefore } }],
      },
      { $set: { paymentReviewLockId: lockId, paymentReviewLockAt: new Date() } },
      { returnDocument: 'after' },
    ).exec();
    if (!state) throw new ConflictException('A payment registration or review is in progress for this order. Retry shortly.');

    try {
      if (![OrderStatus.PENDING_ACCEPTANCE, OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY_FOR_DISPATCH].includes(state.orderStatus as OrderStatus)) {
        throw new ConflictException('An order cannot be cancelled after transport has started or the order has been delivered.');
      }
      if ([OrderPaymentStatus.AUTHORIZED, OrderPaymentStatus.PARTIALLY_PAID, OrderPaymentStatus.PAID, OrderPaymentStatus.PARTIALLY_REFUNDED, OrderPaymentStatus.REFUNDED].includes(state.paymentStatus as OrderPaymentStatus)) {
        throw new ConflictException('A paid or authorized order requires a verified void/refund workflow before cancellation.');
      }
      const marketplaceCharge = await this.wallet.getOperationStatus(`marketplace-order:${orderCode}:payment:v1`);
      const legacyReserve = state.walletPaymentAttemptKey ? await this.wallet.getOperationStatus(`${state.walletPaymentAttemptKey}:reserve`) : null;
      if ([marketplaceCharge,legacyReserve].some(status=>status==='pending'||status==='posted')) {
        throw new ConflictException('A wallet debit or reservation exists; reconcile or refund it before cancellation.');
      }
      const paymentEvidence = await this.listPaymentTransactions(orderCode);
      if (paymentEvidence.items.some(item => item.status === 'pending') || paymentEvidence.totals.approvedAmountMinor > 0) {
        throw new ConflictException('Review or reverse the recorded payment evidence before cancelling this order.');
      }
      return this.applyMetaEvent(orderCode, {
        ...dto,
        scope: OrderMetaScope.ORDER,
        toStatus: OrderStatus.CANCELLED,
        sourceSystem: OrderSourceSystem.CORE_PANEL,
      }, actor);
    } finally {
      await this.meta.updateOne(
        { orderCode, recordType: OrderMetaRecordType.STATE, paymentReviewLockId: lockId },
        { $set: { paymentReviewLockId: null, paymentReviewLockAt: null } },
      ).exec();
    }
  }

  async reviewPaymentTransaction(orderCode: string, paymentId: string, dto: ReviewOrderPaymentTransactionDto, actor: OrderActor) {
    this.assertOrderCode(orderCode);
    const paymentObjectId = objectId(paymentId);
    if (!paymentObjectId) throw new BadRequestException('A valid payment transaction identifier is required.');
    const payment = await this.paymentTransactions.findOne({ _id: paymentObjectId, orderCode }).exec();
    if (!payment) throw new NotFoundException('Payment transaction not found.');
    if (payment.status === dto.decision) return { payment: payment.toObject(), duplicate: true };
    if (payment.status !== 'pending') throw new ConflictException('This payment transaction has already been reviewed.');
    if (actor.actorId && payment.submittedBy && String(payment.submittedBy) === actor.actorId) {
      throw new ConflictException('The user who submitted payment evidence cannot approve or reject the same transaction. A separate finance reviewer is required.');
    }
    if (!dto.reviewNote?.trim()) throw new BadRequestException('A review note is required.');

    const reviewerId = objectId(actor.actorId);
    if (dto.decision === 'rejected') {
      const rejected = await this.paymentTransactions.findOneAndUpdate(
        { _id: paymentObjectId, orderCode, status: 'pending' },
        { $set: { status: 'rejected', reviewedBy: reviewerId, reviewedAt: new Date(), reviewNote: dto.reviewNote.trim() } },
        { returnDocument: 'after' },
      ).lean().exec();
      if (!rejected) throw new ConflictException('The payment transaction was concurrently reviewed.');
      return { payment: rejected, duplicate: false };
    }

    // Serialize approvals for one order. A stale lock can be reclaimed after a process crash.
    const lockId = new Types.ObjectId();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    const state = await this.meta.findOneAndUpdate(
      {
        orderCode,
        recordType: OrderMetaRecordType.STATE,
        $or: [{ paymentReviewLockId: null }, { paymentReviewLockAt: { $lt: staleBefore } }],
      },
      { $set: { paymentReviewLockId: lockId, paymentReviewLockAt: new Date() } },
      { returnDocument: 'after' },
    ).exec();
    if (!state) throw new ConflictException('Another payment review is in progress for this order. Retry shortly.');

    try {
      const order = await this.orders.findOne({ orderCode, creationStatus: OrderCreationStatus.READY }).lean().exec();
      if (!order) throw new NotFoundException('Order not found.');
      const currentStatus = state.paymentStatus;
      if ([OrderStatus.CANCELLED, OrderStatus.REJECTED, OrderStatus.CLOSED].includes(state.orderStatus as OrderStatus)) {
        throw new ConflictException('Payment cannot be approved for a cancelled, rejected or closed order.');
      }
      const deliveryComplete = [OrderStatus.DELIVERED, OrderStatus.CLOSED].includes(state.orderStatus as OrderStatus);
      if ((payment.paymentMethod === OrderPaymentMethod.PAY_ON_DELIVERY || order.paymentTerms === OrderPaymentTerms.AFTER_DELIVERY) && !deliveryComplete) {
        throw new ConflictException('Pay-on-delivery or after-delivery payment cannot be approved before delivery.');
      }
      const approvalEventKey = 'payment:' + String(payment._id) + ':approved';
      const priorApprovalEvent = await this.meta.findOne({
        recordType: OrderMetaRecordType.EVENT,
        sourceSystem: OrderSourceSystem.CORE_PANEL,
        idempotencyKey: approvalEventKey,
      }).lean().exec();
      if (currentStatus === OrderPaymentStatus.PAID && priorApprovalEvent?.toStatus === OrderPaymentStatus.PAID && priorApprovalEvent.processingStatus !== OrderMetaProcessingStatus.REJECTED) {
        const previousApproved = await this.paymentTransactions.find({ orderCode, status: 'approved', _id: { $ne: paymentObjectId } }).select('amountMinor').lean().exec();
        const recoveredAmount = previousApproved.reduce((sum, item) => sum + item.amountMinor, 0) + payment.amountMinor;
        if (recoveredAmount !== order.grandTotalMinor) throw new ConflictException('The payment approval recovery does not reconcile to the order total.');
        if (priorApprovalEvent.processingStatus === OrderMetaProcessingStatus.PENDING) {
          await this.meta.updateOne({ _id: priorApprovalEvent._id, processingStatus: OrderMetaProcessingStatus.PENDING }, { $set: { processingStatus: OrderMetaProcessingStatus.APPLIED, appliedAt: new Date() } }).exec();
        }
        const recoveredPayment = await this.paymentTransactions.findOneAndUpdate(
          { _id: paymentObjectId, orderCode, status: 'pending' },
          { $set: { status: 'approved', reviewedBy: reviewerId, reviewedAt: new Date(), reviewNote: dto.reviewNote.trim() } },
          { returnDocument: 'after' },
        ).lean().exec();
        if (!recoveredPayment) throw new ConflictException('The interrupted payment approval could not be recovered.');
        return { payment: recoveredPayment, paymentStatus: OrderPaymentStatus.PAID, approvedAmountMinor: recoveredAmount, outstandingMinor: 0, duplicate: true };
      }
      if (![OrderPaymentStatus.PENDING, OrderPaymentStatus.PARTIALLY_PAID].includes(currentStatus as OrderPaymentStatus)) {
        throw new ConflictException('This order is not in a state that accepts manual payment approval.');
      }
      const approved = await this.paymentTransactions.find({ orderCode, status: 'approved', _id: { $ne: paymentObjectId } }).select('amountMinor').lean().exec();
      if (currentStatus === OrderPaymentStatus.PARTIALLY_PAID && approved.length === 0 && !priorApprovalEvent) {
        throw new ConflictException('An externally partially-paid order must be reconciled before this manual transaction can be approved.');
      }
      const approvedAmountMinor = approved.reduce((sum, item) => sum + item.amountMinor, 0);
      const nextPaidAmount = approvedAmountMinor + payment.amountMinor;
      if (nextPaidAmount > order.grandTotalMinor) throw new ConflictException('Approving this transaction would overpay the order.');
      const nextStatus = nextPaidAmount >= order.grandTotalMinor ? OrderPaymentStatus.PAID : OrderPaymentStatus.PARTIALLY_PAID;

      if (nextStatus !== currentStatus) {
        await this.applyMetaEvent(orderCode, {
          scope: OrderMetaScope.PAYMENT,
          eventType: 'payment.transaction.approved',
          toStatus: nextStatus,
          idempotencyKey: 'payment:' + String(payment._id) + ':approved',
          reason: dto.reviewNote.trim(),
          metadata: {
            paymentTransactionId: String(payment._id),
            transactionReference: payment.transactionReference,
            paymentMethod: payment.paymentMethod,
            amountMinor: payment.amountMinor,
            currencyCode: payment.currencyCode,
            occurredAt: payment.occurredAt,
            evidenceUrl: payment.evidenceUrl ?? null,
          },
          sourceSystem: OrderSourceSystem.CORE_PANEL,
        }, actor);
      }

      const approvedPayment = await this.paymentTransactions.findOneAndUpdate(
        { _id: paymentObjectId, orderCode, status: 'pending' },
        { $set: { status: 'approved', reviewedBy: reviewerId, reviewedAt: new Date(), reviewNote: dto.reviewNote.trim() } },
        { returnDocument: 'after' },
      ).lean().exec();
      if (!approvedPayment) {
        const latest = await this.paymentTransactions.findById(paymentObjectId).lean().exec();
        if (latest?.status !== 'approved') throw new ConflictException('The payment transaction was concurrently reviewed.');
        return { payment: latest, duplicate: true };
      }
      return {
        payment: approvedPayment,
        paymentStatus: nextStatus,
        approvedAmountMinor: nextPaidAmount,
        outstandingMinor: Math.max(0, order.grandTotalMinor - nextPaidAmount),
        duplicate: false,
      };
    } finally {
      await this.meta.updateOne(
        { orderCode, recordType: OrderMetaRecordType.STATE, paymentReviewLockId: lockId },
        { $set: { paymentReviewLockId: null, paymentReviewLockAt: null } },
      ).exec();
    }
  }

  async payOrderFromWallet(orderCode: string, customerId: string, actor: OrderActor) {
    this.assertOrderCode(orderCode);
    const order: any = await this.orders.findOne({ orderCode, creationStatus: OrderCreationStatus.READY }).lean().exec();
    if (!order) throw new NotFoundException('Order not found.');
    if (order.buyerType !== OrderBuyerType.CUSTOMER || String(order.buyerId) !== customerId) {
      throw new NotFoundException('Order not found.');
    }
    if (order.paymentMethod !== OrderPaymentMethod.WALLET || order.currencyCode !== 'IRR') {
      throw new ConflictException('این سفارش برای پرداخت از کیف پول ریالی تنظیم نشده است.');
    }
    if (!Number.isSafeInteger(order.grandTotalMinor) || order.grandTotalMinor <= 0) {
      throw new ConflictException('مبلغ سفارش برای پرداخت معتبر نیست.');
    }

    const lockId = new Types.ObjectId();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    const state = await this.meta.findOneAndUpdate(
      {
        orderCode,
        recordType: OrderMetaRecordType.STATE,
        $or: [{ paymentReviewLockId: null }, { paymentReviewLockAt: { $lt: staleBefore } }],
      },
      { $set: { paymentReviewLockId: lockId, paymentReviewLockAt: new Date() } },
      { returnDocument: 'after' },
    ).exec();
    if (!state) throw new ConflictException('پرداخت یا بررسی مالی این سفارش در حال انجام است. کمی بعد دوباره تلاش کنید.');

    try {
      if (state.paymentStatus === OrderPaymentStatus.PAID) {
        const proof = await this.wallet.verifiedMarketplacePayment(orderCode, customerId, order.grandTotalMinor);
        return { orderCode, paymentStatus: OrderPaymentStatus.PAID, amountMinor: order.grandTotalMinor, currencyCode: order.currencyCode, paymentDocumentId: String(proof.document._id), duplicate: true };
      }
      if (state.paymentStatus !== OrderPaymentStatus.PENDING) {
        throw new ConflictException('وضعیت فعلی سفارش امکان پرداخت کامل از کیف پول را نمی‌دهد.');
      }
      if ([OrderStatus.CANCELLED, OrderStatus.REJECTED, OrderStatus.CLOSED].includes(state.orderStatus as OrderStatus)) {
        throw new ConflictException('برای سفارش لغوشده یا بسته‌شده امکان پرداخت وجود ندارد.');
      }

      // Existing reserve/capture attempts may have already debited available funds.
      // Complete only that attempt; all newly registered checkouts use a single
      // debit against the order liability, so no intermediate reservation remains.
      if (state.walletPaymentAttemptKey) {
        const attemptKey = state.walletPaymentAttemptKey;
        const reserveStatus = await this.wallet.getOperationStatus(`${attemptKey}:reserve`);
        if (!reserveStatus || reserveStatus === 'failed') {
          // No successful reserve exists. New order payment safely checks for
          // any legacy financial documents before constructing a debit.
          await this.wallet.chargeMarketplaceOrder({orderCode,buyerId:customerId,amountMinor:order.grandTotalMinor},actor);
        } else {
          const wallet = await this.wallet.getOrCreateWallet('customer',customerId,'IRR',actor);
          const walletId=String(wallet._id);
          let captureKey=state.walletPaymentCaptureKey || `${attemptKey}:capture`;
          if(await this.wallet.getOperationStatus(captureKey)==='failed') {
            captureKey=`${attemptKey}:capture:${new Types.ObjectId()}`;
            await this.meta.updateOne({_id:state._id,paymentReviewLockId:lockId},{$set:{walletPaymentCaptureKey:captureKey}}).exec();
          }
          const reserve:any=await this.wallet.reserve({walletId,amountMinor:order.grandTotalMinor,idempotencyKey:`${attemptKey}:reserve`,
            description:`رزرو وجه سفارش ${orderCode}`,referenceType:'marketplace_order',referenceId:orderCode,
            metadata:{orderCode,checkoutGroupId:order.checkoutGroupId??null}},actor);
          await this.wallet.capture({walletId,amountMinor:order.grandTotalMinor,idempotencyKey:captureKey,
            description:`پرداخت سفارش ${orderCode} از کیف پول مشتری`,referenceType:'marketplace_order',referenceId:orderCode,
            metadata:{orderCode,checkoutGroupId:order.checkoutGroupId??null,reserveOperationId:String(reserve?.operationId??'')}},actor);
        }
      } else {
        await this.wallet.chargeMarketplaceOrder({orderCode,buyerId:customerId,amountMinor:order.grandTotalMinor},actor);
      }

      const proof = await this.wallet.verifiedMarketplacePayment(orderCode, customerId, order.grandTotalMinor);
      await this.applyMetaEvent(orderCode, {
        scope: OrderMetaScope.PAYMENT,
        eventType: 'wallet.payment.completed',
        toStatus: OrderPaymentStatus.PAID,
        idempotencyKey: `wallet:order:${orderCode}:paid:v2`,
        reason: 'پرداخت کامل سفارش از کیف پول مشتری',
        metadata: {
          paymentMethod: OrderPaymentMethod.WALLET,
          walletId: proof.walletId,
          amountMinor: order.grandTotalMinor,
          currencyCode: order.currencyCode,
          paymentDocumentId: String(proof.document._id),
          paymentOperationId: String(proof.document.operationId),
        },
        sourceSystem: OrderSourceSystem.B2C,
      }, actor);
      await this.meta.updateOne({_id:state._id,paymentReviewLockId:lockId},{$set:{walletPaymentAttemptKey:null,walletPaymentCaptureKey:null}}).exec();
      return {orderCode,paymentStatus:OrderPaymentStatus.PAID,amountMinor:order.grandTotalMinor,currencyCode:order.currencyCode,paymentDocumentId:String(proof.document._id),duplicate:false};
    } finally {
      await this.meta.updateOne(
        { _id: state._id, paymentReviewLockId: lockId },
        { $set: { paymentReviewLockId: null, paymentReviewLockAt: null } },
      ).exec();
    }
  }

  async createAndPayWalletCheckout(customerId: string, checkoutGroupId: string, orderDtos: CreateOrderDto[]) {
    if (!/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) throw new BadRequestException('شناسه گروه خرید معتبر نیست.');
    if (!Array.isArray(orderDtos) || orderDtos.length < 1 || orderDtos.length > 50) throw new BadRequestException('تعداد سفارش‌های پرداختی معتبر نیست.');
    const results: Array<Record<string, unknown>> = [];
    for (const dto of orderDtos) {
      this.validateSource(dto);
      if (dto.channel !== OrderChannel.B2C || dto.sourceSystem !== OrderSourceSystem.B2C ||
          dto.buyerType !== OrderBuyerType.CUSTOMER || dto.buyerId !== customerId ||
          dto.paymentMethod !== OrderPaymentMethod.WALLET || dto.paymentTerms !== OrderPaymentTerms.PREPAID ||
          dto.currencyCode.toUpperCase() !== 'IRR' || dto.checkoutGroupId !== checkoutGroupId) {
        throw new BadRequestException('ساختار سفارش برای پرداخت کیف پول معتبر نیست.');
      }
      const created: any = await this.createOrder(dto);
      const orderCode = String(created?.order?.orderCode ?? created?.orderCode ?? '');
      if (!orderCode) throw new ServiceUnavailableException('سفارش ایجاد شد اما کد سفارش قابل بازیابی نیست.');
      try {
        const payment = await this.payOrderFromWallet(orderCode, customerId, { actorType: 'service' });
        results.push({ orderCode, grandTotalMinor: created?.order?.grandTotalMinor ?? null, paymentStatus: payment.paymentStatus, duplicate: payment.duplicate });
      } catch (error: any) {
        if (!String(error?.message ?? '').includes('موجودی کیف پول برای پرداخت این سفارش کافی نیست')) throw error;
        results.push({ orderCode, grandTotalMinor: created?.order?.grandTotalMinor ?? null, paymentStatus: OrderPaymentStatus.PENDING, paymentRequired: true });
      }
    }
    const wallet: any = await this.wallet.getCustomerRialWallet(customerId, { actorType: 'service' });
    return {
      checkoutGroupId,
      orders: results,
      allPaid: results.every(item => item.paymentStatus === OrderPaymentStatus.PAID),
      wallet: { availableMinor: wallet.availableMinor, reservedMinor: wallet.reservedMinor, currencyCode: wallet.currencyCode },
    };
  }

  async createPendingWalletCheckout(customerId: string, checkoutGroupId: string, orderDtos: CreateOrderDto[]) {
    if (!/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) throw new BadRequestException('شناسه گروه خرید معتبر نیست.');
    if (!Array.isArray(orderDtos) || orderDtos.length < 1 || orderDtos.length > 50) throw new BadRequestException('تعداد سفارش‌های پرداختی معتبر نیست.');
    const results: Array<Record<string, unknown>> = [];
    for (const dto of orderDtos) {
      this.validateSource(dto);
      if (dto.channel !== OrderChannel.B2C || dto.sourceSystem !== OrderSourceSystem.B2C ||
          dto.buyerType !== OrderBuyerType.CUSTOMER || dto.buyerId !== customerId ||
          dto.paymentMethod !== OrderPaymentMethod.WALLET || dto.paymentTerms !== OrderPaymentTerms.PREPAID ||
          dto.currencyCode.toUpperCase() !== 'IRR' || dto.checkoutGroupId !== checkoutGroupId) {
        throw new BadRequestException('ساختار سفارش برای پرداخت درگاه و تسویه کیف پول معتبر نیست.');
      }
      const created: any = await this.createOrder(dto);
      const orderCode = String(created?.order?.orderCode ?? created?.orderCode ?? '');
      if (!orderCode) throw new ServiceUnavailableException('سفارش ایجاد شد اما کد سفارش قابل بازیابی نیست.');
      const state: any = await this.meta.findOne({
        orderCode,
        recordType: OrderMetaRecordType.STATE,
      }).select('paymentStatus orderStatus').lean().exec();
      const paymentStatus = state?.paymentStatus ?? OrderPaymentStatus.PENDING;
      if ([OrderStatus.CANCELLED, OrderStatus.REJECTED, OrderStatus.CLOSED].includes(state?.orderStatus as OrderStatus)) {
        throw new ConflictException('یکی از سفارش‌های این سبد لغو یا بسته شده است و قابل پرداخت نیست.');
      }
      if (paymentStatus === OrderPaymentStatus.PAID) await this.wallet.verifiedMarketplacePayment(orderCode,customerId,created?.order?.grandTotalMinor);
      if (paymentStatus !== OrderPaymentStatus.PENDING && paymentStatus !== OrderPaymentStatus.PAID) {
        throw new ConflictException('وضعیت پرداخت یکی از سفارش‌های این سبد قابل تسویه نیست.');
      }
      results.push({
        orderCode,
        grandTotalMinor: created?.order?.grandTotalMinor ?? null,
        paymentStatus,
        paymentRequired: paymentStatus !== OrderPaymentStatus.PAID,
      });
    }
    const wallet: any = await this.wallet.getCustomerRialWallet(customerId, { actorType: 'service' });
    return {
      checkoutGroupId,
      orders: results,
      allPaid: results.every(item => item.paymentStatus === OrderPaymentStatus.PAID),
      wallet: { availableMinor: wallet.availableMinor, reservedMinor: wallet.reservedMinor, currencyCode: wallet.currencyCode },
    };
  }

  async payWalletCheckoutGroup(customerId: string, checkoutGroupId: string, gatewayAmountMinor: number, actor: OrderActor) {
    if (!/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) throw new BadRequestException('شناسه گروه خرید معتبر نیست.');
    if (!Number.isSafeInteger(gatewayAmountMinor) || gatewayAmountMinor <= 0) {
      throw new BadRequestException('مبلغ پرداخت درگاه معتبر نیست.');
    }
    const orders: any[] = await this.orders.find({
      checkoutGroupId,
      channel: OrderChannel.B2C,
      buyerType: OrderBuyerType.CUSTOMER,
      buyerId: objectId(customerId),
      paymentMethod: OrderPaymentMethod.WALLET,
      paymentTerms: OrderPaymentTerms.PREPAID,
      currencyCode: 'IRR',
      creationStatus: OrderCreationStatus.READY,
    }).sort({ createdAt: 1, orderCode: 1 }).lean().exec();
    if (!orders.length) throw new NotFoundException('سفارش‌های این پرداخت پیدا نشدند.');

    const orderCodes = orders.map(order => String(order.orderCode));
    const states: any[] = await this.meta.find({
      recordType: OrderMetaRecordType.STATE,
      orderCode: { $in: orderCodes },
    }).lean().exec();
    const statesByCode = new Map<string, any>();
    for (const state of states) statesByCode.set(String(state.orderCode), state);
    const unpaid = orders.filter(order => {
      const state = statesByCode.get(String(order.orderCode));
      return state?.paymentStatus !== OrderPaymentStatus.PAID;
    });
    for(const order of orders.filter(order=>statesByCode.get(String(order.orderCode))?.paymentStatus===OrderPaymentStatus.PAID)) {
      await this.wallet.verifiedMarketplacePayment(String(order.orderCode),customerId,order.grandTotalMinor);
    }
    if (!unpaid.length) {
      const wallet: any = await this.wallet.getCustomerRialWallet(customerId, actor);
      return {
        checkoutGroupId,
        orders: orders.map(order => ({ orderCode: order.orderCode, grandTotalMinor: order.grandTotalMinor, paymentStatus: OrderPaymentStatus.PAID, duplicate: true })),
        allPaid: true,
        wallet: { availableMinor: wallet.availableMinor, reservedMinor: wallet.reservedMinor, currencyCode: wallet.currencyCode },
      };
    }

    let outstandingMinor = 0;
    for (const order of unpaid) {
      const state = statesByCode.get(String(order.orderCode));
      if (!state) throw new ServiceUnavailableException('وضعیت پرداخت یکی از سفارش‌ها قابل بازیابی نیست.');
      if ([OrderStatus.CANCELLED, OrderStatus.REJECTED, OrderStatus.CLOSED].includes(state.orderStatus as OrderStatus)) {
        throw new ConflictException('یکی از سفارش‌های این سبد لغو یا بسته شده است و قابل پرداخت نیست.');
      }
      if (state.paymentStatus !== OrderPaymentStatus.PENDING) {
        throw new ConflictException('وضعیت پرداخت یکی از سفارش‌ها اجازه تسویه از کیف پول را نمی‌دهد.');
      }
      if (!Number.isSafeInteger(order.grandTotalMinor) || order.grandTotalMinor <= 0 ||
          outstandingMinor > Number.MAX_SAFE_INTEGER - order.grandTotalMinor) {
        throw new ConflictException('مبلغ باقی‌مانده سفارش‌ها معتبر نیست.');
      }
      outstandingMinor += order.grandTotalMinor;
    }
    // Verify each payment under its own order lock. A retry may already have
    // debited the wallet, so the aggregate available balance is not proof of failure.

    const results: Array<Record<string, unknown>> = [];
    for (const order of unpaid) {
      const payment = await this.payOrderFromWallet(String(order.orderCode), customerId, actor);
      results.push({
        orderCode: String(order.orderCode),
        grandTotalMinor: order.grandTotalMinor,
        paymentStatus: payment.paymentStatus,
        duplicate: payment.duplicate,
      });
    }
    const wallet: any = await this.wallet.getCustomerRialWallet(customerId, actor);
    const paidCodes = new Set(results.map(result => String(result.orderCode)));
    const allPaid = orders.every(order => {
      if (paidCodes.has(String(order.orderCode))) {
        return results.find(result => String(result.orderCode) === String(order.orderCode))?.paymentStatus === OrderPaymentStatus.PAID;
      }
      return statesByCode.get(String(order.orderCode))?.paymentStatus === OrderPaymentStatus.PAID;
    });
    return {
      checkoutGroupId,
      orders: orders.map(order => {
        const result = results.find(item => String(item.orderCode) === String(order.orderCode));
        return result || {
          orderCode: String(order.orderCode),
          grandTotalMinor: order.grandTotalMinor,
          paymentStatus: OrderPaymentStatus.PAID,
          duplicate: true,
        };
      }),
      allPaid,
      wallet: { availableMinor: wallet.availableMinor, reservedMinor: wallet.reservedMinor, currencyCode: wallet.currencyCode },
    };
  }

  async financialDocuments(orderCode: string) {
    this.assertOrderCode(orderCode);
    await this.requireOrder(orderCode);
    const [currentDocuments, legacyDocuments, currentTransactions, legacyTransactions] = await Promise.all([
      this.wallet.listDocuments({ referenceType: 'marketplace_order', referenceId: orderCode, limit: 200 }),
      this.wallet.listDocuments({ referenceType: 'order', referenceId: orderCode, limit: 200 }),
      this.wallet.listTransactionsByReference('marketplace_order', orderCode, 300),
      this.wallet.listTransactionsByReference('order', orderCode, 300),
    ]);
    return {
      orderCode,
      referenceType: 'marketplace_order',
      documents: [...currentDocuments, ...legacyDocuments],
      transactions: [...currentTransactions, ...legacyTransactions],
    };
  }
}

