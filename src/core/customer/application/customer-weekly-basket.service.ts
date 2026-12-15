import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CategoryRecord, ProductRecord } from '../../catalog/infrastructure/persistence/catalog.schema';
import { AddressRecord } from '../infrastructure/persistence/address.schema';
import { CustomerRecord } from '../infrastructure/persistence/customer.schema';
import { CustomerWeeklyBasketMutationDto, CustomerWeeklySubscriptionDto } from '../presentation/http/dto/customer-weekly-basket.dto';
import {
  CustomerWeeklyBasketRecord, CustomerWeeklyOccurrenceRecord, CustomerWeeklySubscriptionRecord,
} from '../infrastructure/persistence/customer-weekly-basket.schema';

const TIME_ZONE = 'Asia/Tehran';
const MINIMUM_LEAD_MS = 48 * 60 * 60 * 1000;
const CANCELLATION_LEAD_MS = 24 * 60 * 60 * 1000;
const SCHEDULE_HORIZON_DAYS = 62;

function localDateString(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const values = Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  return [values.year, values.month, values.day].join('-');
}
function localWeekday(dateString: string) {
  const day = new Date(dateString + 'T00:00:00.000Z').getUTCDay();
  return day === 0 ? 7 : day;
}
function zonedDateTime(dateString: string, time: string) {
  const [year, month, day] = dateString.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute);
  let result = new Date(targetUtc);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(result);
    const values = Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
    const representedAsUtc = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute, values.second);
    result = new Date(targetUtc - (representedAsUtc - result.getTime()));
  }
  return result;
}
function duplicateKey(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: number }).code === 11000;
}
type SubscriptionInput = CustomerWeeklySubscriptionDto;

@Injectable()
export class CustomerWeeklyBasketService {
  constructor(
    @InjectModel(CustomerWeeklyBasketRecord.name) private readonly baskets: Model<CustomerWeeklyBasketRecord>,
    @InjectModel(CustomerWeeklySubscriptionRecord.name) private readonly subscriptions: Model<CustomerWeeklySubscriptionRecord>,
    @InjectModel(CustomerWeeklyOccurrenceRecord.name) private readonly occurrences: Model<CustomerWeeklyOccurrenceRecord>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel(AddressRecord.name) private readonly addresses: Model<AddressRecord>,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
  ) {}

  private async getOrCreateBasket(customerId: Types.ObjectId) {
    let basket = await this.baskets.findOne({ customerId }).lean().exec();
    if (basket) return basket;
    try {
      await this.baskets.create({ customerId, items: [], revision: 0 });
    } catch (error) {
      if (!duplicateKey(error)) throw error;
    }
    basket = await this.baskets.findOne({ customerId }).lean().exec();
    if (!basket) throw new ConflictException('ایجاد سبد هفتگی انجام نشد؛ دوباره تلاش کنید.');
    return basket;
  }

  private async serializeBasket(basket: any) {
    const ids = (basket.items ?? []).map((item: any) => item.productId);
    const products = ids.length ? await this.products.find({ _id: { $in: ids } }).lean().exec() : [];
    const productById = new Map(products.map(product => [String(product._id), product]));
    const categoryIds = [...new Set(products.map(product => String(product.categoryId)).filter(Types.ObjectId.isValid))];
    const categories = categoryIds.length ? await this.categories.find({ _id: { $in: categoryIds.map(id => new Types.ObjectId(id)) } }).select('_id name').lean().exec() : [];
    const categoryById = new Map(categories.map(category => [String(category._id), category]));
    return {
      revision: basket.revision ?? 0,
      updatedAt: basket.updatedAt ?? null,
      items: (basket.items ?? []).map((line: any) => {
        const product = productById.get(String(line.productId));
        const available = Boolean(product && product.isActive && product.isPublished && product.archivedAt == null);
        const category = product ? categoryById.get(String(product.categoryId)) : undefined;
        return {
          productId: String(line.productId),
          quantity: line.quantity,
          isAvailable: available,
          product: product ? {
            _id: String(product._id), name: product.name, title: product.title || product.name,
            slug: product.slug, sku: product.sku, imageUrl: product.thumbnailUrl || product.imageUrl || product.gallery?.[0] || '',
            imageAlt: product.imageAlt || product.name, categoryName: category?.name ?? '',
            shortDescription: product.shortDescription ?? '', description: product.description ?? '',
            baseUnitCode: product.baseUnitCode, alternativeUnitCodes: product.alternativeUnitCodes ?? [],
            attributes: product.attributes ?? [], isAvailable: available,
          } : null,
        };
      }),
    };
  }

  async getBasket(customerId: string) {
    const basket = await this.getOrCreateBasket(new Types.ObjectId(customerId));
    return this.serializeBasket(basket);
  }

  async mutateBasket(customerId: string, input: CustomerWeeklyBasketMutationDto) {
    const owner = new Types.ObjectId(customerId);
    if (!Types.ObjectId.isValid(input.productId)) throw new BadRequestException('شناسه محصول معتبر نیست.');
    if (input.operation !== 'remove') {
      const product = await this.products.findOne({
        _id: new Types.ObjectId(input.productId), isActive: true, isPublished: true, archivedAt: null,
      }).select('_id').lean().exec();
      if (!product) throw new BadRequestException('محصول انتخاب‌شده فعال یا قابل عرضه نیست.');
    }
    if (input.operation === 'set' && (!Number.isInteger(input.quantity) || Number(input.quantity) < 1 || Number(input.quantity) > 9999)) {
      throw new BadRequestException('تعداد باید بین ۱ تا ۹۹۹۹ باشد.');
    }
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const current = await this.getOrCreateBasket(owner);
      const items = (current.items ?? []).map((line: any) => ({ productId: String(line.productId), quantity: Number(line.quantity) }));
      const index = items.findIndex((line: any) => line.productId === input.productId);
      if (input.operation === 'remove') {
        if (index >= 0) items.splice(index, 1);
      } else if (input.operation === 'set') {
        if (index >= 0) items[index] = { productId: input.productId, quantity: Number(input.quantity) };
        else {
          if (items.length >= 50) throw new BadRequestException('سبد هفتگی حداکثر ۵۰ قلم ظرفیت دارد.');
          items.push({ productId: input.productId, quantity: Number(input.quantity) });
        }
      } else {
        const quantity = (items[index]?.quantity ?? 0) + (input.quantity ?? 1);
        if (!Number.isSafeInteger(quantity) || quantity > 9999) throw new BadRequestException('تعداد از سقف مجاز بیشتر است.');
        if (index >= 0) items[index] = { productId: input.productId, quantity };
        else {
          if (items.length >= 50) throw new BadRequestException('سبد هفتگی حداکثر ۵۰ قلم ظرفیت دارد.');
          items.push({ productId: input.productId, quantity });
        }
      }
      const previous = current.items ?? [];
      if (JSON.stringify(items) === JSON.stringify(previous.map((line: any) => ({ productId: String(line.productId), quantity: line.quantity })))) {
        return this.serializeBasket(current);
      }
      const updated = await this.baskets.findOneAndUpdate(
        { customerId: owner, revision: current.revision ?? 0 },
        { $set: { items, revision: (current.revision ?? 0) + 1 } },
        { new: true, runValidators: true },
      ).lean().exec();
      if (updated) return this.serializeBasket(updated);
    }
    throw new ConflictException('سبد هفتگی هم‌زمان در دستگاه دیگری تغییر کرده است؛ دوباره تلاش کنید.');
  }

  async clearBasket(customerId: string) {
    const owner = new Types.ObjectId(customerId);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const current = await this.getOrCreateBasket(owner);
      if (!current.items?.length) return this.serializeBasket(current);
      const updated = await this.baskets.findOneAndUpdate(
        { customerId: owner, revision: current.revision ?? 0 },
        { $set: { items: [], revision: (current.revision ?? 0) + 1 } },
        { new: true },
      ).lean().exec();
      if (updated) return this.serializeBasket(updated);
    }
    throw new ConflictException('سبد هفتگی هم‌زمان تغییر کرده است؛ دوباره تلاش کنید.');
  }

  private validateSubscription(input: SubscriptionInput) {
    const days = [...new Set(input.weekdays ?? [])];
    if (input.frequency === 'daily' && days.length !== 0) throw new BadRequestException('برای برنامه روزانه نیازی به انتخاب روزهای هفته نیست.');
    if (input.frequency === 'weekly' && days.length !== 1) throw new BadRequestException('برای برنامه هفتگی دقیقاً یک روز انتخاب کنید.');
    if (input.frequency === 'twice_weekly' && days.length !== 2) throw new BadRequestException('برای برنامه دوبار در هفته دقیقاً دو روز انتخاب کنید.');
    if (days.some(day => !Number.isInteger(day) || day < 1 || day > 7)) throw new BadRequestException('روزهای هفته معتبر نیستند.');
    const [hour, minute] = input.deliveryTime.split(':').map(Number);
    const selectedMinutes = hour * 60 + minute;
    const slotRanges = { morning: [540, 720], afternoon: [720, 900], evening: [900, 1080] } as const;
    const range = slotRanges[input.deliverySlot];
    if (selectedMinutes < range[0] || selectedMinutes >= range[1]) throw new BadRequestException('ساعت انتخاب‌شده با بازه تحویل هماهنگ نیست.');
    if (!Types.ObjectId.isValid(input.addressId)) throw new BadRequestException('نشانی تحویل معتبر نیست.');
    return { ...input, weekdays: days.sort((a, b) => a - b) };
  }

  private async assertCanSubscribe(customerId: Types.ObjectId, addressId: string) {
    const basket = await this.baskets.findOne({ customerId }).lean().exec();
    if (!basket?.items?.length) throw new BadRequestException('برای فعال‌سازی اشتراک ابتدا سبد هفتگی را تکمیل کنید.');
    const address = await this.addresses.findOne({ _id: addressId, customerId, isActive: true, deletedAt: null }).select('_id').lean().exec();
    if (!address) throw new BadRequestException('نشانی انتخاب‌شده در حساب مشتری وجود ندارد.');
    return basket;
  }

  private async refreshOccurrences(subscription: any, now = new Date()) {
    await this.occurrences.updateMany(
      { subscriptionId: subscription._id, status: 'scheduled', cancellationDeadline: { $gt: now } },
      { $set: { status: 'skipped', skipReason: 'schedule_changed', updatedAt: now } },
    );
    const last = await this.occurrences.findOne({ subscriptionId: subscription._id }).sort({ sequence: -1 }).lean().exec();
    let sequence = Number(last?.sequence ?? 0);
    const localStart = localDateString(now);
    const [year, month, day] = localStart.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 1, day));
    const firstAllowed = now.getTime() + MINIMUM_LEAD_MS;
    const scheduled: any[] = [];
    for (let offset = 0; offset < SCHEDULE_HORIZON_DAYS; offset += 1) {
      const cursor = new Date(start);
      cursor.setUTCDate(cursor.getUTCDate() + offset);
      const date = cursor.toISOString().slice(0, 10);
      const frequency = subscription.schedule.frequency;
      if (frequency !== 'daily' && !subscription.schedule.weekdays.includes(localWeekday(date))) continue;
      const deliveryAt = zonedDateTime(date, subscription.schedule.deliveryTime);
      if (deliveryAt.getTime() < firstAllowed) continue;
      const cancellationDeadline = new Date(deliveryAt.getTime() - CANCELLATION_LEAD_MS);
      const existing = await this.occurrences.findOne({ subscriptionId: subscription._id, deliveryAt }).lean().exec();
      if (existing) {
        const reusableSkipReasons = new Set<string>(['schedule_changed', 'subscription_paused', 'subscription_cancelled']);
        if (existing.status === 'skipped' && typeof existing.skipReason === 'string' && reusableSkipReasons.has(existing.skipReason)) {
          await this.occurrences.updateOne({ _id: existing._id, status: 'skipped' }, { $set: {
            status: 'scheduled', skipReason: null, deliveryDate: date, deliveryAt,
            scheduleSnapshot: { ...subscription.schedule, weekdays: [...subscription.schedule.weekdays] },
            deliverySnapshot: { ...subscription.delivery }, basketRevision: subscription.basketRevision ?? 0,
            cancellationDeadline, orderGenerationAt: cancellationDeadline, updatedAt: now,
          } });
        }
        continue;
      }
      sequence += 1;
      scheduled.push({
        subscriptionId: subscription._id, customerId: subscription.customerId, sequence,
        deliveryDate: date, deliveryAt,
        scheduleSnapshot: { ...subscription.schedule, weekdays: [...subscription.schedule.weekdays] },
        deliverySnapshot: { ...subscription.delivery }, basketRevision: subscription.basketRevision ?? 0,
        cancellationDeadline, orderGenerationAt: cancellationDeadline, status: 'scheduled',
        orderId: null, attempts: 0, leaseOwner: null, leaseUntil: null, createdAt: now, updatedAt: now,
      });
    }
    if (scheduled.length) {
      try { await this.occurrences.insertMany(scheduled, { ordered: false }); }
      catch (error) { if (!duplicateKey(error)) throw error; }
    }
    const next = await this.occurrences.findOne({ subscriptionId: subscription._id, status: 'scheduled', deliveryAt: { $gt: now } }).sort({ deliveryAt: 1 }).lean().exec();
    await this.subscriptions.updateOne({ _id: subscription._id }, { $set: { nextDeliveryAt: next?.deliveryAt ?? null, updatedAt: now } });
  }

  async readSubscription(customerId: string) {
    const owner = new Types.ObjectId(customerId);
    const [subscription, occurrences, addresses] = await Promise.all([
      this.subscriptions.findOne({ customerId: owner }).lean().exec(),
      this.occurrences.find({ customerId: owner, deliveryAt: { $gte: new Date(Date.now() - 7 * 86400000) } }).sort({ deliveryAt: 1 }).limit(100).lean().exec(),
      this.addresses.find({ customerId: owner, isActive: true, deletedAt: null }).sort({ isDefault: -1, createdAt: -1 }).lean().exec(),
    ]);
    return {
      subscription, occurrences,
      addresses: addresses.map(address => ({
        id: String(address._id), title: address.title,
        address: address.fullAddress, city: address.city ?? '', province: address.province ?? '',
        isDefault: address.isDefault,
      })),
    };
  }

  async createSubscription(customerId: string, input: SubscriptionInput) {
    const owner = new Types.ObjectId(customerId);
    const normalized = this.validateSubscription(input);
    const basket = await this.assertCanSubscribe(owner, normalized.addressId);
    const current = await this.subscriptions.findOne({ customerId: owner }).lean().exec();
    if (current && ['active', 'paused'].includes(current.status)) throw new ConflictException('برای این حساب یک اشتراک فعال یا متوقف‌شده وجود دارد؛ ابتدا همان اشتراک را ادامه دهید یا لغو کنید.');
    const now = new Date();
    const document = {
      customerId: owner, status: 'active' as const,
      schedule: { frequency: normalized.frequency, weekdays: normalized.weekdays, deliveryTime: normalized.deliveryTime, timezone: TIME_ZONE },
      delivery: { addressId: normalized.addressId, method: normalized.deliveryMethod, slot: normalized.deliverySlot },
      discount: { firstOrderCompleted: false, rate: 10 },
      automation: { enabled: false, state: 'not_configured' },
      basketRevision: basket?.revision ?? 0, nextDeliveryAt: null,
      startedAt: now, pausedAt: null, cancelledAt: null, schemaVersion: 1,
    };
    let saved: any;
    if (current) {
      saved = await this.subscriptions.findOneAndUpdate({ customerId: owner, status: 'cancelled' }, { $set: document }, { new: true, upsert: false }).lean().exec();
    } else {
      try { saved = await this.subscriptions.create(document); }
      catch (error) { if (!duplicateKey(error)) throw error; throw new ConflictException('برای این حساب یک اشتراک فعال وجود دارد.'); }
    }
    if (!saved) throw new ConflictException('اشتراک هم‌زمان تغییر کرده است؛ دوباره تلاش کنید.');
    await this.refreshOccurrences(saved, now);
    return this.readSubscription(customerId);
  }

  async updateSubscription(customerId: string, input: SubscriptionInput) {
    const owner = new Types.ObjectId(customerId);
    const normalized = this.validateSubscription(input);
    const basket = await this.assertCanSubscribe(owner, normalized.addressId);
    const current = await this.subscriptions.findOne({ customerId: owner, status: 'active' }).lean().exec();
    if (!current) throw new NotFoundException('اشتراک فعال پیدا نشد.');
    const now = new Date();
    const updated = await this.subscriptions.findOneAndUpdate(
      { _id: current._id, status: 'active' },
      { $set: {
        schedule: { frequency: normalized.frequency, weekdays: normalized.weekdays, deliveryTime: normalized.deliveryTime, timezone: TIME_ZONE },
        delivery: { addressId: normalized.addressId, method: normalized.deliveryMethod, slot: normalized.deliverySlot },
        basketRevision: basket.revision ?? 0, updatedAt: now,
      } },
      { new: true },
    ).lean().exec();
    if (!updated) throw new ConflictException('اشتراک هم‌زمان تغییر کرده است؛ دوباره تلاش کنید.');
    await this.refreshOccurrences(updated, now);
    return this.readSubscription(customerId);
  }

  async pauseSubscription(customerId: string) {
    const owner = new Types.ObjectId(customerId);
    const now = new Date();
    const current = await this.subscriptions.findOne({ customerId: owner, status: 'active' }).lean().exec();
    if (!current) throw new NotFoundException('اشتراک فعالی برای توقف وجود ندارد.');
    const updated = await this.subscriptions.updateOne({ _id: current._id, status: 'active' }, { $set: { status: 'paused', pausedAt: now, nextDeliveryAt: null, updatedAt: now } });
    if (!updated.modifiedCount) throw new ConflictException('اشتراک هم‌زمان تغییر کرده است.');
    await this.occurrences.updateMany(
      { subscriptionId: current._id, status: 'scheduled', cancellationDeadline: { $gt: now } },
      { $set: { status: 'skipped', skipReason: 'subscription_paused', updatedAt: now } },
    );
    await this.refreshNextDelivery(current._id, now);
    return this.readSubscription(customerId);
  }

  async resumeSubscription(customerId: string) {
    const owner = new Types.ObjectId(customerId);
    const current = await this.subscriptions.findOne({ customerId: owner, status: 'paused' }).lean().exec();
    if (!current) throw new NotFoundException('اشتراک متوقف‌شده پیدا نشد.');
    await this.assertCanSubscribe(owner, current.delivery.addressId);
    const now = new Date();
    const updated = await this.subscriptions.updateOne({ _id: current._id, status: 'paused' }, { $set: { status: 'active', pausedAt: null, updatedAt: now } });
    if (!updated.modifiedCount) throw new ConflictException('اشتراک هم‌زمان تغییر کرده است.');
    const latest = await this.subscriptions.findById(current._id).lean().exec();
    await this.refreshOccurrences(latest, now);
    return this.readSubscription(customerId);
  }

  async cancelSubscription(customerId: string) {
    const owner = new Types.ObjectId(customerId);
    const now = new Date();
    const current = await this.subscriptions.findOne({ customerId: owner, status: { $in: ['active', 'paused'] } }).lean().exec();
    if (!current) throw new NotFoundException('اشتراک قابل لغو پیدا نشد.');
    const updated = await this.subscriptions.updateOne({ _id: current._id, status: { $in: ['active', 'paused'] } }, { $set: { status: 'cancelled', cancelledAt: now, nextDeliveryAt: null, updatedAt: now } });
    if (!updated.modifiedCount) throw new ConflictException('اشتراک هم‌زمان تغییر کرده است.');
    await this.occurrences.updateMany(
      { subscriptionId: current._id, status: 'scheduled', cancellationDeadline: { $gt: now } },
      { $set: { status: 'cancelled', cancellationReason: 'subscription_cancelled', updatedAt: now } },
    );
    await this.refreshNextDelivery(current._id, now);
    return this.readSubscription(customerId);
  }

  private async refreshNextDelivery(subscriptionId: Types.ObjectId, now: Date) {
    const next = await this.occurrences.findOne({ subscriptionId, status: 'scheduled', deliveryAt: { $gt: now } }).sort({ deliveryAt: 1 }).lean().exec();
    await this.subscriptions.updateOne({ _id: subscriptionId }, { $set: { nextDeliveryAt: next?.deliveryAt ?? null, updatedAt: now } });
  }

  async cancelOccurrence(customerId: string, occurrenceId: string) {
    if (!Types.ObjectId.isValid(occurrenceId)) throw new BadRequestException('شناسه نوبت معتبر نیست.');
    const owner = new Types.ObjectId(customerId);
    const now = new Date();
    const current = await this.occurrences.findOne({ _id: new Types.ObjectId(occurrenceId), customerId: owner }).lean().exec();
    if (!current) throw new NotFoundException('نوبت تحویل پیدا نشد.');
    if (current.status !== 'scheduled') throw new ConflictException('این نوبت دیگر در وضعیت قابل لغو نیست.');
    const result = await this.occurrences.updateOne(
      { _id: current._id, customerId: owner, status: 'scheduled', cancellationDeadline: { $gt: now } },
      { $set: { status: 'cancelled', cancellationReason: 'customer_cancelled', updatedAt: now } },
    );
    if (!result.modifiedCount) throw new ConflictException('مهلت لغو این نوبت به پایان رسیده است.');
    await this.refreshNextDelivery(current.subscriptionId, now);
    return this.readSubscription(customerId);
  }

  async adminList(query: {
    page?: number; limit?: number; status?: string; search?: string; zoneId?: string; zoneIds?: string[];
  }) {
    const page = Math.max(1, Math.min(10000, Number(query.page) || 1));
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const customerFilter: Record<string, any> = { archivedAt: null };
    if (query.zoneId) customerFilter.zoneId = new Types.ObjectId(query.zoneId);
    else if (query.zoneIds) customerFilter.zoneId = { $in: query.zoneIds.map(id => new Types.ObjectId(id)) };
    if (query.search?.trim()) {
      const escaped = query.search.trim().replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      customerFilter.$or = [{ firstName: regex }, { lastName: regex }, { mobile: regex }, { city: regex }, { province: regex }];
    }
    const customers = await this.customers.find(customerFilter).select('_id firstName lastName mobile city province zoneId status').lean().exec();
    const customerIds = customers.map(customer => customer._id);
    if (!customerIds.length) return { items: [], total: 0, page, limit, totalPages: 0, counts: { active: 0, paused: 0, cancelled: 0 } };
    const baseFilter: Record<string, any> = { customerId: { $in: customerIds } };
    const allSubscriptions = await this.subscriptions.find(baseFilter).select('status').lean().exec();
    const counts = { active: 0, paused: 0, cancelled: 0 };
    for (const subscription of allSubscriptions) if (subscription.status in counts) counts[subscription.status as keyof typeof counts] += 1;
    const validStatus = query.status === 'active' || query.status === 'paused' || query.status === 'cancelled'
      ? query.status
      : undefined;
    const filter = { ...baseFilter, ...(validStatus ? { status: validStatus } : {}) };
    const [subscriptions, total] = await Promise.all([
      this.subscriptions.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.subscriptions.countDocuments(filter),
    ]);
    const pageCustomerIds = subscriptions.map(subscription => subscription.customerId);
    const [pageCustomers, baskets, addresses] = await Promise.all([
      this.customers.find({ _id: { $in: pageCustomerIds } }).select('_id firstName lastName mobile city province zoneId').lean().exec(),
      this.baskets.find({ customerId: { $in: pageCustomerIds } }).lean().exec(),
      this.addresses.find({ customerId: { $in: pageCustomerIds }, isActive: true, deletedAt: null }).lean().exec(),
    ]);
    const customerById = new Map(pageCustomers.map(customer => [String(customer._id), customer]));
    const basketByCustomer = new Map(baskets.map(basket => [String(basket.customerId), basket]));
    const addressById = new Map(addresses.map(address => [String(address._id), address]));
    return {
      items: subscriptions.map(subscription => {
        const customer = customerById.get(String(subscription.customerId));
        const basket = basketByCustomer.get(String(subscription.customerId));
        const address = addressById.get(String(subscription.delivery?.addressId));
        return {
          id: String(subscription._id),
          status: subscription.status,
          customer: customer ? {
            id: String(customer._id), firstName: customer.firstName, lastName: customer.lastName,
            mobile: customer.mobile, city: customer.city ?? '', province: customer.province ?? '',
            zoneId: customer.zoneId ? String(customer.zoneId) : '',
          } : null,
          schedule: subscription.schedule,
          delivery: { ...subscription.delivery, addressTitle: address?.title ?? '', address: address?.fullAddress ?? '' },
          nextDeliveryAt: subscription.nextDeliveryAt ?? null,
          itemCount: basket?.items?.length ?? 0,
          basketRevision: subscription.basketRevision ?? 0,
          updatedAt: subscription.updatedAt,
        };
      }),
      total, page, limit, totalPages: Math.ceil(total / limit), counts,
    };
  }
}
