import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { CoreCommerceClient } from '../../core-commerce/core-commerce.client';
import { CoreIdentityClient } from '../../core-identity/core-identity.client';
import { ProducerPriceBatchRecord, ProducerStockMovementRecord } from '../infrastructure/producer-inventory.schema';
import { ProducerProductOfferRecord } from '../infrastructure/producer-offer.schema';
import {
  ApplyProducerPriceMultiplierDto,
  CreateProducerStockMovementDto,
  ProducerInventoryHistoryQueryDto,
  ProducerWalletWithdrawalDto,
  SaveProducerOfferDto,
  UpdateProducerOrderStatusDto,
} from '../presentation/producer-offer.dto';

const PRODUCER_QUALITY_OPTIONS = Object.freeze([
  { code: '1', label: 'کیفیت عالی', sortOrder: 1, isActive: true },
  { code: '2', label: 'کیفیت خوب', sortOrder: 2, isActive: true },
  { code: '3', label: 'کیفیت متوسط', sortOrder: 3, isActive: true },
  { code: '4', label: 'مخصوص آبگیری', sortOrder: 4, isActive: true },
]);
const DEFAULT_BULK_DISCOUNTS = Object.freeze({ from100Kg: 10, from1000Kg: 20 });
const normalizeDiscountPercent = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 80
    ? Math.round(parsed * 100) / 100
    : fallback;
};
const wholesaleThresholdsForUnit = (unitCode: string) => {
  const unit = String(unitCode ?? '').trim().toLowerCase();
  const kilogramsPerBaseUnit: Record<string, number> = {
    kg: 1, kilogram: 1, kilograms: 1,
    g: 0.001, gram: 0.001, grams: 0.001,
    ton: 1000, tonne: 1000, tonnes: 1000, t: 1000,
  };
  const kgPerUnit = kilogramsPerBaseUnit[unit];
  return kgPerUnit
    ? [100 / kgPerUnit, 1000 / kgPerUnit]
    : [100, 1000];
};

type CatalogItem = Record<string, any>;
type StockReservationAction =
  | { kind: 'add'; idempotencyKey: string; orderCode: string; lineNo: number }
  | { kind: 'complete'; idempotencyKey: string; status: 'released' | 'dispatched' };

const roundQuantity = (value: number) => Math.round(value * 1_000_000) / 1_000_000;
const greatestCommonDivisor = (left: number, right: number) => {
  let a = Math.abs(left);
  let b = Math.abs(right);
  while (b) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a || 1;
};
const decimalToFraction = (value: number) => {
  const [whole, fraction = ''] = String(value).split('.');
  const denominator = 10 ** fraction.length;
  const numerator = Number(whole) * denominator + Number(fraction || '0');
  const divisor = greatestCommonDivisor(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
};
const fingerprint = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

@Injectable()
export class ProducerOfferService {
  constructor(
    private readonly identity: CoreIdentityClient,
    private readonly commerce: CoreCommerceClient,
    @InjectModel(ProducerProductOfferRecord.name)
    private readonly offers: Model<ProducerProductOfferRecord>,
    @InjectModel(ProducerStockMovementRecord.name)
    private readonly movements: Model<ProducerStockMovementRecord>,
    @InjectModel(ProducerPriceBatchRecord.name)
    private readonly priceBatches: Model<ProducerPriceBatchRecord>,
  ) {}

  private async assertProducer(subjectId: string, organizationId: string) {
    if (!Types.ObjectId.isValid(organizationId)) throw new BadRequestException('شناسه سازمان تولیدکننده معتبر نیست.');
    await this.identity.assertCapability(subjectId, 'service.producer.access');
    const authorization = await this.identity.getProducerAuthorization(subjectId, organizationId);
    if (!authorization.isProducer || !authorization.approved || !authorization.productCategoryCodes.length) {
      throw new ForbiddenException('مجوز تولیدکنندگی یا دسته‌بندی مجاز برای این سازمان فعال نیست.');
    }
    return authorization;
  }

  private async allCatalogItems(collection: 'categories' | 'products', query: Record<string, string> = {}) {
    const items: CatalogItem[] = [];
    let page = 1;
    let pages = 1;
    while (page <= pages && page <= 50) {
      const result = await this.identity.getCatalogCollection(collection, {
        ...query,
        page: String(page),
        limit: '100',
      });
      items.push(...result.items);
      pages = Math.max(1, Number(result.pages) || 1);
      page += 1;
    }
    return items;
  }

  private async getScopedCategories(productCategoryCodes: string[]) {
    const allowedCodes = new Set(productCategoryCodes.map(code => String(code).toUpperCase()));
    const allCategories = await this.allCatalogItems('categories');
    const approvedCategories = allCategories.filter(item => allowedCodes.has(String(item.code ?? '').toUpperCase()));
    const approvedCategoryIds = new Set(approvedCategories.map(item => String(item._id)));
    const categories = allCategories.filter(item =>
      approvedCategoryIds.has(String(item._id)) ||
      (Array.isArray(item.ancestorIds) && item.ancestorIds.some((id: unknown) => approvedCategoryIds.has(String(id)))),
    );
    return { allowedCodes, categories };
  }

  private resolveProductQuality(_product: any, requestedCode?: string) {
    const code = String(requestedCode ?? '').trim();
    const option = PRODUCER_QUALITY_OPTIONS.find(item => item.code === code);
    if (!option) throw new BadRequestException('کیفیت را از میان چهار سطح ثابت دهات انتخاب کنید.');
    return { code: option.code, label: option.label };
  }

  private normalizeQualityStocks(offer: any) {
    const rows = Array.isArray(offer?.qualityStocks) ? offer.qualityStocks : [];
    if (rows.length) {
      // Old offers stored one shared top-level price. Use it only when none of
      // the quality buckets has its own price; new mixed-price buckets stay independent.
      const hasQualitySpecificPrices = rows.some((item: any) =>
        Number.isSafeInteger(Number(item.priceAmount)) && Number(item.priceAmount) > 0,
      );
      return rows.map((item: any) => {
        const qualityCode = String(item.qualityCode ?? '0').toUpperCase();
        const storedPrice = Number(item.priceAmount);
        const legacyPrice = Number(offer?.priceAmount);
        const priceAmount = Number.isSafeInteger(storedPrice) && storedPrice > 0
          ? storedPrice
          : !hasQualitySpecificPrices && Number.isSafeInteger(legacyPrice) && legacyPrice > 0
            ? legacyPrice
            : undefined;
        return {
          qualityCode,
          qualityLabel: PRODUCER_QUALITY_OPTIONS.find(option => option.code === qualityCode)?.label
            ?? String(item.qualityLabel ?? (qualityCode === '0' ? 'طبقه‌بندی‌نشده' : qualityCode)),
          ...(priceAmount ? { priceAmount } : {}),
          bulkDiscount100Percent: normalizeDiscountPercent(item.bulkDiscount100Percent, DEFAULT_BULK_DISCOUNTS.from100Kg),
          bulkDiscount1000Percent: Math.max(
            normalizeDiscountPercent(item.bulkDiscount100Percent, DEFAULT_BULK_DISCOUNTS.from100Kg),
            normalizeDiscountPercent(item.bulkDiscount1000Percent, DEFAULT_BULK_DISCOUNTS.from1000Kg),
          ),
          physicalQuantity: Math.max(0, Number(item.physicalQuantity ?? 0)),
          reservedQuantity: Math.max(0, Number(item.reservedQuantity ?? 0)),
        };
      });
    }
    const physicalQuantity = Math.max(0, Number(offer?.physicalQuantity ?? 0));
    const reservedQuantity = Math.max(0, Number(offer?.reservedQuantity ?? 0));
    const legacyPrice = Number(offer?.priceAmount);
    return physicalQuantity > 0 || reservedQuantity > 0
      ? [{
          qualityCode: '0',
          qualityLabel: 'طبقه‌بندی‌نشده',
          ...(Number.isSafeInteger(legacyPrice) && legacyPrice > 0 ? { priceAmount: legacyPrice } : {}),
          bulkDiscount100Percent: DEFAULT_BULK_DISCOUNTS.from100Kg,
          bulkDiscount1000Percent: DEFAULT_BULK_DISCOUNTS.from1000Kg,
          physicalQuantity,
          reservedQuantity,
        }]
      : [];
  }

  private async setQualityPrice(
    subjectId: string,
    organizationId: string,
    offerId: string,
    qualityCode: string,
    qualityLabel: string,
    priceAmount: number,
    bulkDiscount100Percent: number,
    bulkDiscount1000Percent: number,
  ) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const current = await this.offers.findOne({ _id: offerId, subjectId, organizationId }).lean().exec();
      if (!current) throw new NotFoundException('عرضه محصول برای ثبت قیمت کیفیت پیدا نشد.');
      const qualityStocks = this.normalizeQualityStocks(current);
      let qualityStock = qualityStocks.find(item => item.qualityCode === qualityCode);
      if (!qualityStock) {
        qualityStock = {
          qualityCode, qualityLabel, physicalQuantity: 0, reservedQuantity: 0,
          bulkDiscount100Percent: DEFAULT_BULK_DISCOUNTS.from100Kg,
          bulkDiscount1000Percent: DEFAULT_BULK_DISCOUNTS.from1000Kg,
        };
        qualityStocks.push(qualityStock);
      }
      qualityStock.qualityLabel = qualityLabel;
      qualityStock.priceAmount = priceAmount;
      qualityStock.bulkDiscount100Percent = bulkDiscount100Percent;
      qualityStock.bulkDiscount1000Percent = bulkDiscount1000Percent;
      const basePrice = qualityStocks.find(item => item.qualityCode === '1' && Number(item.priceAmount) > 0)?.priceAmount
        ?? qualityStocks.find(item => Number(item.priceAmount) > 0)?.priceAmount
        ?? Number(current.priceAmount);
      const filter: Record<string, any> = {
        _id: offerId,
        subjectId,
        organizationId,
      };
      filter.revision = current.revision === undefined ? { $exists: false } : current.revision;
      const updated = await this.offers.findOneAndUpdate(
        filter,
        { $set: { qualityStocks, priceAmount: basePrice }, $inc: { revision: 1 } },
        { new: true, runValidators: true },
      ).lean().exec();
      if (updated) return updated;
    }
    throw new ConflictException('قیمت یا موجودی محصول هم‌زمان تغییر کرده است؛ فهرست را تازه‌سازی و دوباره ذخیره کنید.');
  }

  private serializeQualityStocks(offer: any) {
    return this.normalizeQualityStocks(offer).map(item => ({
      ...item,
      availableQuantity: Math.max(0, item.physicalQuantity - item.reservedQuantity),
    }));
  }

  private serializeBulkPricing(stock: any, unitCode: string) {
    const [minimumQuantity100, minimumQuantity1000] = wholesaleThresholdsForUnit(unitCode);
    const basePrice = Number(stock.priceAmount);
    if (!Number.isSafeInteger(basePrice) || basePrice < 1) return [];
    return [
      { minQuantityBase: minimumQuantity100, discountPercent: Number(stock.bulkDiscount100Percent ?? DEFAULT_BULK_DISCOUNTS.from100Kg) },
      { minQuantityBase: minimumQuantity1000, discountPercent: Number(stock.bulkDiscount1000Percent ?? DEFAULT_BULK_DISCOUNTS.from1000Kg) },
    ].filter(tier => tier.discountPercent > 0).map(tier => ({
      ...tier,
      priceAmount: Math.max(1, Math.ceil(basePrice * (100 - tier.discountPercent) / 100)),
    }));
  }

  async getCatalog(subjectId: string, organizationId: string) {
    const authorization = await this.assertProducer(subjectId, organizationId);
    const { allowedCodes, categories } = await this.getScopedCategories(authorization.productCategoryCodes);
    const categoryIds = categories.map(item => String(item._id));
    const products = categoryIds.length
      ? await this.allCatalogItems('products', { publishedOnly: 'true', categoryIds: categoryIds.join(',') })
      : [];
    return {
      organizationId,
      productCategoryCodes: authorization.productCategoryCodes,
      categories: categories.map(item => ({
        id: String(item._id),
        code: String(item.code),
        name: String(item.name),
        level: Number(item.level) || 1,
        parentId: item.parentId ? String(item.parentId) : null,
        ancestorIds: Array.isArray(item.ancestorIds) ? item.ancestorIds.map((id: unknown) => String(id)) : [],
        approved: allowedCodes.has(String(item.code ?? '').toUpperCase()),
      })),
      products: products.map(item => {
        const categoryId = String(item.categoryId?._id ?? item.categoryId ?? '');
        const category = categories.find(candidate => String(candidate._id) === categoryId);
        return {
          id: String(item._id),
          sku: String(item.sku ?? ''),
          name: String(item.name ?? item.title ?? ''),
          title: String(item.title ?? item.name ?? ''),
          imageUrl: item.imageUrl ?? item.thumbnailUrl ?? null,
          baseUnitCode: String(item.baseUnitCode ?? ''),
          categoryId,
          categoryCode: String(item.categoryId?.code ?? category?.code ?? ''),
          categoryName: String(item.categoryId?.name ?? category?.name ?? ''),
          qualityOptions: PRODUCER_QUALITY_OPTIONS,
        };
      }),
    };
  }

  async list(subjectId: string, organizationId: string) {
    const authorization = await this.assertProducer(subjectId, organizationId);
    const { categories } = await this.getScopedCategories(authorization.productCategoryCodes);
    const allowedCategoryCodes = categories.map(item => String(item.code).toUpperCase());
    const records = await this.offers.find({
      subjectId,
      organizationId,
      categoryCode: { $in: allowedCategoryCodes },
      isActive: true,
    }).select('-reservations -stockOperations').sort({ updatedAt: -1, productName: 1 }).lean().exec();
    return records.map(item => ({
      ...item,
      qualityStocks: this.serializeQualityStocks(item),
      availableQuantity: Math.max(0, Number(item.physicalQuantity) - Number(item.reservedQuantity)),
      availableByQuality: Object.fromEntries(this.serializeQualityStocks(item).map(stock => [stock.qualityCode, stock.availableQuantity])),
    }));
  }

  private async executeStockOperation(input: {
    subjectId: string;
    organizationId: string;
    offerId: string;
    movementType: ProducerStockMovementRecord['movementType'];
    quantity: number;
    deltaPhysical: number;
    deltaReserved: number;
    qualityCode?: string;
    qualityLabel?: string;
    idempotencyKey: string;
    reason: string;
    orderCode?: string;
    lineNo?: number;
    reservation?: StockReservationAction;
  }) {
    const qualityCode = String(input.qualityCode ?? '0').trim().toUpperCase();
    const qualityLabel = String(input.qualityLabel ?? (qualityCode === '0' ? 'طبقه‌بندی‌نشده' : qualityCode)).trim();
    if (!/^[A-Z0-9]$/.test(qualityCode) || !qualityLabel || qualityLabel.length > 40) {
      throw new BadRequestException('کد یا عنوان کیفیت برای گردش موجودی معتبر نیست.');
    }
    const requestFingerprint = fingerprint({
      subjectId: input.subjectId,
      organizationId: input.organizationId,
      offerId: input.offerId,
      movementType: input.movementType,
      quantity: input.quantity,
      deltaPhysical: input.deltaPhysical,
      deltaReserved: input.deltaReserved,
      qualityCode,
      qualityLabel,
      reason: input.reason,
      orderCode: input.orderCode ?? null,
      lineNo: input.lineNo ?? null,
      reservation: input.reservation ?? null,
    });
    let movement = await this.movements.findOne({ idempotencyKey: input.idempotencyKey }).exec();
    if (movement) {
      if (movement.status === 'completed') return movement.toObject();
      if (!movement.qualityCode && movement.status === 'pending') {
        movement.qualityCode = '0';
        movement.qualityLabel = 'طبقه‌بندی‌نشده';
        movement.requestFingerprint = requestFingerprint;
        await movement.save();
      } else if (movement.requestFingerprint !== requestFingerprint) {
        throw new ConflictException('کلید تکرار عملیات انبار قبلاً با اطلاعات دیگری استفاده شده است.');
      }
    }

    let offer = await this.offers.findOne({
      _id: input.offerId,
      subjectId: input.subjectId,
      organizationId: input.organizationId,
    }).lean().exec();
    if (!offer) throw new NotFoundException('عرضه محصول برای ثبت گردش انبار پیدا نشد.');

    const pendingStockOperation = (offer.stockOperations ?? []).find(item => item.idempotencyKey === input.idempotencyKey);
    if (input.reservation?.kind === 'complete' && !pendingStockOperation) {
      const currentReservation = (offer.reservations ?? []).find(item => item.idempotencyKey === input.reservation!.idempotencyKey);
      if (!currentReservation || currentReservation.status !== 'reserved') return null;
      if (String(currentReservation.qualityCode ?? '0') !== qualityCode) {
        throw new ConflictException('کیفیت رزرو با کیفیت عملیات تکمیل سفارش یکسان نیست.');
      }
    }

    if (!movement) {
      try {
        movement = await this.movements.create({
          subjectId: input.subjectId,
          organizationId: input.organizationId,
          offerId: input.offerId,
          coreProductId: offer.coreProductId,
          productName: offer.productName,
          unitCode: offer.unitCode,
          qualityCode,
          qualityLabel,
          movementType: input.movementType,
          quantity: input.quantity,
          physicalBefore: 0,
          physicalAfter: 0,
          reservedBefore: 0,
          reservedAfter: 0,
          qualityPhysicalBefore: 0,
          qualityPhysicalAfter: 0,
          qualityReservedBefore: 0,
          qualityReservedAfter: 0,
          status: 'pending',
          idempotencyKey: input.idempotencyKey,
          requestFingerprint,
          reason: input.reason,
          orderCode: input.orderCode,
          lineNo: input.lineNo,
        });
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        movement = await this.movements.findOne({ idempotencyKey: input.idempotencyKey }).exec();
        if (!movement) throw error;
        if (movement.requestFingerprint !== requestFingerprint) {
          throw new ConflictException('کلید تکرار عملیات انبار قبلاً با اطلاعات دیگری استفاده شده است.');
        }
        if (movement.status === 'completed') return movement.toObject();
      }
    }

    let operation = (offer.stockOperations ?? []).find(item => item.idempotencyKey === input.idempotencyKey);
    if (operation && !operation.qualityCode) {
      operation = {
        ...operation,
        qualityCode: '0',
        qualityLabel: 'طبقه‌بندی‌نشده',
        qualityPhysicalBefore: Number(operation.physicalBefore ?? 0),
        qualityPhysicalAfter: Number(operation.physicalAfter ?? 0),
        qualityReservedBefore: Number(operation.reservedBefore ?? 0),
        qualityReservedAfter: Number(operation.reservedAfter ?? 0),
      };
    }
    if (!operation) {
      const qualityStocks = this.normalizeQualityStocks(offer);
      let qualityStock = qualityStocks.find(item => item.qualityCode === qualityCode);
      if (!qualityStock) {
        qualityStock = { qualityCode, qualityLabel, physicalQuantity: 0, reservedQuantity: 0 };
        qualityStocks.push(qualityStock);
      }
      const qualityPhysicalBefore = Number(qualityStock.physicalQuantity ?? 0);
      const qualityReservedBefore = Number(qualityStock.reservedQuantity ?? 0);
      const beforePhysical = roundQuantity(qualityStocks.reduce((sum, item) => sum + Number(item.physicalQuantity ?? 0), 0));
      const beforeReserved = roundQuantity(qualityStocks.reduce((sum, item) => sum + Number(item.reservedQuantity ?? 0), 0));
      if (Math.abs(beforePhysical - Number(offer.physicalQuantity ?? 0)) > 0.000001 ||
          Math.abs(beforeReserved - Number(offer.reservedQuantity ?? 0)) > 0.000001) {
        throw new ConflictException('موجودی تجمیعی و موجودی تفکیک‌شده بر اساس کیفیت مغایرت دارد؛ ابتدا گزارش مغایرت را بررسی کنید.');
      }

      if (input.reservation?.kind === 'add') {
        const duplicateReservation = (offer.reservations ?? []).find(item => item.idempotencyKey === input.reservation!.idempotencyKey);
        if (duplicateReservation) {
          if (duplicateReservation.status !== 'reserved' || String(duplicateReservation.qualityCode ?? '0') !== qualityCode) {
            throw new ConflictException('رزرو این ردیف سفارش قبلاً با وضعیت یا کیفیت دیگری ثبت شده است.');
          }
          const duplicateOperation = {
            physicalBefore: beforePhysical,
            physicalAfter: beforePhysical,
            reservedBefore: beforeReserved,
            reservedAfter: beforeReserved,
            qualityPhysicalBefore,
            qualityPhysicalAfter: qualityPhysicalBefore,
            qualityReservedBefore: roundQuantity(qualityReservedBefore - input.quantity),
            qualityReservedAfter: qualityReservedBefore,
          };
          await this.movements.updateOne({ _id: movement?._id }, { $set: {
            ...duplicateOperation,
            coreProductId: offer.coreProductId,
            productName: offer.productName,
            unitCode: offer.unitCode,
            qualityCode,
            qualityLabel,
            status: 'completed',
          } }).exec();
          return this.movements.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
        }
        if (qualityPhysicalBefore - qualityReservedBefore + 0.0000001 < input.quantity) {
          throw new ConflictException('موجودی آزاد این محصول در کیفیت انتخاب‌شده برای تأیید سفارش کافی نیست.');
        }
      }
      const qualityPhysicalAfter = roundQuantity(qualityPhysicalBefore + input.deltaPhysical);
      const qualityReservedAfter = roundQuantity(qualityReservedBefore + input.deltaReserved);
      if (qualityPhysicalAfter < 0 || qualityReservedAfter < 0 || qualityPhysicalAfter + 0.0000001 < qualityReservedAfter) {
        throw new ConflictException('موجودی آزاد در کیفیت انتخاب‌شده کافی نیست یا موجودی فیزیکی از رزرو کمتر می‌شود.');
      }
      if (input.reservation?.kind === 'complete') {
        const reservation = (offer.reservations ?? []).find(item =>
          item.idempotencyKey === input.reservation!.idempotencyKey &&
          item.status === 'reserved' &&
          String(item.qualityCode ?? '0') === qualityCode,
        );
        if (!reservation) return null;
      }

      qualityStock.physicalQuantity = qualityPhysicalAfter;
      qualityStock.reservedQuantity = qualityReservedAfter;
      qualityStock.qualityLabel = qualityLabel;
      const afterPhysical = roundQuantity(qualityStocks.reduce((sum, item) => sum + Number(item.physicalQuantity ?? 0), 0));
      const afterReserved = roundQuantity(qualityStocks.reduce((sum, item) => sum + Number(item.reservedQuantity ?? 0), 0));
      const operationSnapshot = {
        idempotencyKey: input.idempotencyKey,
        movementType: input.movementType,
        qualityCode,
        qualityLabel,
        quantity: input.quantity,
        physicalBefore: beforePhysical,
        physicalAfter: afterPhysical,
        reservedBefore: beforeReserved,
        reservedAfter: afterReserved,
        qualityPhysicalBefore,
        qualityPhysicalAfter,
        qualityReservedBefore,
        qualityReservedAfter,
      };
      const filter: Record<string, any> = {
        _id: input.offerId,
        subjectId: input.subjectId,
        organizationId: input.organizationId,
        physicalQuantity: Number(offer.physicalQuantity ?? 0),
        reservedQuantity: Number(offer.reservedQuantity ?? 0),
        'stockOperations.idempotencyKey': { $ne: input.idempotencyKey },
      };
      filter.revision = offer.revision === undefined ? { $exists: false } : offer.revision;
      const update: Record<string, any> = {
        $set: { physicalQuantity: afterPhysical, reservedQuantity: afterReserved, qualityStocks },
        $push: { stockOperations: operationSnapshot },
        $inc: { revision: 1 },
      };
      const arrayFilters: Record<string, any>[] = [];
      if (input.reservation?.kind === 'add') {
        filter['reservations.idempotencyKey'] = { $ne: input.reservation.idempotencyKey };
        update.$push.reservations = {
          idempotencyKey: input.reservation.idempotencyKey,
          orderCode: input.reservation.orderCode,
          lineNo: input.reservation.lineNo,
          qualityCode,
          qualityLabel,
          quantity: input.quantity,
          status: 'reserved',
          reservedAt: new Date(),
          completedAt: null,
        };
      } else if (input.reservation?.kind === 'complete') {
        filter.reservations = {
          $elemMatch: { idempotencyKey: input.reservation.idempotencyKey, status: 'reserved', qualityCode },
        };
        update.$set['reservations.$[reservation].status'] = input.reservation.status;
        update.$set['reservations.$[reservation].completedAt'] = new Date();
        arrayFilters.push({ 'reservation.idempotencyKey': input.reservation.idempotencyKey, 'reservation.status': 'reserved', 'reservation.qualityCode': qualityCode });
      }

      const updated = await this.offers.findOneAndUpdate(filter, update, {
        new: true,
        runValidators: true,
        ...(arrayFilters.length ? { arrayFilters } : {}),
      }).lean().exec();
      if (!updated) throw new ConflictException('موجودی محصول هم‌زمان تغییر کرده است؛ اطلاعات انبار را تازه‌سازی و دوباره تلاش کنید.');
      operation = (updated.stockOperations ?? []).find(item => item.idempotencyKey === input.idempotencyKey);
      if (!operation) throw new ConflictException('ثبت عملیات انبار کامل نشد؛ همان درخواست را با همان کلید پیگیری کنید.');
      offer = updated;
    }

    await this.movements.updateOne(
      { idempotencyKey: input.idempotencyKey, status: 'pending' },
      { $set: {
        coreProductId: offer.coreProductId,
        productName: offer.productName,
        unitCode: offer.unitCode,
        qualityCode,
        qualityLabel,
        physicalBefore: operation.physicalBefore,
        physicalAfter: operation.physicalAfter,
        reservedBefore: operation.reservedBefore,
        reservedAfter: operation.reservedAfter,
        qualityPhysicalBefore: operation.qualityPhysicalBefore,
        qualityPhysicalAfter: operation.qualityPhysicalAfter,
        qualityReservedBefore: operation.qualityReservedBefore,
        qualityReservedAfter: operation.qualityReservedAfter,
        status: 'completed',
        errorMessage: undefined,
      } },
    ).exec();
    await this.offers.updateOne(
      { _id: input.offerId },
      { $pull: { stockOperations: { idempotencyKey: input.idempotencyKey } } },
    ).exec();
    return this.movements.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
  }

  async save(subjectId: string, input: SaveProducerOfferDto) {
    const catalog = await this.getCatalog(subjectId, input.organizationId);
    const product = catalog.products.find(item => item.id === input.coreProductId);
    if (!product) {
      throw new ForbiddenException('این محصول در دسته‌بندی‌های تأییدشده تولیدکننده قرار ندارد یا در کاتالوگ مرکزی منتشر نشده است.');
    }
    if (!product.baseUnitCode) throw new BadRequestException('واحد پایه محصول در کاتالوگ مرکزی تعریف نشده است.');

    const qualityOffers = Array.isArray(input.qualityOffers) && input.qualityOffers.length
      ? input.qualityOffers.map(item => ({
          qualityCode: String(item.qualityCode ?? '').trim(),
          priceAmount: Number(item.priceAmount),
          bulkDiscount100Percent: Number(item.bulkDiscount100Percent ?? DEFAULT_BULK_DISCOUNTS.from100Kg),
          bulkDiscount1000Percent: Number(item.bulkDiscount1000Percent ?? DEFAULT_BULK_DISCOUNTS.from1000Kg),
          ...(item.physicalQuantity !== undefined ? { physicalQuantity: Number(item.physicalQuantity) } : {}),
        }))
      : input.priceAmount !== undefined
        ? [{
            qualityCode: String(input.qualityCode ?? '1').trim(),
            priceAmount: Number(input.priceAmount),
            bulkDiscount100Percent: DEFAULT_BULK_DISCOUNTS.from100Kg,
            bulkDiscount1000Percent: DEFAULT_BULK_DISCOUNTS.from1000Kg,
            physicalQuantity: Number(input.physicalQuantity ?? 0),
          }]
        : [];
    if (!qualityOffers.length) {
      throw new BadRequestException('حداقل قیمت یک کیفیت را وارد کنید.');
    }
    if (new Set(qualityOffers.map(item => item.qualityCode)).size !== qualityOffers.length) {
      throw new BadRequestException('هر کیفیت فقط یک بار در درخواست ثبت قیمت مجاز است.');
    }
    for (const item of qualityOffers) {
      this.resolveProductQuality(product, item.qualityCode);
      if (!Number.isSafeInteger(item.priceAmount) || item.priceAmount < 1) {
        throw new BadRequestException('قیمت هر کیفیت باید عدد صحیح و بزرگ‌تر از صفر باشد.');
      }
      if (item.physicalQuantity !== undefined &&
          (!Number.isFinite(item.physicalQuantity) || item.physicalQuantity < 0 || item.physicalQuantity > 1000000000000)) {
        throw new BadRequestException('موجودی افتتاحیه هر کیفیت معتبر نیست.');
      }
      if (!Number.isFinite(item.bulkDiscount100Percent) || item.bulkDiscount100Percent < 0 || item.bulkDiscount100Percent > 80 ||
          !Number.isFinite(item.bulkDiscount1000Percent) || item.bulkDiscount1000Percent < item.bulkDiscount100Percent || item.bulkDiscount1000Percent > 80 ||
          Number(item.bulkDiscount100Percent.toFixed(2)) !== item.bulkDiscount100Percent ||
          Number(item.bulkDiscount1000Percent.toFixed(2)) !== item.bulkDiscount1000Percent) {
        throw new BadRequestException('تخفیف عمده هر کیفیت باید بین صفر تا ۸۰ درصد باشد و تخفیف سفارش یک‌تنی نمی‌تواند از تخفیف عمده کمتر باشد.');
      }
    }

    const hasSecondaryUnitInput = input.secondaryUnitCode !== undefined || input.secondaryToBaseRatio !== undefined;
    if (input.clearSecondaryUnit && hasSecondaryUnitInput) {
      throw new BadRequestException('برای حذف واحد دوم، نام و نسبت تبدیل را هم‌زمان ارسال نکنید.');
    }
    let secondaryUnitConfig: {
      secondaryUnitCode: string;
      secondaryToBaseNumerator: number;
      secondaryToBaseDenominator: number;
    } | null = null;
    if (hasSecondaryUnitInput) {
      const secondaryUnitCode = String(input.secondaryUnitCode ?? '').trim();
      const secondaryToBaseRatio = Number(input.secondaryToBaseRatio);
      if (!secondaryUnitCode || secondaryUnitCode.length > 40 ||
          !Number.isFinite(secondaryToBaseRatio) || secondaryToBaseRatio < 0.000001 ||
          secondaryToBaseRatio > 1000000 || Number(secondaryToBaseRatio.toFixed(6)) !== secondaryToBaseRatio) {
        throw new BadRequestException('برای واحد دوم، نام معتبر و نسبت تبدیل مثبت با حداکثر ۶ رقم اعشار وارد کنید.');
      }
      const conversion = decimalToFraction(secondaryToBaseRatio);
      secondaryUnitConfig = {
        secondaryUnitCode,
        secondaryToBaseNumerator: conversion.numerator,
        secondaryToBaseDenominator: conversion.denominator,
      };
    }

    const filter = { subjectId, organizationId: input.organizationId, coreProductId: input.coreProductId };
    const initialBasePrice = qualityOffers.find(item => item.qualityCode === '1')?.priceAmount
      ?? qualityOffers[0].priceAmount;
    const update: Record<string, any> = {
      $set: {
        productSku: product.sku,
        productName: product.name,
        categoryCode: product.categoryCode,
        categoryName: product.categoryName,
        unitCode: product.baseUnitCode,
        currencyCode: 'IRR',
        isActive: true,
      },
      $setOnInsert: {
        priceAmount: initialBasePrice,
        physicalQuantity: 0,
        reservedQuantity: 0,
        qualityStocks: [],
        reservations: [],
        stockOperations: [],
      },
    };
    if (secondaryUnitConfig) Object.assign(update.$set, secondaryUnitConfig);
    if (input.clearSecondaryUnit) {
      update.$unset = {
        secondaryUnitCode: 1,
        secondaryToBaseNumerator: 1,
        secondaryToBaseDenominator: 1,
      };
    }
    const record = await this.offers.findOneAndUpdate(
      filter,
      update,
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean().exec();
    if (!record) throw new BadRequestException('ذخیره عرضه محصول ناموفق بود.');

    for (const item of qualityOffers) {
      const current = await this.offers.findOne({
        _id: record._id,
        subjectId,
        organizationId: input.organizationId,
      }).lean().exec();
      if (!current) throw new NotFoundException('عرضه محصول برای ثبت قیمت کیفیت پیدا نشد.');
      const currentQualityStock = this.normalizeQualityStocks(current)
        .find(stock => stock.qualityCode === item.qualityCode);
      const openingQuantity = Number(item.physicalQuantity ?? 0);
      if (currentQualityStock && item.physicalQuantity !== undefined &&
          Math.abs(Number(currentQualityStock.physicalQuantity) - openingQuantity) > 0.000001) {
        throw new BadRequestException('موجودی کیفیت ثبت‌شده قابل بازنویسی نیست؛ برای تغییر آن از بخش انبار گردش موجودی ثبت کنید.');
      }

      const quality = this.resolveProductQuality(product, item.qualityCode);
      await this.setQualityPrice(
        subjectId,
        input.organizationId,
        String(record._id),
        quality.code,
        quality.label,
        item.priceAmount,
        item.bulkDiscount100Percent,
        item.bulkDiscount1000Percent,
      );

      // Opening stock is accepted only when this quality bucket is created for
      // the first time. Later stock changes must go through the audited ledger.
      if (!currentQualityStock && openingQuantity > 0) {
        await this.executeStockOperation({
          subjectId,
          organizationId: input.organizationId,
          offerId: String(record._id),
          movementType: 'opening',
          quantity: openingQuantity,
          deltaPhysical: openingQuantity,
          deltaReserved: 0,
          qualityCode: quality.code,
          qualityLabel: quality.label,
          idempotencyKey: 'producer:opening:' + String(record._id) + ':' + quality.code,
          reason: 'موجودی افتتاحیه کیفیت ' + quality.label,
        });
      }
    }

    const updated = await this.offers.findById(record._id).lean().exec();
    const qualityStocks = this.serializeQualityStocks(updated);
    return {
      ...updated,
      qualityStocks,
      availableQuantity: Math.max(0, Number(updated?.physicalQuantity ?? 0) - Number(updated?.reservedQuantity ?? 0)),
      availableByQuality: Object.fromEntries(qualityStocks.map(stock => [stock.qualityCode, stock.availableQuantity])),
    };
  }

  async applyStockMovement(subjectId: string, input: CreateProducerStockMovementDto) {
    await this.assertProducer(subjectId, input.organizationId);
    const catalog = await this.getCatalog(subjectId, input.organizationId);
    const product = catalog.products.find(item => item.id === input.coreProductId);
    if (!product) throw new ForbiddenException('این محصول در دسته‌بندی‌های مجاز سازمان قرار ندارد.');
    const offer = await this.offers.findOne({
      subjectId,
      organizationId: input.organizationId,
      coreProductId: input.coreProductId,
      isActive: true,
    }).lean().exec();
    if (!offer) throw new NotFoundException('ابتدا عرضه محصول را ثبت کنید؛ سپس گردش انبار را وارد کنید.');
    const positive = ['receipt', 'adjustment_in', 'return_in'].includes(input.movementType);
    const fixedQuality = PRODUCER_QUALITY_OPTIONS.find(option => option.code === String(input.qualityCode ?? '').trim());
    if (positive && fixedQuality) {
      const storedBuckets = Array.isArray(offer.qualityStocks) ? offer.qualityStocks : [];
      const hasQualitySpecificPrices = storedBuckets.some((stock: any) => Number.isSafeInteger(Number(stock.priceAmount)) && Number(stock.priceAmount) > 0);
      const selectedBucket = storedBuckets.find((stock: any) => String(stock.qualityCode ?? '').toUpperCase() === fixedQuality.code);
      const effectivePrice = Number(selectedBucket?.priceAmount ?? (!hasQualitySpecificPrices ? offer.priceAmount : 0));
      if (!selectedBucket || !Number.isSafeInteger(effectivePrice) || effectivePrice < 1) {
        throw new BadRequestException('ابتدا قیمت مستقل این کیفیت را در بخش محصولات و عرضه ثبت کنید؛ سپس موجودی آن را افزایش دهید.');
      }
    }
    let quality: { code: string; label: string };
    if (fixedQuality) {
      quality = { code: fixedQuality.code, label: fixedQuality.label };
    } else {
      const legacyStock = !positive
        ? this.normalizeQualityStocks(offer).find(stock => stock.qualityCode === String(input.qualityCode ?? '').trim().toUpperCase() && stock.physicalQuantity > 0)
        : undefined;
      if (!legacyStock) throw new BadRequestException('برای ورود موجودی فقط چهار سطح ثابت دهات مجاز است؛ کیفیت قدیمی فقط برای خروج موجودی قبلی قابل استفاده است.');
      quality = { code: legacyStock.qualityCode, label: legacyStock.qualityLabel };
    }
    const delta = positive ? input.quantity : -input.quantity;
    return this.executeStockOperation({
      subjectId,
      organizationId: input.organizationId,
      offerId: String(offer._id),
      movementType: input.movementType,
      quantity: input.quantity,
      deltaPhysical: delta,
      deltaReserved: 0,
      qualityCode: quality.code,
      qualityLabel: quality.label,
      idempotencyKey: input.idempotencyKey,
      reason: input.reason,
    });
  }

  async listInventoryMovements(subjectId: string, query: ProducerInventoryHistoryQueryDto) {
    const authorization = await this.assertProducer(subjectId, query.organizationId);
    const { categories } = await this.getScopedCategories(authorization.productCategoryCodes);
    const allowedCategoryCodes = categories.map(item => String(item.code).toUpperCase());
    const offerIds = query.coreProductId
      ? await this.offers.find({
          subjectId,
          organizationId: query.organizationId,
          coreProductId: query.coreProductId,
          categoryCode: { $in: allowedCategoryCodes },
        }).distinct('_id').exec()
      : await this.offers.find({
          subjectId,
          organizationId: query.organizationId,
          categoryCode: { $in: allowedCategoryCodes },
        }).distinct('_id').exec();
    if (!offerIds.length) return [];
    return this.movements.find({
      subjectId,
      organizationId: query.organizationId,
      offerId: { $in: offerIds.map(String) },
      ...(query.qualityCode ? { qualityCode: query.qualityCode.toUpperCase() } : {}),
    }).sort({ createdAt: -1 }).limit(Math.min(500, Math.max(1, Number(query.limit) || 100))).lean().exec();
  }

  async applyPriceMultiplier(subjectId: string, input: ApplyProducerPriceMultiplierDto) {
    const authorization = await this.assertProducer(subjectId, input.organizationId);
    const { categories } = await this.getScopedCategories(authorization.productCategoryCodes);
    const categoryCodes = categories.map(item => String(item.code).toUpperCase());
    const requestFingerprint = fingerprint({
      subjectId,
      organizationId: input.organizationId,
      factorBps: input.factorBps,
    });
    let batch = await this.priceBatches.findOne({ idempotencyKey: input.idempotencyKey }).exec();
    if (batch) {
      if (batch.requestFingerprint !== requestFingerprint) {
        throw new ConflictException('کلید عملیات قیمت‌گذاری قبلاً با ضریب دیگری استفاده شده است.');
      }
      if (batch.status === 'completed') return batch.toObject();
    } else {
      batch = await this.priceBatches.findOne({
        subjectId,
        organizationId: input.organizationId,
        status: 'pending',
      }).exec();
      if (batch && batch.requestFingerprint !== requestFingerprint) {
        throw new ConflictException('یک عملیات قیمت‌گذاری گروهی ناتمام وجود دارد؛ ابتدا همان ضریب را تکمیل کنید.');
      }
    }
    if (!batch) {
      const offers = await this.offers.find({
        subjectId,
        organizationId: input.organizationId,
        categoryCode: { $in: categoryCodes },
        isActive: true,
      }).sort({ productName: 1 }).lean().exec();
      const changes: Array<Record<string, unknown>> = offers.flatMap<Record<string, unknown>>(offer => {
        const qualityStocks = this.normalizeQualityStocks(offer);
        const qualityPrices = qualityStocks
          .filter(stock => Number.isSafeInteger(Number(stock.priceAmount)) && Number(stock.priceAmount) > 0)
          .map(stock => {
            const beforePrice = Number(stock.priceAmount);
            const afterPrice = Math.ceil((beforePrice * input.factorBps) / 10000);
            if (!Number.isSafeInteger(afterPrice) || afterPrice < 1) {
              throw new BadRequestException('ضریب انتخاب‌شده باعث ایجاد قیمت خارج از محدوده مجاز می‌شود.');
            }
            return { qualityCode: stock.qualityCode, beforePrice, afterPrice };
          });
        if (qualityPrices.length) {
          return [{
            offerId: String(offer._id),
            productName: offer.productName,
            qualityPrices,
          }];
        }
        const beforePrice = Number(offer.priceAmount);
        if (!Number.isSafeInteger(beforePrice) || beforePrice < 1) return [];
        const afterPrice = Math.ceil((beforePrice * input.factorBps) / 10000);
        if (!Number.isSafeInteger(afterPrice) || afterPrice < 1) {
          throw new BadRequestException('ضریب انتخاب‌شده باعث ایجاد قیمت خارج از محدوده مجاز می‌شود.');
        }
        return [{ offerId: String(offer._id), productName: offer.productName, beforePrice, afterPrice }];
      });
      try {
        batch = await this.priceBatches.create({
          subjectId,
          organizationId: input.organizationId,
          factorBps: input.factorBps,
          idempotencyKey: input.idempotencyKey,
          requestFingerprint,
          status: 'pending',
          changes,
          affectedCount: changes.length,
        });
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        batch = await this.priceBatches.findOne({ idempotencyKey: input.idempotencyKey }).exec()
          ?? await this.priceBatches.findOne({ subjectId, organizationId: input.organizationId, status: 'pending' }).exec();
        if (!batch || batch.requestFingerprint !== requestFingerprint) {
          throw new ConflictException('عملیات قیمت‌گذاری هم‌زمان با درخواست دیگری ثبت شده است.');
        }
        if (batch.status === 'completed') return batch.toObject();
      }
    }

    for (const change of batch.changes as any[]) {
      const current = await this.offers.findOne({
        _id: change.offerId,
        subjectId,
        organizationId: input.organizationId,
      }).lean().exec();
      if (!current) throw new ConflictException('یکی از عرضه‌های قیمت‌گذاری‌شده دیگر در دسترس نیست.');

      if (Array.isArray(change.qualityPrices) && change.qualityPrices.length) {
        const qualityStocks = this.normalizeQualityStocks(current);
        for (const priceChange of change.qualityPrices) {
          const stock = qualityStocks.find(item => item.qualityCode === String(priceChange.qualityCode));
          if (!stock) throw new ConflictException('یکی از سطوح کیفیت پس از ایجاد پیش‌نمایش تغییر کرده است.');
          const currentPrice = Number(stock.priceAmount);
          if (currentPrice === Number(priceChange.afterPrice)) continue;
          if (currentPrice !== Number(priceChange.beforePrice)) {
            throw new ConflictException('قیمت یکی از کیفیت‌ها پس از ایجاد پیش‌نمایش تغییر کرده است؛ فهرست را تازه‌سازی و عملیات جدیدی ثبت کنید.');
          }
          stock.priceAmount = Number(priceChange.afterPrice);
        }
        const basePrice = qualityStocks.find(item => item.qualityCode === '1' && Number(item.priceAmount) > 0)?.priceAmount
          ?? qualityStocks.find(item => Number(item.priceAmount) > 0)?.priceAmount
          ?? Number(current.priceAmount);
        const filter: Record<string, any> = {
          _id: change.offerId,
          subjectId,
          organizationId: input.organizationId,
        };
        filter.revision = current.revision === undefined ? { $exists: false } : current.revision;
        const updated = await this.offers.updateOne(
          filter,
          { $set: { qualityStocks, priceAmount: basePrice }, $inc: { revision: 1 } },
        ).exec();
        if (!updated.matchedCount) {
          throw new ConflictException('قیمت یا موجودی یکی از محصولات هم‌زمان تغییر کرده است؛ عملیات قیمت‌گذاری را دوباره بررسی کنید.');
        }
      } else {
        const currentPrice = Number(current.priceAmount);
        if (currentPrice === Number(change.afterPrice)) continue;
        if (currentPrice !== Number(change.beforePrice)) {
          throw new ConflictException('قیمت یکی از محصولات پس از ایجاد پیش‌نمایش تغییر کرده است؛ فهرست را تازه‌سازی و عملیات جدیدی ثبت کنید.');
        }
        const filter: Record<string, any> = {
          _id: change.offerId,
          subjectId,
          organizationId: input.organizationId,
          priceAmount: currentPrice,
        };
        filter.revision = current.revision === undefined ? { $exists: false } : current.revision;
        const updated = await this.offers.updateOne(
          filter,
          { $set: { priceAmount: Number(change.afterPrice) }, $inc: { revision: 1 } },
        ).exec();
        if (!updated.matchedCount) {
          throw new ConflictException('قیمت یکی از محصولات هم‌زمان تغییر کرده است؛ فهرست را تازه‌سازی و عملیات جدیدی ثبت کنید.');
        }
      }
    }
    await this.priceBatches.updateOne(
      { _id: batch._id, status: 'pending' },
      { $set: { status: 'completed' }, $unset: { errorMessage: 1 } },
    ).exec();
    return this.priceBatches.findById(batch._id).lean().exec();
  }

  async listPriceBatches(subjectId: string, organizationId: string) {
    await this.assertProducer(subjectId, organizationId);
    return this.priceBatches.find({ subjectId, organizationId, status: 'completed' })
      .sort({ createdAt: -1 }).limit(20).lean().exec();
  }

  private findOrderOffer(subjectId: string, organizationId: string, item: any) {
    const rawOfferId = String(item.offerId ?? '').split(':').pop() ?? '';
    if (Types.ObjectId.isValid(rawOfferId)) {
      return this.offers.findOne({ _id: rawOfferId, subjectId, organizationId, isActive: true }).exec();
    }
    const coreProductId = String(item.productId ?? item.sourceProductId ?? '');
    if (!Types.ObjectId.isValid(coreProductId)) return Promise.resolve(null);
    return this.offers.findOne({ coreProductId, subjectId, organizationId, isActive: true }).exec();
  }

  private lineBaseQuantity(item: any) {
    const quantity = Number(item.quantityMilli) / 1000;
    const numerator = Number(item.unitConversionNumerator ?? 1);
    const denominator = Number(item.unitConversionDenominator ?? 1);
    const converted = quantity * numerator / denominator;
    const result = roundQuantity(converted);
    if (!Number.isFinite(result) || result <= 0) {
      throw new BadRequestException('مقدار یکی از ردیف‌های سفارش برای رزرو موجودی معتبر نیست.');
    }
    return result;
  }

  private async reserveOrderStock(subjectId: string, organizationId: string, order: any) {
    const orderCode = String(order.order?.orderCode ?? order.orderCode ?? '');
    const lines = Array.isArray(order.items) ? order.items : [];
    for (let index = 0; index < lines.length; index += 1) {
      const item = lines[index];
      const offer = await this.findOrderOffer(subjectId, organizationId, item);
      if (!offer) throw new ConflictException('عرضه یکی از محصولات سفارش در انبار این سازمان پیدا نشد؛ سفارش قابل تأیید نیست.');
      const lineNo = Number(item.lineNo) || index + 1;
      const quantity = this.lineBaseQuantity(item);
      const reserveKey = 'producer-order:' + orderCode + ':line:' + lineNo + ':reserve';
      const qualityCode = String(item.qualityCode ?? '0').trim().toUpperCase();
      const qualityLabel = String(item.qualityLabel ?? (qualityCode === '0' ? 'طبقه‌بندی‌نشده' : qualityCode));
      await this.executeStockOperation({
        subjectId,
        organizationId,
        offerId: String(offer._id),
        movementType: 'order_reservation',
        quantity,
        deltaPhysical: 0,
        deltaReserved: quantity,
        qualityCode,
        qualityLabel,
        idempotencyKey: reserveKey,
        reason: 'رزرو موجودی برای سفارش ' + orderCode,
        orderCode,
        lineNo,
        reservation: { kind: 'add', idempotencyKey: reserveKey, orderCode, lineNo },
      });
    }
  }

  private async completeOrderReservation(
    subjectId: string,
    organizationId: string,
    orderCode: string,
    lineNo: number,
    status: 'released' | 'dispatched',
  ) {
    const reserveKey = 'producer-order:' + orderCode + ':line:' + lineNo + ':reserve';
    const offer = await this.offers.findOne({
      subjectId,
      organizationId,
      'reservations.idempotencyKey': reserveKey,
      'reservations.status': 'reserved',
    }).lean().exec();
    if (!offer) return null;
    const reservation = (offer.reservations ?? []).find(item => item.idempotencyKey === reserveKey && item.status === 'reserved');
    if (!reservation) return null;
    const dispatch = status === 'dispatched';
    const operationKey = 'producer-order:' + orderCode + ':line:' + lineNo + ':' + status;
    return this.executeStockOperation({
      subjectId,
      organizationId,
      offerId: String(offer._id),
      movementType: dispatch ? 'order_dispatch' : 'reservation_release',
      quantity: Number(reservation.quantity),
      deltaPhysical: dispatch ? -Number(reservation.quantity) : 0,
      deltaReserved: -Number(reservation.quantity),
      qualityCode: String(reservation.qualityCode ?? '0'),
      qualityLabel: String(reservation.qualityLabel ?? 'طبقه‌بندی‌نشده'),
      idempotencyKey: operationKey,
      reason: dispatch ? 'کسر موجودی هنگام تحویل سفارش به راننده ' + orderCode : 'آزادسازی رزرو سفارش ' + orderCode,
      orderCode,
      lineNo,
      reservation: { kind: 'complete', idempotencyKey: reserveKey, status },
    });
  }

  private async syncOrderInventory(subjectId: string, organizationId: string, row: any) {
    const order = row.order ?? row;
    const meta = row.meta ?? {};
    const orderCode = String(order.orderCode ?? '');
    const lines = Array.isArray(row.items) ? row.items : [];
    if (!orderCode || !lines.length) return;
    if (['rejected', 'cancelled'].includes(String(meta.orderStatus)) || meta.shipmentStatus === 'cancelled') {
      for (let index = 0; index < lines.length; index += 1) {
        await this.completeOrderReservation(subjectId, organizationId, orderCode, Number(lines[index].lineNo) || index + 1, 'released');
      }
      return;
    }
    const pickupCompleted = order.shippingMethod === 'customer_pickup'
      && ['delivered', 'closed'].includes(String(meta.orderStatus));
    if (pickupCompleted || ['picked_up', 'in_transit', 'partially_delivered', 'delivered'].includes(String(meta.shipmentStatus))) {
      for (let index = 0; index < lines.length; index += 1) {
        await this.completeOrderReservation(subjectId, organizationId, orderCode, Number(lines[index].lineNo) || index + 1, 'dispatched');
      }
    }
  }

  async listOrders(subjectId: string, organizationId: string) {
    await this.assertProducer(subjectId, organizationId);
    const result = await this.commerce.listSellerOrders(organizationId, 100) as any;
    const rows = Array.isArray(result?.items) ? result.items : [];
    for (const row of rows) {
      await this.syncOrderInventory(subjectId, organizationId, row);
    }
    return result;
  }

  async getOrder(subjectId: string, organizationId: string, orderCode: string) {
    await this.assertProducer(subjectId, organizationId);
    const detail = await this.commerce.getSellerOrder(organizationId, orderCode) as any;
    await this.syncOrderInventory(subjectId, organizationId, {
      order: detail.order,
      meta: detail.meta,
      items: detail.items,
    });
    return detail;
  }

  async confirmOrderHandover(organizationId: string, orderCode: string) {
    if (!Types.ObjectId.isValid(organizationId)) throw new BadRequestException('شناسه سازمان تولیدکننده معتبر نیست.');
    const detail = await this.commerce.getSellerOrder(organizationId, orderCode) as any;
    const shipmentStatus = String(detail.meta?.shipmentStatus ?? '');
    if (!['picked_up', 'in_transit', 'partially_delivered', 'delivered'].includes(shipmentStatus)) {
      throw new ConflictException('تحویل کالا به راننده در هسته لجستیک هنوز تأیید نشده است.');
    }
    const lines = Array.isArray(detail.items) ? detail.items : [];
    let processedLines = 0;
    for (let index = 0; index < lines.length; index += 1) {
      const lineNo = Number(lines[index].lineNo) || index + 1;
      const reserveKey = 'producer-order:' + orderCode + ':line:' + lineNo + ':reserve';
      const offer = await this.offers.findOne({
        organizationId,
        'reservations.idempotencyKey': reserveKey,
        'reservations.status': 'reserved',
      }).lean().exec();
      if (!offer) continue;
      await this.completeOrderReservation(offer.subjectId, organizationId, orderCode, lineNo, 'dispatched');
      processedLines += 1;
    }
    return { orderCode, shipmentStatus, processedLines, success: true };
  }

  async updateOrderStatus(subjectId: string, orderCode: string, input: UpdateProducerOrderStatusDto) {
    await this.assertProducer(subjectId, input.organizationId);
    let orderForReservation: any = null;
    if (input.toStatus === 'accepted') {
      orderForReservation = await this.commerce.getSellerOrder(input.organizationId, orderCode) as any;
      if (orderForReservation.order?.paymentTerms === 'prepaid' && orderForReservation.meta?.paymentStatus !== 'paid') {
        throw new ConflictException('پیش از پرداخت کامل مشتری، موجودی سفارش رزرو نمی‌شود.');
      }
      await this.reserveOrderStock(subjectId, input.organizationId, orderForReservation);
    }
    try {
      const result = await this.commerce.updateSellerOrderStatus(input.organizationId, orderCode, {
        toStatus: input.toStatus,
        idempotencyKey: input.idempotencyKey,
        reason: input.reason,
      }) as any;
      if (input.toStatus === 'rejected') {
        const lines = Array.isArray(result.items) ? result.items : [];
        for (let index = 0; index < lines.length; index += 1) {
          await this.completeOrderReservation(subjectId, input.organizationId, orderCode, Number(lines[index].lineNo) || index + 1, 'released');
        }
      }
      return result;
    } catch (error) {
      if (input.toStatus === 'accepted' && orderForReservation) {
        let shouldRelease = false;
        try {
          const latest = await this.commerce.getSellerOrder(input.organizationId, orderCode) as any;
          shouldRelease = !['accepted', 'pending_acceptance'].includes(String(latest.meta?.orderStatus ?? ''));
        } catch {
          shouldRelease = false;
        }
        if (shouldRelease) {
          const lines = Array.isArray(orderForReservation.items) ? orderForReservation.items : [];
          for (let index = 0; index < lines.length; index += 1) {
            await this.completeOrderReservation(subjectId, input.organizationId, orderCode, Number(lines[index].lineNo) || index + 1, 'released');
          }
        }
      }
      throw error;
    }
  }

  async getWallet(subjectId: string, organizationId: string) {
    await this.assertProducer(subjectId, organizationId);
    return this.commerce.getOrCreateOrganizationWallet(organizationId, 'IRR');
  }

  async getWalletTransactions(subjectId: string, organizationId: string) {
    const wallet = await this.getWallet(subjectId, organizationId) as any;
    const [transactions, withdrawals] = await Promise.all([
      this.commerce.getWalletTransactions(String(wallet._id), 100),
      this.commerce.getWalletWithdrawals(String(wallet._id), 100),
    ]);
    return { wallet, transactions, withdrawals };
  }

  async requestWalletWithdrawal(subjectId: string, input: ProducerWalletWithdrawalDto) {
    if (input.currencyCode !== 'IRR') throw new BadRequestException('برداشت فقط از کیف پول ریالی مجاز است.');
    const wallet = await this.getWallet(subjectId, input.organizationId) as any;
    if (wallet.currencyCode !== 'IRR') throw new BadRequestException('کیف پول ریالی در دسترس نیست.');
    if (Number(wallet.availableMinor ?? 0) < input.amountMinor) {
      throw new BadRequestException('موجودی آزاد کیف پول برای این درخواست برداشت کافی نیست.');
    }
    return this.commerce.requestWalletWithdrawal(String(wallet._id), {
      amountMinor: input.amountMinor,
      idempotencyKey: input.idempotencyKey,
      destination: input.destination,
      customerNote: input.customerNote,
    });
  }

  async listPriceBatchesForPanel(subjectId: string, organizationId: string) {
    return this.listPriceBatches(subjectId, organizationId);
  }

  async listPublicOffers(coreProductId?: string) {
    if (coreProductId && !Types.ObjectId.isValid(coreProductId)) {
      throw new BadRequestException('شناسه محصول مرجع برای جستجوی عرضه معتبر نیست.');
    }
    const filter: Record<string, any> = { isActive: true };
    if (coreProductId) filter.coreProductId = coreProductId;
    const records = await this.offers.find(filter)
      .sort({ updatedAt: -1 })
      .limit(coreProductId ? 2000 : 20000)
      .lean()
      .exec();
    const eligible = records.filter(item =>
      /^[a-f\d]{24}$/i.test(String(item.organizationId ?? '')) &&
      /^[a-f\d]{24}$/i.test(String(item.coreProductId ?? '')),
    );
    const organizationIds = [...new Set(eligible.map(item => String(item.organizationId)))];
    const organizationSummaries = new Map<string, NonNullable<Awaited<ReturnType<CoreIdentityClient['getOrganizationSummary']>>>>();
    for (let index = 0; index < organizationIds.length; index += 10) {
      const batch = organizationIds.slice(index, index + 10);
      const summaries = await Promise.all(batch.map(async id => ({
        id,
        summary: await this.identity.getOrganizationSummary(id),
      })));
      for (const result of summaries) {
        if (result.summary?.type === 'producer') organizationSummaries.set(result.id, result.summary);
      }
    }
    const producerLocations = await this.identity.getProducerLocations(organizationIds);

    const items = eligible.flatMap(item => {
      const organizationId = String(item.organizationId);
      const seller = organizationSummaries.get(organizationId);
      if (!seller) return [];
      const productSku = String(item.productSku ?? '');
      return this.serializeQualityStocks(item).flatMap(stock => {
        const qualityCode = String(stock.qualityCode ?? '');
        const priceAmount = Number(stock.priceAmount);
        const physicalQuantity = Math.max(0, Number(stock.physicalQuantity ?? 0));
        const reservedQuantity = Math.max(0, Number(stock.reservedQuantity ?? 0));
        const availableQuantity = Math.max(0, physicalQuantity - reservedQuantity);
        // Only the four canonical quality levels are purchasable. Legacy
        // unclassified buckets remain visible in producer inventory for audit.
        if (!PRODUCER_QUALITY_OPTIONS.some(option => option.code === qualityCode) ||
            !Number.isSafeInteger(priceAmount) || priceAmount < 1 || availableQuantity <= 0) return [];
        const quality = PRODUCER_QUALITY_OPTIONS.find(option => option.code === qualityCode)!;
        const qualityStock = {
          ...stock,
          qualityLabel: quality.label,
          priceAmount,
          availableQuantity,
          bulkPricing: this.serializeBulkPricing(stock, String(item.unitCode ?? '')),
        };
        const secondaryUnitNumerator = Number(item.secondaryToBaseNumerator);
        const secondaryUnitDenominator = Number(item.secondaryToBaseDenominator);
        const hasSecondaryUnit = Boolean(String(item.secondaryUnitCode ?? '').trim()) &&
          Number.isSafeInteger(secondaryUnitNumerator) && secondaryUnitNumerator > 0 &&
          Number.isSafeInteger(secondaryUnitDenominator) && secondaryUnitDenominator > 0;
        return [{
          id: 'producer:' + organizationId + ':' + String(item._id) + ':' + qualityCode,
          offerId: String(item._id),
          sellerType: 'producer' as const,
          sellerId: organizationId,
          sellerName: seller.name,
          sellerCode: seller.code,
          organizationType: seller.type,
          productId: String(item.coreProductId ?? coreProductId),
          productName: String(item.productName ?? ''),
          productSku,
          lineSku: productSku + qualityCode,
          qualityCode,
          qualityLabel: quality.label,
          priceAmount,
          basePriceAmount: Number.isSafeInteger(Number(item.priceAmount)) && Number(item.priceAmount) > 0
            ? Number(item.priceAmount)
            : priceAmount,
          currencyCode: String(item.currencyCode ?? 'IRR'),
          unitCode: String(item.unitCode ?? ''),
          ...(hasSecondaryUnit ? {
            secondaryUnitCode: String(item.secondaryUnitCode),
            secondaryToBaseNumerator: secondaryUnitNumerator,
            secondaryToBaseDenominator: secondaryUnitDenominator,
          } : {}),
          physicalQuantity,
          reservedQuantity,
          availableQuantity,
          qualityStocks: [qualityStock],
          availableByQuality: { [qualityCode]: availableQuantity },
          ...(seller.location ? { location: seller.location } : {}),
          ...(producerLocations[organizationId]?.length ? { locations: producerLocations[organizationId] } : {}),
        }];
      });
    });
    items.sort((left, right) =>
      left.priceAmount - right.priceAmount ||
      right.availableQuantity - left.availableQuantity ||
      left.sellerName.localeCompare(right.sellerName, 'fa'),
    );
    return { items, total: items.length };
  }
}
