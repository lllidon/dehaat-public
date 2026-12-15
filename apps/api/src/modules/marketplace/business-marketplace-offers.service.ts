import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Types } from 'mongoose';
import { CoreIntegrationService } from '../core-integration/core-integration.service';
import { TenantConnectionManager } from '../tenancy/services/tenant-connection.manager';
import { TenantDatabaseDescriptor } from '../tenancy/interfaces/tenant-database-descriptor.interface';

type BusinessOffer = {
  id: string;
  offerId: string;
  sellerType: 'business';
  sellerId: string;
  sellerName: string;
  sellerCode: string;
  organizationType: string;
  productId: string;
  productName: string;
  productSku: string;
  imageUrl?: string;
  priceAmount: number;
  currencyCode: string;
  unitCode: string;
  secondaryUnitCode?: string;
  secondaryToBaseNumerator?: number;
  secondaryToBaseDenominator?: number;
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  location?: {
    warehouseName?: string;
    address?: string;
    city?: string;
    province?: string;
    latitude?: number;
    longitude?: number;
  };
};

@Injectable()
export class BusinessMarketplaceOffersService {
  private readonly logger = new Logger(BusinessMarketplaceOffersService.name);
  private readonly cache = new Map<string, { expiresAt: number; value: { items: BusinessOffer[]; checkedBusinessCount: number; failedBusinessCount: number; warnings: string[] } }>();

  constructor(
    private readonly core: CoreIntegrationService,
    private readonly connections: TenantConnectionManager,
  ) {}

  async listForCoreProduct(coreProductId: string) {
    if (!Types.ObjectId.isValid(coreProductId)) {
      throw new BadRequestException('شناسه محصول مرجع برای جستجوی عرضه معتبر نیست.');
    }
    const cached = this.cache.get(coreProductId);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const tenants: TenantDatabaseDescriptor[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 100; page += 1) {
      const result = await this.core.listActiveBusinessTenants(cursor, 500);
      tenants.push(...result.items);
      cursor = result.nextCursor ?? undefined;
      if (!cursor) break;
    }
    if (cursor) {
      throw new ServiceUnavailableException('فهرست کسب‌وکارهای فعال بیش از حد مجاز صفحه‌بندی دارد.');
    }

    const items: BusinessOffer[] = [];
    let failedBusinessCount = 0;
    const concurrency = 10;
    for (let index = 0; index < tenants.length; index += concurrency) {
      const batch = tenants.slice(index, index + concurrency);
      const results = await Promise.all(batch.map(tenant => this.readTenantOffers(tenant, coreProductId)));
      for (const result of results) {
        if (result.failed) failedBusinessCount += 1;
        if (result.items.length) items.push(...result.items);
      }
    }

    items.sort((left, right) =>
      left.priceAmount - right.priceAmount ||
      right.availableQuantity - left.availableQuantity ||
      left.sellerName.localeCompare(right.sellerName, 'fa'),
    );
    const value = { items, checkedBusinessCount: tenants.length, failedBusinessCount, warnings: failedBusinessCount ? ['برخی از پایگاه‌های کسب‌وکار هنگام دریافت قیمت و موجودی در دسترس نبودند.'] : [] };
    this.cache.set(coreProductId, { expiresAt: Date.now() + 5000, value });
    return value;
  }

  private async readTenantOffers(tenant: TenantDatabaseDescriptor, coreProductId: string): Promise<{ items: BusinessOffer[]; failed: boolean }> {
    try {
      const connection = await this.connections.getTenantConnection(tenant);
      if (!connection.db) return { items: [], failed: true };
      const database = connection.db;
      const products = await database.collection('business_products').find({
        coreProductId,
        isActive: { $ne: false },
        archivedAt: null,
      }).toArray();
      if (!products.length) return { items: [], failed: false };

      const now = Date.now();
      const offers: BusinessOffer[] = [];
      for (const product of products) {
        const currencyCode = String(product.currencyCode ?? 'IRR').toUpperCase();
        if (currencyCode !== 'IRR') continue;
        const retailPrice = (Array.isArray(product.prices) ? product.prices : [])
          .filter((price: any) =>
            price.tierCode === 'retail' &&
            !price.customerId &&
            !price.warehouseId &&
            Number(price.minQuantity ?? 0) <= 1 &&
            (price.maxQuantity == null || Number(price.maxQuantity) >= 1) &&
            (!price.effectiveFrom || new Date(price.effectiveFrom).getTime() <= now) &&
            (!price.effectiveTo || new Date(price.effectiveTo).getTime() > now),
          )
          .sort((left: any, right: any) =>
            Number(right.priority ?? 0) - Number(left.priority ?? 0) ||
            Number(right.minQuantity ?? 0) - Number(left.minQuantity ?? 0),
          )[0];
        const priceAmount = Number(retailPrice?.amountMinor);
        if (!Number.isSafeInteger(priceAmount) || priceAmount <= 0) continue;

        const productObjectId = product._id instanceof Types.ObjectId
          ? product._id
          : new Types.ObjectId(String(product._id));
        const [balances, warehouses] = await Promise.all([
          database.collection('inventory_balances').find({ productId: productObjectId })
            .project({ warehouseId: 1, quantityBase: 1, reservedQuantityBase: 1 }).toArray(),
          database.collection('warehouses').find({ isActive: { $ne: false }, archivedAt: null }).toArray(),
        ]);
        const warehouseById = new Map(warehouses.map(warehouse => [String(warehouse._id), warehouse]));
        const stockByWarehouse = new Map<string, { physical: number; reserved: number; available: number }>();
        for (const balance of balances) {
          const warehouseId = String(balance.warehouseId);
          if (!warehouseById.has(warehouseId)) continue;
          const previous = stockByWarehouse.get(warehouseId) ?? { physical: 0, reserved: 0, available: 0 };
          const physical = Math.max(0, Number(balance.quantityBase ?? 0));
          const reserved = Math.max(0, Number(balance.reservedQuantityBase ?? 0));
          previous.physical += physical;
          previous.reserved += reserved;
          previous.available += Math.max(0, physical - reserved);
          stockByWarehouse.set(warehouseId, previous);
        }
        const selectedStockEntry = [...stockByWarehouse.entries()]
          .sort((left, right) => right[1].available - left[1].available)[0];
        if (!selectedStockEntry || selectedStockEntry[1].available <= 0) continue;
        // A public offer is tied to one pickup warehouse. Keep its stock and
        // displayed location aligned instead of summing stock from other sites.
        const selectedWarehouseId = selectedStockEntry[0];
        const physicalQuantity = selectedStockEntry[1].physical;
        const reservedQuantity = selectedStockEntry[1].reserved;
        const availableQuantity = selectedStockEntry[1].available;
        const warehouse: any = warehouseById.get(selectedWarehouseId) ?? null;
        const coordinates = warehouse?.location?.coordinates;
        const location = warehouse ? {
          ...(warehouse.name ? { warehouseName: String(warehouse.name) } : {}),
          ...(warehouse.address ? { address: String(warehouse.address) } : {}),
          ...(warehouse.city ? { city: String(warehouse.city) } : {}),
          ...(warehouse.province ? { province: String(warehouse.province) } : {}),
          ...(Array.isArray(coordinates) && coordinates.length === 2 &&
            Number.isFinite(Number(coordinates[0])) && Number.isFinite(Number(coordinates[1]))
            ? { longitude: Number(coordinates[0]), latitude: Number(coordinates[1]) } : {}),
        } : undefined;
        const business = tenant.business;
        if (!business?.name || business.organizationType === 'logistics_provider') continue;
        const offerId = String(product._id);
        offers.push({
          id: 'business:' + tenant.businessId + ':' + offerId,
          offerId,
          sellerType: 'business',
          sellerId: tenant.businessId,
          sellerName: String(business.name),
          sellerCode: String(business.code ?? tenant.businessCode ?? ''),
          organizationType: String(business.organizationType ?? ''),
          productId: coreProductId,
          productName: String(product.name ?? product.title ?? ''),
          productSku: String(product.coreSku ?? product.sku ?? ''),
          ...(product.thumbnailUrl || product.imageUrl ? { imageUrl: String(product.thumbnailUrl || product.imageUrl) } : {}),
          priceAmount,
          currencyCode,
          unitCode: String(product.baseUnitCode ?? ''),
          ...(product.secondaryUnitCode ? { secondaryUnitCode: String(product.secondaryUnitCode) } : {}),
          ...(product.secondaryToBaseNumerator ? { secondaryToBaseNumerator: Number(product.secondaryToBaseNumerator) } : {}),
          ...(product.secondaryToBaseDenominator ? { secondaryToBaseDenominator: Number(product.secondaryToBaseDenominator) } : {}),
          physicalQuantity,
          reservedQuantity,
          availableQuantity,
          ...(location ? { location } : {}),
        });
      }
      return { items: offers, failed: false };
    } catch (error) {
      this.logger.warn(
        'Marketplace offer lookup failed for business ' + tenant.businessId + ': ' +
        (error instanceof Error ? error.message : 'Unknown error'),
      );
      return { items: [], failed: true };
    }
  }
}
