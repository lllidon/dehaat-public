import { marketplaceAvailability } from './marketplace-availability';
import { AccountingService } from '../accounting/accounting.service';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isObjectIdOrHexString, Types } from 'mongoose';
import { tenantModel } from '../../common/tenant-model';
import { TenantRequest } from '../../common/tenant-request';
import { BusinessProductSchema } from '../catalog/catalog.schemas';
import { CoreIntegrationService } from '../core-integration/core-integration.service';
import { InventoryAdjustmentDto, InventoryReceiptDto, InventoryTransferDto, WarehouseDto } from './inventory.dto';
import { InventoryBalanceSchema, InventoryMovementSchema, WarehouseSchema } from './inventory.schemas';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);
  private readonly marketplaceSyncQueues = new Map<string, Promise<void>>();
  private readonly marketplaceBackfillRuns = new Map<string, Promise<void>>();

  constructor(private readonly core: CoreIntegrationService,private readonly accounting:AccountingService) {}

  async ensureMarketplaceSync(
    request: TenantRequest,
    source: 'manual' | 'scheduled' = 'manual',
    waitForCompletion = false,
  ) {
    const db = request.tenantConnection.db;
    if (!db) throw new ConflictException('اتصال پایگاه داده کسب‌وکار آماده نیست.');
    const businessId = String(request.tenant.businessId);
    const running = this.marketplaceBackfillRuns.get(businessId);
    if (running) {
      if (waitForCompletion) await running;
      return { scheduled: false, alreadyRunning: true };
    }

    const now = new Date();
    const hourMs = 60 * 60 * 1000;
    const nextScheduledAt = new Date((Math.floor(now.getTime() / hourMs) + 1) * hourMs);
    const syncState = db.collection<{
      _id: string;
      leaseUntil?: Date;
      nextAttemptAt?: Date;
      lastStartedAt?: Date;
      lastCompletedAt?: Date;
    }>('integration_sync_state');
    const leaseAvailable = {
      $or: [
        { leaseUntil: { $exists: false } },
        { leaseUntil: { $lte: now } },
      ],
    };
    const dueFilter = source === 'scheduled'
      ? {
          $and: [
            leaseAvailable,
            {
              $or: [
                { nextAttemptAt: { $exists: false } },
                { nextAttemptAt: { $lte: now } },
              ],
            },
          ],
        }
      : leaseAvailable;

    try {
      const claim = await syncState.updateOne(
        { _id: 'marketplace-catalog-v2', ...dueFilter },
        {
          $set: {
            leaseUntil: new Date(now.getTime() + 20 * 60 * 1000),
            nextAttemptAt: nextScheduledAt,
            lastStartedAt: now,
            lastTrigger: source,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
      if (!claim.matchedCount && !claim.upsertedCount) {
        return { scheduled: false, throttled: true };
      }
    } catch (error: any) {
      if (error?.code === 11000) return { scheduled: false, throttled: true };
      throw error;
    }

    const leaseUntil = new Date(now.getTime() + 20 * 60 * 1000);
    const run = this.syncAllMarketplaceProducts(request)
      .catch(error => {
        this.logger.error(
          'Marketplace backfill failed: ' + (error instanceof Error ? error.message : 'Unknown error'),
        );
      })
      .finally(async () => {
        try {
          await syncState.updateOne(
            { _id: 'marketplace-catalog-v2', leaseUntil },
            {
              $set: { lastCompletedAt: new Date(), updatedAt: new Date() },
              $unset: { leaseUntil: 1 },
            },
          );
        } catch (error) {
          this.logger.warn(
            'Marketplace sync lease could not be released: ' +
            (error instanceof Error ? error.message : 'Unknown error'),
          );
        }
        if (this.marketplaceBackfillRuns.get(businessId) === run) {
          this.marketplaceBackfillRuns.delete(businessId);
        }
      });
    this.marketplaceBackfillRuns.set(businessId, run);
    if (waitForCompletion) await run;
    return { scheduled: true, completed: waitForCompletion, nextScheduledAt };
  }

  private async syncAllMarketplaceProducts(request: TenantRequest) {
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const rows = await products.find({
      coreProductId: { $exists: true, $type: 'string' },
    }).select('_id').sort({ name: 1, _id: 1 }).lean().exec();
    for (const product of rows) {
      await this.enqueueMarketplaceSync(request, String(product._id));
    }
  }

  async listMarketplaceAvailability(request: TenantRequest) {
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const balances = tenantModel<any>(request.tenantConnection, 'InventoryBalance', InventoryBalanceSchema, 'inventory_balances');
    const warehouses = tenantModel<any>(request.tenantConnection, 'BusinessWarehouse', WarehouseSchema, 'warehouses');
    const [rows, activeWarehouses] = await Promise.all([
      products.find({ archivedAt: null }).select('_id isActive archivedAt coreProductId coreQualityCode currencyCode prices').lean().exec(),
      warehouses.find({ isActive: true, archivedAt: null }).select('_id').lean().exec(),
    ]);
    const stockRows = await balances.find({
      productId: { $in: rows.map(row => row._id) },
      warehouseId: { $in: activeWarehouses.map(row => row._id) },
    }).select('productId quantityBase reservedQuantityBase').lean().exec();
    const stock = new Map<string, number>();
    for (const row of stockRows) {
      const id = String(row.productId);
      const quantity = Math.max(0, Number(row.quantityBase ?? 0) - Number(row.reservedQuantityBase ?? 0));
      if (Number.isFinite(quantity)) stock.set(id, (stock.get(id) ?? 0) + quantity);
    }
    const now = new Date();
    return { items: rows.map(row => ({
      productId: String(row._id),
      ...marketplaceAvailability(row, stock.get(String(row._id)) ?? 0, now),
    })), checkedAt: now };
  }

  async listMarketplaceSyncStatuses(request: TenantRequest, productId?: string) {
    if (productId && !isObjectIdOrHexString(productId)) throw new NotFoundException('محصول پیدا نشد.');
    const db = request.tenantConnection.db;
    if (!db) throw new ConflictException('اتصال پایگاه داده کسب‌وکار آماده نیست.');
    const collection = db.collection<any>('marketplace_sync_states');
    const filter = productId ? { _id: productId } : {};
    const [items, total, syncState] = await Promise.all([
      collection.find(filter).sort({ updatedAt: -1 }).limit(500).toArray(),
      collection.countDocuments(filter),
      db.collection<any>('integration_sync_state').findOne(
        { _id: 'marketplace-catalog-v2' },
        { projection: { leaseUntil: 1, lastStartedAt: 1, lastCompletedAt: 1, lastTrigger: 1, nextAttemptAt: 1 } },
      ),
    ]);
    const now = new Date();
    const leaseUntil = syncState?.leaseUntil ? new Date(syncState.leaseUntil) : null;
    return {
      items,
      total,
      sync: {
        running: Boolean(leaseUntil && leaseUntil.getTime() > now.getTime()),
        lastStartedAt: syncState?.lastStartedAt ?? null,
        lastCompletedAt: syncState?.lastCompletedAt ?? null,
        lastTrigger: syncState?.lastTrigger ?? null,
        nextScheduledAt: syncState?.nextAttemptAt ?? null,
      },
    };
  }

  async syncMarketplaceProduct(request: TenantRequest, productId: string): Promise<
    | { status: 'skipped' | 'disabled'; reason: string }
    | { status: 'published'; stock: number; priceKarsha: number; offerId: string; warehouseId?: string; warehouseName?: string }
  > {
    if (!isObjectIdOrHexString(productId)) throw new NotFoundException('محصول پیدا نشد.');
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const product = await products.findById(productId).lean().exec();
    if (!product) throw new NotFoundException('محصول پیدا نشد.');
    if (!product.coreProductId || !product.coreQualityCode) {
      return { status: 'skipped', reason: 'تطابق محصول و کیفیت دهات برای این کالا ثبت نشده است.' };
    }

    const unitRow = await request.tenantConnection.collection<{ name?: string }>('units').findOne(
      { code: product.baseUnitCode },
      { projection: { name: 1 } },
    );
    const unit = String(unitRow?.name || product.baseUnitCode || '').trim() || 'واحد';
    const businessId = request.tenant.businessId;
    const coreMemberId = String(request.tenant.business?.coreMemberId || request.tenant.businessId);
    const currencyCode = String(product.currencyCode || 'IRR').toUpperCase();
    const disableOffer = async (reason: string) => {
      await this.core.syncBusinessMarketplaceOffer({
        businessId,
        coreMemberId,
        businessProductId: String(product._id),
        coreProductId: String(product.coreProductId),
        qualityCode: String(product.coreQualityCode),
        priceMinor: 0,
        currencyCode,
        stock: 0,
        unit,
        isActive: false,
      });
      return { status: 'disabled' as const, reason };
    };

    if (product.isActive === false || product.archivedAt) {
      return disableOffer('عرضه محصول در بازارگاه غیرفعال شد.');
    }

    const now = Date.now();
    const retailPrice = (product.prices ?? []).filter((price: any) => price.tierCode === 'retail' &&
      !price.customerId && !price.warehouseId && Number(price.minQuantity ?? 0) <= 1 &&
      (price.maxQuantity == null || Number(price.maxQuantity) >= 1) &&
      (!price.effectiveFrom || new Date(price.effectiveFrom).getTime() <= now) &&
      (!price.effectiveTo || new Date(price.effectiveTo).getTime() > now))
      .sort((a: any, b: any) => Number(b.priority ?? 0) - Number(a.priority ?? 0) || Number(b.minQuantity ?? 0) - Number(a.minQuantity ?? 0))[0];
    if (!retailPrice || !Number.isSafeInteger(Number(retailPrice.amountMinor)) || Number(retailPrice.amountMinor) <= 0) {
      return disableOffer('برای انتشار در بازارگاه باید قیمت خرده‌فروشی مثبت تعریف شود.');
    }
    if (currencyCode !== 'IRR') {
      return disableOffer('انتشار قیمت در بازارگاه فعلاً فقط برای ریال پشتیبانی می‌شود.');
    }

    const balances = tenantModel<any>(request.tenantConnection, 'InventoryBalance', InventoryBalanceSchema, 'inventory_balances');
    const warehouses = tenantModel<any>(request.tenantConnection, 'BusinessWarehouse', WarehouseSchema, 'warehouses');
    const [balanceRows, warehouseRows] = await Promise.all([
      balances.find({ productId: new Types.ObjectId(String(product._id)) }).select('warehouseId quantityBase reservedQuantityBase').lean().exec(),
      warehouses.find({ isActive: { $ne: false }, archivedAt: null }).lean().exec(),
    ]);
    const stockByWarehouse = new Map<string, number>();
    for (const balance of balanceRows) {
      const key = String(balance.warehouseId);
      stockByWarehouse.set(key, (stockByWarehouse.get(key) ?? 0) + Math.max(0, Number(balance.quantityBase ?? 0) - Number(balance.reservedQuantityBase ?? 0)));
    }
    const totalStock = Math.max(0, Math.round(
      [...stockByWarehouse.values()].reduce((total, quantity) => total + quantity, 0) * 1000,
    ) / 1000);
    const pickupCandidates = warehouseRows.flatMap(warehouse => {
      const coordinates = warehouse.location?.coordinates;
      if (!Array.isArray(coordinates) || coordinates.length !== 2 ||
          !Number.isFinite(Number(coordinates[0])) || !Number.isFinite(Number(coordinates[1])) ||
          Math.abs(Number(coordinates[0])) > 180 || Math.abs(Number(coordinates[1])) > 90) return [];
      const warehouseStock = Math.max(0, Math.round(
        Number(stockByWarehouse.get(String(warehouse._id)) ?? 0) * 1000,
      ) / 1000);
      return [{
        warehouse,
        stock: warehouseStock,
        latitude: Number(coordinates[1]),
        longitude: Number(coordinates[0]),
      }];
    }).sort((left, right) =>
      Number(Boolean(right.warehouse.isDefault)) - Number(Boolean(left.warehouse.isDefault)) ||
      right.stock - left.stock ||
      String(left.warehouse.name ?? '').localeCompare(String(right.warehouse.name ?? ''), 'fa'),
    );
    // A marketplace offer has one pickup point. Publish stock from the selected
    // location only, so the route never points to a warehouse that does not hold it.
    const stockedPickupCandidates = pickupCandidates.filter(candidate => candidate.stock > 0);
    if (totalStock > 0 && !stockedPickupCandidates.length) {
      throw new BadRequestException(
        'موجودی این محصول در انباری قرار دارد که موقعیت جغرافیایی معتبر ندارد؛ موقعیت همان انبارِ دارای موجودی را ثبت کنید.',
      );
    }
    const pickup = stockedPickupCandidates[0] ?? pickupCandidates[0];
    const stock = pickup ? pickup.stock : totalStock;
    const pickupLocation = pickup ? {
      id: String(pickup.warehouse._id),
      title: String(pickup.warehouse.name ?? 'انبار کسب‌وکار'),
      ...(pickup.warehouse.address && { address: String(pickup.warehouse.address) }),
      ...(pickup.warehouse.description && { details: String(pickup.warehouse.description) }),
      ...(pickup.warehouse.city && { city: String(pickup.warehouse.city) }),
      ...(pickup.warehouse.province && { province: String(pickup.warehouse.province) }),
      latitude: pickup.latitude,
      longitude: pickup.longitude,
    } : null;

    const result = await this.core.syncBusinessMarketplaceOffer({
      businessId,
      coreMemberId,
      businessProductId: String(product._id),
      coreProductId: String(product.coreProductId),
      qualityCode: String(product.coreQualityCode),
      priceMinor: Number(retailPrice.amountMinor),
      currencyCode,
      stock,
      unit,
      pickupLocation,
      isActive: true,
    });
    return {
      status: 'published',
      stock,
      priceKarsha: result.priceKarsha,
      offerId: result.id,
      ...(pickup && { warehouseId: String(pickup.warehouse._id), warehouseName: pickup.warehouse.name }),
    };
  }


  private async scheduleMarketplaceRefresh(request: TenantRequest) {
    try {
      await this.ensureMarketplaceSync(request, 'manual', true);
    } catch (error) {
      this.logger.warn(
        'Warehouse changed but marketplace refresh could not be scheduled: ' +
        (error instanceof Error ? error.message : 'Unknown error'),
      );
    }
  }

  private enqueueMarketplaceSync(request: TenantRequest, productId: string) {
    const key = String(request.tenant.businessId) + ':' + productId;
    const previous = this.marketplaceSyncQueues.get(key) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(() => this.syncMarketplaceAfterMovement(request, productId));
    this.marketplaceSyncQueues.set(key, next);
    return next.finally(() => {
      if (this.marketplaceSyncQueues.get(key) === next) this.marketplaceSyncQueues.delete(key);
    });
  }

  private scheduleProductMarketplaceSync(request: TenantRequest, productId: string) {
    void this.enqueueMarketplaceSync(request, productId).catch(error => {
      this.logger.warn(
        'Marketplace sync could not be queued after inventory movement for product ' + productId + ': ' +
        (error instanceof Error ? error.message : 'Unknown error'),
      );
    });
  }

  private async recordMarketplaceSyncState(
    request: TenantRequest,
    productId: string,
    state: Record<string, unknown>,
    incrementAttempt = false,
  ) {
    const db = request.tenantConnection.db;
    if (!db) return;
    const now = new Date();
    const update: any = {
      $set: { productId, ...state, updatedAt: now },
      $setOnInsert: { createdAt: now },
    };
    if (incrementAttempt) update.$inc = { attemptCount: 1 };
    try {
      await db.collection<any>('marketplace_sync_states').updateOne(
        { _id: productId },
        update,
        { upsert: true },
      );
    } catch (error) {
      this.logger.warn(
        'Could not persist marketplace sync state for product ' + productId + ': ' +
        (error instanceof Error ? error.message : 'Unknown error'),
      );
    }
  }

  private async syncMarketplaceAfterMovement(request: TenantRequest, productId: string) {
    await this.recordMarketplaceSyncState(request, productId, {
      status: 'pending',
      reason: null,
      lastAttemptAt: new Date(),
    }, true);

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const result = await this.syncMarketplaceProduct(request, productId);
        await this.recordMarketplaceSyncState(request, productId, {
          status: result.status,
          reason: 'reason' in result ? result.reason : null,
          lastCompletedAt: new Date(),
          ...(result.status === 'published' ? {
            stock: result.stock,
            priceKarsha: result.priceKarsha,
            offerId: result.offerId,
            warehouseId: result.warehouseId ?? null,
            warehouseName: result.warehouseName ?? null,
            lastSuccessAt: new Date(),
          } : result.status === 'disabled' ? {
            stock: 0,
            priceKarsha: null,
            lastSuccessAt: new Date(),
          } : {}),
        });
        if (result.status === 'skipped') {
          this.logger.warn('Marketplace sync skipped for business product ' + productId + ': ' + result.reason);
        }
        return;
      } catch (error: any) {
        const status = typeof error?.getStatus === 'function' ? Number(error.getStatus()) : undefined;
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        const retryable = status === undefined || status === 408 || status === 429 || status >= 500;
        if (!retryable || attempt === 3) {
          await this.recordMarketplaceSyncState(request, productId, {
            status: 'failed',
            reason: errorMessage.slice(0, 500),
            lastFailedAt: new Date(),
          });
          this.logger.warn('Marketplace sync failed for business product ' + productId + ': ' + errorMessage);
          return;
        }
        await this.recordMarketplaceSyncState(request, productId, {
          status: 'pending',
          reason: errorMessage.slice(0, 500),
          lastRetryAt: new Date(),
        });
        await new Promise(resolve => setTimeout(resolve, 300 * (2 ** (attempt - 1))));
      }
    }
  }

  async listWarehouses(request: TenantRequest) {
    const warehouses = tenantModel<any>(request.tenantConnection, 'BusinessWarehouse', WarehouseSchema, 'warehouses');
    return warehouses.find({ archivedAt: null }).sort({ isDefault: -1, name: 1 }).lean().exec();
  }

  async createWarehouse(request: TenantRequest, input: WarehouseDto) {
    const warehouses = tenantModel<any>(request.tenantConnection, 'BusinessWarehouse', WarehouseSchema, 'warehouses');
    await warehouses.init();
    const { latitude, longitude, ...fields } = input;
    const placement = await this.resolveWarehousePlacement(input.provinceCode, input.cityCode);
    const location = this.buildWarehouseLocation(latitude, longitude);
    if (!location) throw new BadRequestException('موقعیت دقیق انبار را روی نقشه انتخاب کنید.');
    try {
      const created = await warehouses.create({
        ...fields,
        ...placement,
        location,
        code: input.code.trim().toUpperCase(),
        isActive: true,
      });
      await this.scheduleMarketplaceRefresh(request);
      return created;
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('کد انبار تکراری است.');
      throw error;
    }
  }

  async updateWarehouse(request: TenantRequest, id: string, input: Partial<WarehouseDto>) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException('انبار پیدا نشد.');
    const warehouses = tenantModel<any>(request.tenantConnection, 'BusinessWarehouse', WarehouseSchema, 'warehouses');
    const warehouse = await warehouses.findOne({ _id: id, archivedAt: null }).exec();
    if (!warehouse) throw new NotFoundException('انبار پیدا نشد.');
    const { latitude, longitude, ...fields } = input;
    const hasPlacementChange = fields.provinceCode !== undefined || fields.cityCode !== undefined ||
      fields.province !== undefined || fields.city !== undefined;
    const placement = hasPlacementChange
      ? await this.resolveWarehousePlacement(fields.provinceCode, fields.cityCode)
      : {};
    if (hasPlacementChange && (latitude === undefined || longitude === undefined)) {
      throw new BadRequestException('پس از تغییر استان یا شهر، موقعیت را دوباره روی نقشه انتخاب کنید.');
    }
    warehouse.set({
      ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
      ...placement,
    });
    if (latitude !== undefined || longitude !== undefined) {
      warehouse.location = latitude == null && longitude == null
        ? undefined
        : this.buildWarehouseLocation(latitude, longitude);
    }
    try {
      const updated = await warehouse.save();
      await this.scheduleMarketplaceRefresh(request);
      return updated;
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('کد انبار تکراری است.');
      throw error;
    }
  }

  private async resolveWarehousePlacement(provinceCode?: string, cityCode?: string) {
    if (!provinceCode || !cityCode) {
      throw new BadRequestException('استان و شهر انبار را از فهرست انتخاب کنید.');
    }
    const [provinces, city] = await Promise.all([
      this.core.listProvinces() as Promise<Array<{ code: string; name: string }>>,
      this.core.getCoreCity(cityCode) as Promise<{ code: string; name: string; provinceCode: string }>,
    ]);
    const province = provinces.find(item => item.code === provinceCode);
    if (!province || city.provinceCode !== provinceCode) {
      throw new BadRequestException('شهر انتخاب‌شده متعلق به استان انتخاب‌شده نیست.');
    }
    return {
      province: province.name,
      provinceCode: province.code,
      city: city.name,
      cityCode: city.code,
    };
  }

  private buildWarehouseLocation(latitude?: number | null, longitude?: number | null) {
    const hasLatitude = latitude !== undefined && latitude !== null;
    const hasLongitude = longitude !== undefined && longitude !== null;
    if (!hasLatitude && !hasLongitude) return undefined;
    if (!hasLatitude || !hasLongitude) {
      throw new BadRequestException('برای ثبت موقعیت، طول و عرض جغرافیایی هر دو الزامی هستند.');
    }
    if (
      !Number.isFinite(latitude) || Number(latitude) < -90 || Number(latitude) > 90 ||
      !Number.isFinite(longitude) || Number(longitude) < -180 || Number(longitude) > 180
    ) {
      throw new BadRequestException('مختصات جغرافیایی انبار معتبر نیست.');
    }
    return { type: 'Point' as const, coordinates: [Number(longitude), Number(latitude)] };
  }

  async archiveWarehouse(request: TenantRequest, id: string) {
    const warehouses = tenantModel<any>(request.tenantConnection, 'BusinessWarehouse', WarehouseSchema, 'warehouses');
    const warehouse = await warehouses.findOne({ _id: id, archivedAt: null }).exec();
    if (!warehouse) throw new NotFoundException('انبار پیدا نشد.');
    if (warehouse.isDefault) throw new ConflictException('انبار پیش‌فرض قابل غیرفعال‌سازی نیست.');
    const balances = tenantModel<any>(request.tenantConnection, 'InventoryBalance', InventoryBalanceSchema, 'inventory_balances');
    const stock = await balances.findOne({ warehouseId: warehouse._id, quantityBase: { $ne: 0 } }).lean().exec();
    if (stock) throw new ConflictException('انبار دارای موجودی است؛ ابتدا موجودی را منتقل کنید.');
    warehouse.isActive = false;
    warehouse.archivedAt = new Date();
    await warehouse.save();
    await this.scheduleMarketplaceRefresh(request);
    return { success: true };
  }

  async listBalances(request: TenantRequest, warehouseId?: string, productId?: string) {
    const balances = tenantModel<any>(request.tenantConnection, 'InventoryBalance', InventoryBalanceSchema, 'inventory_balances');
    const filter = {
      ...(warehouseId && { warehouseId }),
      ...(productId && { productId }),
    };
    const rows = await balances.find(filter).sort({ warehouseId: 1, productId: 1 }).lean().exec();
    return rows.map((row: any) => ({ ...row, reservedQuantityBase: Number(row.reservedQuantityBase ?? 0), availableQuantityBase: this.roundQuantity(Number(row.quantityBase ?? 0) - Number(row.reservedQuantityBase ?? 0)) }));
  }

  async listMovements(request: TenantRequest, productId?: string, warehouseId?: string, page = 1, limit = 50) {
    const movements = tenantModel<any>(request.tenantConnection, 'InventoryMovement', InventoryMovementSchema, 'inventory_movements');
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const filter = {
      ...(productId && { productId }),
      ...(warehouseId && { warehouseId }),
    };
    const [items, total] = await Promise.all([
      movements.find(filter).sort({ createdAt: -1, _id: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean().exec(),
      movements.countDocuments(filter).exec(),
    ]);
    return { items, total, page: safePage, limit: safeLimit };
  }

  async receive(request: TenantRequest, input: InventoryReceiptDto, purchaseInvoiceId?:string) {
    const product = await this.getProduct(request, input.productId);
    await this.getWarehouse(request, input.warehouseId);
    const quantityBase = this.toBaseQuantity(product, input.quantity, input.unitCode);
    const factor = quantityBase / input.quantity;
    const unitCostBase = factor > 0 ? Math.round(input.unitCostMinor / factor) : input.unitCostMinor;
    return this.postMovement(request, {
      productId: input.productId,
      warehouseId: input.warehouseId,
      type: 'receipt',
      quantityDeltaBase: quantityBase,
      unitCostMinor: unitCostBase,
      idempotencyKey: input.idempotencyKey,
      referenceType:purchaseInvoiceId?'purchase_invoice':undefined,
      referenceId:purchaseInvoiceId,
      reason: input.reason,
      actorId: request.actor.id,
    });
  }

  async adjust(request: TenantRequest, input: InventoryAdjustmentDto) {
    const product = await this.getProduct(request, input.productId);
    await this.getWarehouse(request, input.warehouseId);
    const quantityBase = this.toBaseQuantity(product, Math.abs(input.quantityDelta), input.unitCode) * Math.sign(input.quantityDelta);
    if (!quantityBase) throw new BadRequestException('مقدار اصلاح موجودی نمی‌تواند صفر باشد.');
    const balance=await request.tenantConnection.db!.collection<any>('inventory_balances').findOne({
      productId:new Types.ObjectId(input.productId),warehouseId:new Types.ObjectId(input.warehouseId)});
    const factor=Math.abs(quantityBase/input.quantityDelta);
    const cost=quantityBase>0&&input.unitCostMinor?Math.round(input.unitCostMinor/factor):Number(balance?.averageCostMinor||0);
    return this.postMovement(request, {
      productId: input.productId,
      warehouseId: input.warehouseId,
      type: 'adjustment',
      quantityDeltaBase: quantityBase,
      unitCostMinor: cost,
      idempotencyKey: input.idempotencyKey,
      reason: input.reason,
      actorId: request.actor.id,
    });
  }

  async transfer(request: TenantRequest, input: InventoryTransferDto) {
    if (input.fromWarehouseId === input.toWarehouseId) throw new BadRequestException('انبار مبدأ و مقصد باید متفاوت باشند.');
    const product = await this.getProduct(request, input.productId);
    await this.getWarehouse(request, input.fromWarehouseId);
    await this.getWarehouse(request, input.toWarehouseId);
    const quantityBase = this.toBaseQuantity(product, input.quantity, input.unitCode);
    const transferId = input.idempotencyKey;
    const source = await this.postMovement(request, {
      productId: input.productId,
      warehouseId: input.fromWarehouseId,
      type: 'transfer_out',
      quantityDeltaBase: -quantityBase,
      unitCostMinor: 0,
      idempotencyKey: transferId + ':out',
      referenceType: 'warehouse_transfer',
      referenceId: transferId,
      reason: input.reason,
      actorId: request.actor.id,
    });
    const destination = await this.postMovement(request, {
      productId: input.productId,
      warehouseId: input.toWarehouseId,
      type: 'transfer_in',
      quantityDeltaBase: quantityBase,
      unitCostMinor: Number(source.unitCostMinor ?? 0),
      idempotencyKey: transferId + ':in',
      referenceType: 'warehouse_transfer',
      referenceId: transferId,
      reason: input.reason,
      actorId: request.actor.id,
    });
    return { transferId, source, destination };
  }

  async postMovement(
    request:TenantRequest,input:Parameters<InventoryService['applyMovement']>[1]
  ){
    const financial=['opening','adjustment'].includes(input.type)||(input.type==='receipt'&&input.referenceType!=='purchase_invoice');
    if(financial){
      await this.accounting.assertLocalPosting(request);
      if(input.quantityDeltaBase>0&&input.unitCostMinor<=0)
        throw new BadRequestException('برای افزایش موجودی بهای واحد معتبر لازم است.');
      if(input.quantityDeltaBase<0){
        const db=request.tenantConnection.db!;
        const balance=await db.collection<any>('inventory_balances').findOne({
          productId:new Types.ObjectId(input.productId),warehouseId:new Types.ObjectId(input.warehouseId)});
        if(Number(balance?.averageCostMinor||0)<=0)throw new ConflictException('بهای موجودی برای ثبت مالی مشخص نیست.');
      }
    }
    const movement=await this.applyMovement(request,input);
    if(financial&&movement&&(String(movement.productId)!==input.productId||String(movement.warehouseId)!==input.warehouseId||
      movement.type!==input.type||Number(movement.quantityDeltaBase)!==this.roundQuantity(input.quantityDeltaBase)))
      throw new ConflictException('شناسه عملیات با اطلاعات دیگری ثبت شده است.');
    if(financial&&movement)await this.postInventoryJournal(request,movement);
    return movement;
  }

  async retryFinancePosting(request:TenantRequest,id:string){
    if(!isObjectIdOrHexString(id))throw new BadRequestException('شناسه گردش معتبر نیست.');
    const movement=await request.tenantConnection.db!.collection<any>('inventory_movements').findOne({_id:new Types.ObjectId(id)});
    if(!movement)throw new NotFoundException('گردش پیدا نشد.');
    return this.postInventoryJournal(request,movement);
  }
  async postInventoryJournal(request:TenantRequest,movement:any){
    if(!movement.financialPostingRequired)throw new ConflictException('این گردش برای ثبت مالی خودکار علامت‌گذاری نشده است.');
    if(movement.status!=='applied')throw new ConflictException('گردش هنوز نهایی نشده است.');
    const delta=Number(movement.quantityDeltaBase),value=Math.round(Math.abs(delta)*Number(movement.unitCostMinor));
    if(!Number.isSafeInteger(value)||value<=0)throw new ConflictException('بهای گردش برای ثبت مالی معتبر نیست.');
    const receipt=movement.type==='receipt'||movement.type==='opening';
    const contra=receipt?'2150':'5302',name=receipt?'کالای دریافت‌شده در انتظار صورتحساب':'کسری و اضافات موجودی';
    const chart=request.tenantConnection.db!.collection<any>('chart_of_accounts');
    for(const a of [{code:'1300',name:'موجودی کالا',type:'asset'},
      {code:contra,name,type:receipt?'liability':'expense'}]){
      await chart.updateOne({code:a.code},{$setOnInsert:{...a,isSystem:true,isActive:true,createdAt:new Date()}},{upsert:true});
      const actual=await chart.findOne({code:a.code});
      if(!actual||actual.type!==a.type||!actual.isActive||!actual.isSystem)
        throw new ConflictException('سرفصل کنترل موجودی نیازمند بررسی است.');
    }
    return this.accounting.insertBalancedJournal(request,{sourceType:'inventory_movement',sourceId:String(movement._id),
      sourceEvent:'posted',description:String(movement.reason||'گردش موجودی'),currencyCode:'IRR',
      effectiveAt:new Date(movement.createdAt),localFiscalControl:true,lines:[
        {accountCode:'1300',accountName:'موجودی کالا',debitMinor:delta>0?value:0,creditMinor:delta<0?value:0},
        {accountCode:contra,accountName:name,debitMinor:delta<0?value:0,creditMinor:delta>0?value:0}
      ]});
  }

  private async applyMovement(
    request: TenantRequest,
    input: {
      productId: string;
      warehouseId: string;
      type: 'opening' | 'receipt' | 'adjustment' | 'sale' | 'return' | 'transfer_in' | 'transfer_out' | 'reversal' | 'reserve' | 'release';
      quantityDeltaBase: number;
      reservedDeltaBase?: number;
      reservationKey?: string;
      unitCostMinor: number;
      idempotencyKey: string;
      referenceType?: string;
      referenceId?: string;
      reason?: string;
      actorId: string;
      localOnly?: boolean;
      expectedVersion?: number;
    },
  ) {
    const balances = tenantModel<any>(request.tenantConnection, 'InventoryBalance', InventoryBalanceSchema, 'inventory_balances');
    const movements = tenantModel<any>(request.tenantConnection, 'InventoryMovement', InventoryMovementSchema, 'inventory_movements');
    await movements.init();

    const reservedDelta = this.roundQuantity(Number(input.reservedDeltaBase ?? 0));
    if (reservedDelta !== 0 && !input.reservationKey?.trim()) throw new BadRequestException('برای تغییر موجودی رزروشده، شناسه رزرو الزامی است.');
    if (input.reservationKey && input.reservationKey.length > 180) throw new BadRequestException('شناسه رزرو معتبر نیست.');
    const existing = await movements.findOne({ idempotencyKey: input.idempotencyKey }).exec();
    if (existing?.status === 'applied') {
      if (!input.localOnly) this.scheduleProductMarketplaceSync(request, input.productId);
      return existing;
    }
    const balance = await balances.findOneAndUpdate(
      { productId: input.productId, warehouseId: input.warehouseId },
      { $setOnInsert: { productId: input.productId, warehouseId: input.warehouseId, quantityBase: 0, reservedQuantityBase: 0, reservationKeys: [], averageCostMinor: 0, version: 0 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).exec();

    const lockToken = randomUUID();
    const now = new Date();
    const locked = await balances.findOneAndUpdate(
      {
        _id: balance._id,
        $or: [
          { lockExpiresAt: { $exists: false } },
          { lockExpiresAt: null },
          { lockExpiresAt: { $lt: now } },
        ],
      },
      { $set: { lockToken, lockExpiresAt: new Date(now.getTime() + 20_000) } },
      { new: true },
    ).exec();
    if (!locked) throw new ConflictException('عملیات موجودی دیگری در حال انجام است؛ دوباره تلاش کنید.');

    try {
      await this.reconcilePending(locked, movements, balances, lockToken);
      const current = await balances.findById(locked._id).exec();
      if (!current) throw new ConflictException('مانده انبار پیدا نشد.');

      const retry = await movements.findOne({ idempotencyKey: input.idempotencyKey }).exec();
      if (retry?.status === 'applied') {
        if (!input.localOnly) this.scheduleProductMarketplaceSync(request, input.productId);
        return retry;
      }
      if (retry?.status === 'pending') {
        await this.applyPending(retry, current, balances, movements, lockToken);
        const applied = await movements.findById(retry._id).lean().exec();
        if (!input.localOnly) this.scheduleProductMarketplaceSync(request, input.productId);
        return applied;
      }

      if (input.expectedVersion !== undefined && Number(current.version) !== input.expectedVersion) throw new ConflictException('موجودی تغییر کرده است؛ قلم را دوباره شمارش کنید.');
      const delta = this.roundQuantity(input.quantityDeltaBase);
      const nextQuantity = this.roundQuantity(Number(current.quantityBase) + delta);
      const currentReserved = this.roundQuantity(Number(current.reservedQuantityBase ?? 0));
      const nextReserved = this.roundQuantity(currentReserved + reservedDelta);
      const reservationKeys = (current.reservationKeys ?? []) as string[];
      if (nextQuantity < -0.000001 || nextReserved < -0.000001 || nextReserved - nextQuantity > 0.000001) throw new ConflictException('موجودی فیزیکی یا رزروشده کافی نیست.');
      if (delta < 0 && reservedDelta === 0 && nextQuantity - currentReserved < -0.000001) throw new ConflictException('این مقدار از موجودی قبلاً برای سفارش دیگری رزرو شده است.');
      if (reservedDelta > 0 && nextQuantity - currentReserved < reservedDelta - 0.000001) throw new ConflictException('موجودی قابل رزرو کافی نیست.');
      if (reservedDelta < 0 && input.reservationKey && !reservationKeys.includes(input.reservationKey)) throw new ConflictException('رزرو موردنظر فعال نیست یا قبلاً آزاد/مصرف شده است.');
      if (reservedDelta > 0 && input.reservationKey && reservationKeys.includes(input.reservationKey)) throw new ConflictException('این قلم قبلاً رزرو شده است.');

      const currentQuantity = Math.max(0, Number(current.quantityBase));
      let averageCostMinor = Number(current.averageCostMinor ?? 0);
      if(input.type==='sale'&&delta<0&&averageCostMinor<=0)
        throw new ConflictException('پیش از فروش، بهای موجودی کالا را مشخص کنید.');
      if (delta > 0 && input.unitCostMinor > 0) {
        averageCostMinor = Math.round(
          ((currentQuantity * averageCostMinor) + (delta * input.unitCostMinor)) / Math.max(nextQuantity, 0.000001),
        );
      }

      const movement = await movements.create({
        financialPostingRequired:['opening','adjustment'].includes(input.type)||(input.type==='receipt'&&input.referenceType!=='purchase_invoice'),
        productId: input.productId,
        warehouseId: input.warehouseId,
        type: input.type,
        quantityDeltaBase: delta,
        reservedDeltaBase: reservedDelta,
        reservationKey: input.reservationKey,
        unitCostMinor: input.unitCostMinor || averageCostMinor,
        idempotencyKey: input.idempotencyKey,
        beforeVersion: Number(current.version),
        afterVersion: Number(current.version) + 1,
        status: 'pending',
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        actorId: input.actorId,
        reason: input.reason,
      });
      await this.applyPending(movement, current, balances, movements, lockToken, averageCostMinor);
      const applied = await movements.findById(movement._id).lean().exec();
      if (!input.localOnly) this.scheduleProductMarketplaceSync(request, input.productId);
      return applied;
    } catch (error) {
      if (this.isDuplicateKey(error)) {
        const duplicate = await movements.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
        if (duplicate?.status === 'applied') {
          if (!input.localOnly) this.scheduleProductMarketplaceSync(request, input.productId);
          return duplicate;
        }
      }
      throw error;
    } finally {
      await balances.updateOne({ _id: balance._id, lockToken }, { $unset: { lockToken: 1, lockExpiresAt: 1 } });
    }
  }

  private async reconcilePending(balance: any, movements: any, balances: any, lockToken: string) {
    const pending = await movements.find({
      productId: balance.productId,
      warehouseId: balance.warehouseId,
      status: 'pending',
    }).sort({ beforeVersion: 1, createdAt: 1 }).exec();
    for (const movement of pending) {
      const current = await balances.findById(balance._id).exec();
      if (!current) throw new ConflictException('مانده انبار پیدا نشد.');
      if (Number(current.version) >= Number(movement.afterVersion)) {
        movement.status = 'applied';
        await movement.save();
      } else if (Number(current.version) === Number(movement.beforeVersion)) {
        await this.applyPending(movement, current, balances, movements, lockToken);
      } else {
        throw new ConflictException('توالی گردش موجودی نیازمند بررسی و تطبیق است.');
      }
    }
  }

  private async applyPending(
    movement: any,
    current: any,
    balances: any,
    movements: any,
    lockToken: string,
    knownAverageCost?: number,
  ) {
    const delta = Number(movement.quantityDeltaBase);
    const reservedDelta = Number(movement.reservedDeltaBase ?? 0);
    const currentReserved = this.roundQuantity(Number(current.reservedQuantityBase ?? 0));
    const nextQuantity = this.roundQuantity(Number(current.quantityBase) + delta);
    const nextReserved = this.roundQuantity(currentReserved + reservedDelta);
    const reservationKeys = (current.reservationKeys ?? []) as string[];
    if (nextQuantity < -0.000001 || nextReserved < -0.000001 || nextReserved - nextQuantity > 0.000001) throw new ConflictException('موجودی فیزیکی یا رزروشده کافی نیست.');
    if (delta < 0 && reservedDelta === 0 && nextQuantity - currentReserved < -0.000001) throw new ConflictException('موجودی قابل فروش کافی نیست؛ بخشی از کالا رزرو شده است.');
    if (reservedDelta > 0 && nextQuantity - currentReserved < reservedDelta - 0.000001) throw new ConflictException('موجودی قابل رزرو کافی نیست.');
    if (reservedDelta < 0 && movement.reservationKey && !reservationKeys.includes(movement.reservationKey)) {
      const alreadyApplied = Number(current.version) >= Number(movement.afterVersion);
      if (!alreadyApplied) throw new ConflictException('شناسه رزرو در مانده انبار پیدا نشد.');
    }
    let averageCostMinor = knownAverageCost ?? Number(current.averageCostMinor ?? 0);
    if (delta > 0 && Number(movement.unitCostMinor) > 0 && knownAverageCost === undefined) {
      averageCostMinor = Math.round(
        ((Math.max(0, Number(current.quantityBase)) * averageCostMinor) + (delta * Number(movement.unitCostMinor))) /
        Math.max(nextQuantity, 0.000001),
      );
    }
    const balanceUpdate: any = { $set: { quantityBase: nextQuantity, reservedQuantityBase: nextReserved, averageCostMinor, version: movement.afterVersion } };
    if (movement.reservationKey && reservedDelta > 0) balanceUpdate.$addToSet = { reservationKeys: movement.reservationKey };
    if (movement.reservationKey && reservedDelta < 0) balanceUpdate.$pull = { reservationKeys: movement.reservationKey };
    const result = await balances.updateOne(
      { _id: current._id, version: movement.beforeVersion, lockToken },
      balanceUpdate,
    );
    if (result.modifiedCount !== 1) {
      const latest = await balances.findById(current._id).lean().exec();
      if (latest && Number(latest.version) >= Number(movement.afterVersion)) {
        movement.status = 'applied';
        await movement.save();
        return;
      }
      throw new ConflictException('تغییر موجودی هم‌زمان انجام شده است؛ دوباره تلاش کنید.');
    }
    movement.status = 'applied';
    await movement.save();
  }

  private async getProduct(request: TenantRequest, id: string) {
    const products = tenantModel<any>(request.tenantConnection, 'BusinessProduct', BusinessProductSchema, 'business_products');
    const product = await products.findOne({ _id: id, isActive: true, archivedAt: null }).lean().exec();
    if (!product) throw new NotFoundException('محصول فعال پیدا نشد.');
    return product;
  }

  private async getWarehouse(request: TenantRequest, id: string) {
    const warehouses = tenantModel<any>(request.tenantConnection, 'BusinessWarehouse', WarehouseSchema, 'warehouses');
    const warehouse = await warehouses.findOne({ _id: id, isActive: true, archivedAt: null }).lean().exec();
    if (!warehouse) throw new NotFoundException('انبار فعال پیدا نشد.');
    return warehouse;
  }

  async reserveMarketplaceOrder(request: TenantRequest, invoice: any) {
    const orderId = String(invoice?.marketplaceSource?.orderId ?? '');
    if (invoice?.marketplaceSource?.provider !== 'dehaat' || !/^[a-f0-9]{64}$/i.test(orderId)) {
      throw new BadRequestException('شناسه سفارش بازارگاه برای رزرو موجودی معتبر نیست.');
    }
    const invoices = request.tenantConnection.collection<any>('invoices');
    const current = await invoices.findOne({ _id: invoice._id });
    const status = String(current?.marketplaceSource?.inventoryReservationStatus ?? '');
    if (status === 'reserved' || status === 'consumed') return { status, orderId };
    if (status === 'failed' || status === 'released') {
      throw new ConflictException('رزرو موجودی این سفارش قبلاً ناموفق یا آزاد شده است؛ سفارش باید مجدداً بررسی شود.');
    }
    await invoices.updateOne(
      { _id: invoice._id, 'marketplaceSource.provider': 'dehaat' },
      { $set: {
        'marketplaceSource.inventoryReservationId': orderId,
        'marketplaceSource.inventoryReservationStatus': 'reserving',
        'marketplaceSource.inventoryReservationStartedAt': new Date(),
      } },
    );

    const completed: Array<{ productId: string; warehouseId: string; quantityBase: number; reservationKey: string; itemId: string }> = [];
    try {
      for (const item of invoice.items ?? []) {
        const productId = String(item.productId ?? '');
        const warehouseId = String(item.warehouseId ?? invoice.warehouseId ?? '');
        const itemId = String(item._id ?? '');
        const quantityBase = this.roundQuantity(Number(item.baseQuantity));
        if (!isObjectIdOrHexString(productId) || !isObjectIdOrHexString(warehouseId) ||
            !/^[a-f0-9]{24}$/i.test(itemId) || !Number.isFinite(quantityBase) || quantityBase <= 0) {
          throw new BadRequestException('یکی از اقلام سفارش برای رزرو موجودی معتبر نیست.');
        }
        const reservationKey = 'dehaat:' + orderId + ':' + itemId;
        await this.postMovement(request, {
          productId,
          warehouseId,
          type: 'reserve',
          quantityDeltaBase: 0,
          reservedDeltaBase: quantityBase,
          reservationKey,
          unitCostMinor: 0,
          idempotencyKey: 'dehaat-reserve:' + orderId + ':' + itemId,
          referenceType: 'marketplace_order',
          referenceId: orderId,
          reason: 'رزرو موجودی سفارش دهات',
          actorId: String(request.actor?.id || 'system:dehaat'),
        });
        completed.push({ productId, warehouseId, quantityBase, reservationKey, itemId });
      }
      await invoices.updateOne(
        { _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': 'reserving' },
        { $set: {
          'marketplaceSource.inventoryReservationStatus': 'reserved',
          'marketplaceSource.inventoryReservedAt': new Date(),
        } },
      );
      return { status: 'reserved', orderId, itemCount: completed.length };
    } catch (error) {
      for (const item of completed) {
        try {
          await this.postMovement(request, {
            productId: item.productId,
            warehouseId: item.warehouseId,
            type: 'release',
            quantityDeltaBase: 0,
            reservedDeltaBase: -item.quantityBase,
            reservationKey: item.reservationKey,
            unitCostMinor: 0,
            idempotencyKey: 'dehaat-reserve-rollback:' + orderId + ':' + item.itemId,
            referenceType: 'marketplace_order',
            referenceId: orderId,
            reason: 'آزادسازی رزرو ناقص سفارش دهات',
            actorId: String(request.actor?.id || 'system:dehaat'),
          });
        } catch (releaseError) {
          this.logger.error('Failed to release partial marketplace reservation for order ' + orderId + ': ' +
            (releaseError instanceof Error ? releaseError.message : 'Unknown error'));
        }
      }
      await invoices.updateOne(
        { _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': 'reserving' },
        { $set: {
          'marketplaceSource.inventoryReservationStatus': 'failed',
          'marketplaceSource.inventoryReservationFailedAt': new Date(),
          'marketplaceSource.inventoryReservationError': (error instanceof Error ? error.message : 'Unknown error').slice(0, 500),
        } },
      );
      throw error;
    }
  }

  async consumeMarketplaceOrder(request: TenantRequest, invoice: any) {
    const orderId = String(invoice?.marketplaceSource?.orderId ?? '');
    if (invoice?.marketplaceSource?.provider !== 'dehaat' || !/^[a-f0-9]{64}$/i.test(orderId)) {
      throw new BadRequestException('شناسه سفارش بازارگاه برای مصرف موجودی معتبر نیست.');
    }
    const invoices = request.tenantConnection.collection<any>('invoices');
    const current = await invoices.findOne({ _id: invoice._id });
    const status = String(current?.marketplaceSource?.inventoryReservationStatus ?? '');
    if (status === 'consumed') return [];
    if (status !== 'reserved') throw new ConflictException('پیش از تحویل سفارش، رزرو معتبر موجودی الزامی است.');

    const movements: any[] = [];
    for (const item of invoice.items ?? []) {
      const productId = String(item.productId ?? '');
      const warehouseId = String(item.warehouseId ?? invoice.warehouseId ?? '');
      const itemId = String(item._id ?? '');
      const quantityBase = this.roundQuantity(Number(item.baseQuantity));
      const reservationKey = 'dehaat:' + orderId + ':' + itemId;
      const movement = await this.postMovement(request, {
        productId,
        warehouseId,
        type: 'sale',
        quantityDeltaBase: -quantityBase,
        reservedDeltaBase: -quantityBase,
        reservationKey,
        unitCostMinor: 0,
        idempotencyKey: 'dehaat-consume:' + orderId + ':' + itemId,
        referenceType: 'marketplace_order',
        referenceId: orderId,
        reason: 'تحویل سفارش دهات به راننده و خروج از انبار',
        actorId: String(request.actor?.id || 'system:dehaat'),
      });
      movements.push(movement);
    }
    await invoices.updateOne(
      { _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': 'reserved' },
      { $set: {
        'marketplaceSource.inventoryReservationStatus': 'consumed',
        'marketplaceSource.inventoryConsumedAt': new Date(),
      } },
    );
    return movements;
  }

  async releaseMarketplaceOrder(request: TenantRequest, invoice: any) {
    const orderId = String(invoice?.marketplaceSource?.orderId ?? '');
    if (invoice?.marketplaceSource?.provider !== 'dehaat' || !/^[a-f0-9]{64}$/i.test(orderId)) {
      throw new BadRequestException('شناسه سفارش بازارگاه برای آزادسازی موجودی معتبر نیست.');
    }
    const invoices = request.tenantConnection.collection<any>('invoices');
    const current = await invoices.findOne({ _id: invoice._id });
    const status = String(current?.marketplaceSource?.inventoryReservationStatus ?? '');
    if (status === 'released') return { status, orderId };
    if (status === 'consumed') throw new ConflictException('موجودی سفارش تحویل‌شده قابل آزادسازی نیست.');
    if (!['reserved', 'reserving', 'failed'].includes(status)) return { status: status || 'not_reserved', orderId };
    const balances = tenantModel<any>(request.tenantConnection, 'InventoryBalance', InventoryBalanceSchema, 'inventory_balances');
    for (const item of invoice.items ?? []) {
      const productId = String(item.productId ?? '');
      const warehouseId = String(item.warehouseId ?? invoice.warehouseId ?? '');
      const itemId = String(item._id ?? '');
      const quantityBase = this.roundQuantity(Number(item.baseQuantity));
      const reservationKey = 'dehaat:' + orderId + ':' + itemId;
      const activeReservation = await balances.exists({ productId: new Types.ObjectId(productId), warehouseId: new Types.ObjectId(warehouseId), reservationKeys: reservationKey }).exec();
      if (!activeReservation) continue;
      await this.postMovement(request, {
        productId,
        warehouseId,
        type: 'release',
        quantityDeltaBase: 0,
        reservedDeltaBase: -quantityBase,
        reservationKey,
        unitCostMinor: 0,
        idempotencyKey: 'dehaat-release:' + orderId + ':' + itemId,
        referenceType: 'marketplace_order',
        referenceId: orderId,
        reason: 'آزادسازی موجودی سفارش لغوشده دهات',
        actorId: String(request.actor?.id || 'system:dehaat'),
      });
    }
    await invoices.updateOne(
      { _id: invoice._id, 'marketplaceSource.inventoryReservationStatus': { $in: ['reserved', 'reserving', 'failed'] } },
      { $set: {
        'marketplaceSource.inventoryReservationStatus': 'released',
        'marketplaceSource.inventoryReleasedAt': new Date(),
      } },
    );
    return { status: 'released', orderId };
  }

  toBaseQuantity(product: any, quantity: number, unitCode: string): number {
    if (!Number.isFinite(quantity) || quantity <= 0) throw new BadRequestException('مقدار کالا باید بیشتر از صفر باشد.');
    if (unitCode === product.baseUnitCode) return this.roundQuantity(quantity);
    if (unitCode === product.secondaryUnitCode && product.secondaryToBaseNumerator && product.secondaryToBaseDenominator) {
      return this.roundQuantity(quantity * Number(product.secondaryToBaseNumerator) / Number(product.secondaryToBaseDenominator));
    }
    throw new BadRequestException('واحد انتخاب‌شده برای این محصول تعریف نشده است.');
  }

  private roundQuantity(value: number) {
    return Math.round(value * 1_000_000) / 1_000_000;
  }

  private isDuplicateKey(error: unknown) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
  }
}
