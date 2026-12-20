import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { NotificationEvent, NotificationService } from './notification.service';

const BATCH_SIZE = 100;
const INTERVAL_MS = 5000;

export function sellerAudience(order: { sellerOrganizationId?: unknown; sellerTenantId?: unknown }): string | null {
  const id = String(order.sellerOrganizationId ?? order.sellerTenantId ?? '');
  return /^[a-f0-9]{24}$/i.test(id) ? 'org:' + id.toLowerCase() : null;
}

export function classifyOrderEvent(scope: string, status: string): string | undefined {
  if (scope === 'order') return ({
    cancelled: 'order.cancelled', rejected: 'order.rejected', return_requested: 'order.return_requested',
  } as Record<string, string>)[status];
  if (scope === 'payment' && status === 'failed') return 'payment.failed';
  if (scope === 'refund' && status === 'requested') return 'refund.requested';
  if (scope === 'refund' && status === 'failed') return 'refund.failed';
  if (scope === 'fulfillment' && status === 'ready') return 'order.ready';
  if (scope === 'shipment' && status === 'failed') return 'shipment.failed';
  return undefined;
}

@Injectable()
export class NotificationProjector implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationProjector.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private readonly startedAt = new Date();
  constructor(
    private readonly notifications: NotificationService,
    @InjectModel('NotificationActivation') private readonly activation: Model<any>,
    @InjectModel('OrderRecord') private readonly orders: Model<any>,
    @InjectModel('OrderMetaRecord') private readonly meta: Model<any>,
    @InjectModel('AccountUpgradeRequestRecord') private readonly upgrades: Model<any>,
    @InjectModel('ProducerCatalogRequest') private readonly catalog: Model<any>,
    @InjectModel('ProductReviewRecord') private readonly reviews: Model<any>,
    @InjectModel('OrderPaymentTransactionRecord') private readonly payments: Model<any>,
    @InjectModel('ProducerProfileRecord') private readonly profiles: Model<any>,
  ) {}

  onModuleInit() { void this.tick(); }
  onModuleDestroy() { this.stopped = true; if (this.timer) clearTimeout(this.timer); }

  private async activationDate(): Promise<Date> {
    try {
      const row = await this.activation.findOneAndUpdate({ _id: 'v1' }, { $setOnInsert: { since: this.startedAt } }, { upsert: true, returnDocument: 'after' }).lean().exec();
      return row.since;
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      const row = await this.activation.findById('v1').lean().exec();
      return row.since;
    }
  }

  private async tick() {
    try {
      const since = await this.activationDate();
      const tasks = await Promise.allSettled([
        this.project(this.orders, { creationStatus: 'ready', readyAt: { $gte: since } }, 'readyAt', async row => {
          const audience = sellerAudience(row);
          if (audience) await this.emit(row, 'order.created', 'orders', row.orderCode, row.readyAt, audience);
          else await this.emit(row, 'order.seller_missing', 'orders', row.orderCode, row.readyAt);
        }),
        this.project(this.meta, { recordType: 'event', processingStatus: 'applied', appliedAt: { $gte: since }, $or: [
          { scope: 'order', toStatus: { $in: ['cancelled', 'rejected', 'return_requested'] } },
          { scope: 'payment', toStatus: 'failed' },
          { scope: 'shipment', toStatus: 'failed' },
          { scope: 'fulfillment', toStatus: 'ready' },
          { scope: 'refund', toStatus: { $in: ['requested', 'failed'] } },
        ] }, 'appliedAt', async row => {
          const kind = classifyOrderEvent(row.scope, row.toStatus);
          if (!kind) return;
          if (kind === 'order.ready') {
            const order = await this.orders.findById(row.orderId).select('channel buyerType buyerId sellerSnapshot').lean().exec();
            if (order?.channel === 'b2c' && order.buyerType === 'customer' && order.sellerSnapshot?.type === 'producer' && /^[a-f0-9]{24}$/i.test(String(order.buyerId ?? ''))) {
              await this.emit(row, kind, 'orders', row.orderCode, row.appliedAt, 'customer:' + String(order.buyerId).toLowerCase());
            }
            return;
          }
          await this.emit(row, kind, 'orders', row.orderCode, row.appliedAt);
          if (row.scope === 'order') {
            const order = await this.orders.findById(row.orderId).select('sellerOrganizationId sellerTenantId').lean().exec();
            const audience = order ? sellerAudience(order) : null;
            if (audience) await this.emit(row, kind, 'orders', row.orderCode, row.appliedAt, audience);
          }
        }),
        this.project(this.upgrades, { submittedAt: { $gte: since } }, 'submittedAt', row => this.emit(row, 'upgrade.submitted', 'memberAccess', String(row._id), row.submittedAt, 'admin', row.organization?.name)),
        this.project(this.catalog, { createdAt: { $gte: since } }, 'createdAt', row => this.emit(row, 'catalog.submitted', 'catalog', String(row._id), row.createdAt, 'admin', row.proposal?.name)),
        this.project(this.reviews, { createdAt: { $gte: since } }, 'createdAt', row => this.emit(row, 'review.submitted', 'productReviews', String(row._id), row.createdAt, 'admin', row.productName)),
        this.project(this.payments, { createdAt: { $gte: since } }, 'createdAt', row => this.emit(row, 'payment.submitted', 'orders', row.orderCode, row.createdAt)),
        this.project(this.profiles, { submittedAt: { $gte: since } }, 'submittedAt', row =>
          this.emit(row, 'producer_profile.submitted', 'memberAccess', String(row.organizationId), row.submittedAt), true),
      ]);
      for (const task of tasks) if (task.status === 'rejected') this.logger.warn('Notification projection will retry: ' + String(task.reason?.message ?? task.reason));
    } catch (error: any) {
      this.logger.warn('Notification projection will retry: ' + String(error?.message ?? error));
    } finally {
      if (!this.stopped) this.timer = setTimeout(() => void this.tick(), INTERVAL_MS);
    }
  }

  // The source record is marked only after all recipient notifications are durably
  // upserted. Restart, partial writes and replica races therefore remain retryable.
  private async project(model: Model<any>, filter: Record<string, unknown>, timeField: string,
    handler: (row: any) => Promise<void>, repeat = false) {
    const unprojected = repeat
      ? { $or: [{ notificationProjectedAt: null }, { $expr: { $lt: ['$notificationProjectedAt', '$' + timeField] } }] }
      : { notificationProjectedAt: null };
    const rows = await model.find({ $and: [filter, unprojected] }).sort({ [timeField]: 1, _id: 1 }).limit(BATCH_SIZE).lean().exec();
    for (const row of rows) {
      try {
        await handler(row);
        await model.updateOne({ _id: row._id, [timeField]: row[timeField] }, { $set: { notificationProjectedAt: row[timeField] } }, { timestamps: false }).exec();
      } catch (error: any) {
        this.logger.warn('Notification retry for ' + model.modelName + '/' + String(row._id) + ': ' + String(error?.message ?? error));
      }
    }
  }

  private emit(row: { _id: Types.ObjectId }, kind: string, target: string, reference: string, occurredAt: Date, audience = 'admin', summary?: string) {
    const event: NotificationEvent = {
      key: kind + ':' + String(row._id) + (kind === 'producer_profile.submitted' ? ':' + occurredAt.getTime() : ''),
      kind, audience, target, reference, occurredAt,
      ...(typeof summary === 'string' && summary.trim() ? { summary: summary.trim().slice(0, 240) } : {}),
    };
    return this.notifications.publish(event);
  }
}

