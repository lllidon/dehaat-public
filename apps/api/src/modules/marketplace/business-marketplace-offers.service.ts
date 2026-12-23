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
  qualityStocks: Array<{
    qualityCode: string;
    qualityLabel: string;
    physicalQuantity: number;
    reservedQuantity: number;
    availableQuantity: number;
  }>;
  availableByQuality: Record<string, number>;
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
  private catalogCache: { expiresAt: number; value: { items: BusinessOffer[]; checkedBusinessCount: number; failedBusinessCount: number; warnings: string[] } } | null = null;

  constructor(
    private readonly core: CoreIntegrationService,
    private readonly connections: TenantConnectionManager,
  ) {}

  async listForCatalog() {
    if (this.catalogCache && this.catalogCache.expiresAt > Date.now()) return this.catalogCache.value;

    const coreProducts: any[] = [];
    let page = 1;
    let pages = 1;
    while (page <= pages && page <= 50) {
      const result = await this.core.listCoreCatalog('products', page, 100) as any;
      if (!Array.isArray(result?.items)) {
        throw new ServiceUnavailableException('فهرست محصولات مرجع برای جستجوی بازارگاه معتبر نیست.');
      }
      coreProducts.push(...result.items);
      pages = Math.max(1, Number(result.pages) || 1);
      page += 1;
    }
    if (page <= pages) {
      throw new ServiceUnavailableException('فهرست محصولات مرجع بیش از حد مجاز صفحه‌بندی دارد.');
    }

    const coreProductById = new Map<string, any>(
      coreProducts
        .filter(product => /^[a-f\d]{24}$/i.test(String(product?._id ?? '')))
        .map(product => [String(product._id), product] as [string, any]),
    );
    if (!coreProductById.size) {
      const empty = { items: [], checkedBusinessCount: 0, failedBusinessCount: 0, warnings: [] as string[] };
      this.catalogCache = { expiresAt: Date.now() + 5000, value: empty };
      return empty;
    }

    const tenants: TenantDatabaseDescriptor[] = [];
    let cursor: string | undefined;
    for (let index = 0; index < 100; index += 1) {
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
      const results = await Promise.all(batch.map(tenant =>
        this.readTenantCatalogOffers(tenant, coreProductById),
      ));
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
    const value = {
      items,
      checkedBusinessCount: tenants.length,
      failedBusinessCount,
      warnings: failedBusinessCount ? ['برخی از پایگاه‌های کسب‌وکار هنگام دریافت قیمت و موجودی در دسترس نبودند.'] : [],
    };
    this.catalogCache = { expiresAt: Date.now() + 5000, value };
    return value;
  }

  private async readTenantCatalogOffers(
    tenant: TenantDatabaseDescriptor,
    coreProductById: Map<string, any>,
  ): Promise<{ items: BusinessOffer[]; failed: boolean }> {
    try {
      const connection = await this.connections.getTenantConnection(tenant);
      if (!connection.db) return { items: [], failed: true };
      const database = connection.db;
      const products = await database.collection('business_products').find({
        source: 'core',
        coreProductId: { $in: [...coreProductById.keys()] },
        isActive: { $ne: false },
        archivedAt: null,
      }).toArray();
      if (!products.length) return { items: [], failed: false };

      const warehouses = await database.collection('warehouses').find({
        isActive: { $ne: false },
        archivedAt: null,
      }).toArray();
      const warehouseById = new Map<string, any>();
      for (const warehouse of warehouses) {
        const coordinates = warehouse.location?.coordinates;
        if (!Array.isArray(coordinates) || coordinates.length !== 2 ||
            !Number.isFinite(Number(coordinates[0])) || !Number.isFinite(Number(coordinates[1])) ||
            Math.abs(Number(coordinates[0])) > 180 || Math.abs(Number(coordinates[1])) > 90) continue;
        warehouseById.set(String(warehouse._id), warehouse);
      }
      if (!warehouseById.size) return { items: [], failed: false };

      const productObjectIds = products
        .filter(product => Types.ObjectId.isValid(String(product._id)))
        .map(product => new Types.ObjectId(String(product._id)));
      const balances = productObjectIds.length
        ? await database.collection('inventory_balances').find({ productId: { $in: productObjectIds } })
            .project({ productId: 1, warehouseId: 1, qualityCode: 1, qualityLabel: 1, quantityBase: 1, reservedQuantityBase: 1 })
            .toArray()
        : [];
      const balancesByProduct = new Map<string, any[]>();
      for (const balance of balances) {
        const key = String(balance.productId);
        const rows = balancesByProduct.get(key) ?? [];
        rows.push(balance);
        balancesByProduct.set(key, rows);
      }

      const now = Date.now();
      const offers: BusinessOffer[] = [];
      const business = tenant.business;
      if (!business?.name || business.organizationType === 'logistics_provider') return { items: [], failed: false };

      for (const product of products) {
        const coreProductId = String(product.coreProductId ?? '');
        const coreProduct = coreProductById.get(coreProductId);
        if (!coreProduct || !Types.ObjectId.isValid(String(product._id))) continue;
        const canonicalCoreSku = String(coreProduct.sku ?? '').trim().toUpperCase();
        const canonicalProductName = String(coreProduct.name ?? coreProduct.title ?? '').trim();
        if (!canonicalCoreSku || !canonicalProductName) continue;

        if (String(product.coreSku ?? '').trim().toUpperCase() !== canonicalCoreSku) {
          await database.collection('business_products').updateOne(
            { _id: product._id, source: 'core', coreProductId },
            { $set: { coreSku: canonicalCoreSku, updatedAt: new Date() } },
          );
        }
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

        const canonicalQualityOptions = Array.isArray(coreProduct.qualityOptions) && coreProduct.qualityOptions.length
          ? coreProduct.qualityOptions
          : [
              { code: '1', label: 'کیفیت عالی', isActive: true },
              { code: '2', label: 'کیفیت خوب', isActive: true },
              { code: '3', label: 'کیفیت متوسط', isActive: true },
              { code: '4', label: 'مخصوص آبگیری', isActive: true },
            ];
        const coreQualityMap = new Map<string, { label: string; isActive: boolean }>(
          canonicalQualityOptions
            .filter((quality: any) => quality?.isActive !== false)
            .map((quality: any) => [
              String(quality.code).trim().toUpperCase(),
              { label: String(quality.label), isActive: true },
            ]),
        );

        const stockByWarehouse = new Map<string, {
          physical: number;
          reserved: number;
          available: number;
          qualities: Map<string, {
            qualityCode: string;
            qualityLabel: string;
            physicalQuantity: number;
            reservedQuantity: number;
            availableQuantity: number;
          }>;
        }>();
        for (const balance of balancesByProduct.get(String(product._id)) ?? []) {
          const warehouseId = String(balance.warehouseId);
          if (!warehouseById.has(warehouseId)) continue;
          const qualityCode = String(balance.qualityCode ?? '0').trim().toUpperCase();
          const coreQuality = coreQualityMap.get(qualityCode);
          if (coreQualityMap.size ? !coreQuality : qualityCode !== '0') continue;
          const qualityLabel = coreQuality?.label ?? 'طبقه‌بندی‌نشده';
          const physical = Math.max(0, Number(balance.quantityBase ?? 0));
          const reserved = Math.max(0, Number(balance.reservedQuantityBase ?? 0));
          const available = Math.max(0, physical - reserved);
          const warehouseStock = stockByWarehouse.get(warehouseId) ?? {
            physical: 0,
            reserved: 0,
            available: 0,
            qualities: new Map(),
          };
          warehouseStock.physical += physical;
          warehouseStock.reserved += reserved;
          warehouseStock.available += available;
          const qualityStock = warehouseStock.qualities.get(qualityCode) ?? {
            qualityCode,
            qualityLabel,
            physicalQuantity: 0,
            reservedQuantity: 0,
            availableQuantity: 0,
          };
          qualityStock.physicalQuantity += physical;
          qualityStock.reservedQuantity += reserved;
          qualityStock.availableQuantity += available;
          qualityStock.qualityLabel = qualityLabel;
          warehouseStock.qualities.set(qualityCode, qualityStock);
          stockByWarehouse.set(warehouseId, warehouseStock);
        }

        const pickup = [...stockByWarehouse.entries()]
          .filter(([, stock]) => stock.available > 0)
          .map(([warehouseId, stock]) => ({ warehouse: warehouseById.get(warehouseId), stock }))
          .sort((left, right) =>
            Number(Boolean(right.warehouse?.isDefault)) - Number(Boolean(left.warehouse?.isDefault)) ||
            right.stock.available - left.stock.available ||
            String(left.warehouse?.name ?? '').localeCompare(String(right.warehouse?.name ?? ''), 'fa'),
          )[0];
        if (!pickup) continue;

        const physicalQuantity = Math.max(0, pickup.stock.physical);
        const reservedQuantity = Math.max(0, pickup.stock.reserved);
        const availableQuantity = Math.max(0, pickup.stock.available);
        const qualityStocks = [...pickup.stock.qualities.values()]
          .sort((left, right) => left.qualityCode.localeCompare(right.qualityCode))
          .map(stock => ({
            ...stock,
            physicalQuantity: Math.max(0, stock.physicalQuantity),
            reservedQuantity: Math.max(0, stock.reservedQuantity),
            availableQuantity: Math.max(0, stock.availableQuantity),
          }));
        const availableByQuality = Object.fromEntries(
          qualityStocks.map(stock => [stock.qualityCode, stock.availableQuantity]),
        );

        const warehouse: any = pickup.warehouse;
        const coordinates = warehouse.location.coordinates;
        const location = {
          ...(warehouse.name ? { warehouseName: String(warehouse.name) } : {}),
          ...(warehouse.address ? { address: String(warehouse.address) } : {}),
          ...(warehouse.city ? { city: String(warehouse.city) } : {}),
          ...(warehouse.province ? { province: String(warehouse.province) } : {}),
          longitude: Number(coordinates[0]),
          latitude: Number(coordinates[1]),
        };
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
          productName: canonicalProductName,
          productSku: canonicalCoreSku,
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
          qualityStocks,
          availableByQuality,
          location,
        });
      }
      return { items: offers, failed: false };
    } catch (error) {
      this.logger.warn(
        'Marketplace catalog lookup failed for business ' + tenant.businessId + ': ' +
        (error instanceof Error ? error.message : 'Unknown error'),
      );
      return { items: [], failed: true };
    }
  }

  async listForCoreProduct(coreProductId: string) {
    if (!Types.ObjectId.isValid(coreProductId)) {
      throw new BadRequestException('شناسه محصول مرجع برای جستجوی عرضه معتبر نیست.');
    }
    const cached = this.cache.get(coreProductId);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const coreProduct = await this.core.getCoreCatalogItem('products', coreProductId) as any;
    const canonicalCoreSku = String(coreProduct.sku ?? '').trim().toUpperCase();
    const canonicalProductName = String(coreProduct.name ?? coreProduct.title ?? '').trim();
    if (!canonicalCoreSku || !canonicalProductName) {
      throw new ServiceUnavailableException('اطلاعات مرجع محصول در کاتالوگ مرکزی کامل نیست.');
    }
    const coreCategoryRef = coreProduct.categoryId ?? coreProduct.category ?? coreProduct.category_id;
    const coreCategoryId = typeof coreCategoryRef === 'string'
      ? coreCategoryRef
      : String(coreCategoryRef?._id ?? coreCategoryRef?.id ?? '');
    if (!/^[a-f\d]{24}$/i.test(coreCategoryId)) {
      throw new ServiceUnavailableException('دسته‌بندی مرجع محصول در کاتالوگ مرکزی معتبر نیست.');
    }
    const coreCategory = await this.core.getCoreCatalogItem('categories', coreCategoryId) as any;
    const rootCategoryId = Number(coreCategory.level) === 1
      ? String(coreCategory._id ?? coreCategoryId)
      : String(coreCategory.parentId?._id ?? coreCategory.parentId ?? '');
    if (!/^[a-f\d]{24}$/i.test(rootCategoryId)) {
      throw new ServiceUnavailableException('دسته‌بندی ریشه مرجع محصول برای تعیین کیفیت معتبر نیست.');
    }
    const rootCategory = rootCategoryId === coreCategoryId
      ? coreCategory
      : await this.core.getCoreCatalogItem('categories', rootCategoryId) as any;
    // The Core product endpoint is the canonical source for fixed Dehaat
    // quality codes. Category qualityLevels are legacy metadata and are only
    // retained as a fallback for older Core deployments.
    const canonicalQualityOptions = Array.isArray(coreProduct.qualityOptions) && coreProduct.qualityOptions.length
      ? coreProduct.qualityOptions
      : (Array.isArray(rootCategory.qualityLevels) ? rootCategory.qualityLevels : []);
    const coreQualityMap = new Map<string, { label: string; isActive: boolean }>(
      canonicalQualityOptions
        .filter((quality: any) => quality?.isActive !== false)
        .map((quality: any) => [
          String(quality.code).trim().toUpperCase(),
          { label: String(quality.label), isActive: true },
        ]),
    );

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
      const results = await Promise.all(batch.map(tenant =>
        this.readTenantOffers(tenant, coreProductId, canonicalCoreSku, canonicalProductName, coreQualityMap),
      ));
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

  private async readTenantOffers(
    tenant: TenantDatabaseDescriptor,
    coreProductId: string,
    canonicalCoreSku: string,
    canonicalProductName: string,
    coreQualityMap: Map<string, { label: string; isActive: boolean }>,
  ): Promise<{ items: BusinessOffer[]; failed: boolean }> {
    try {
      const connection = await this.connections.getTenantConnection(tenant);
      if (!connection.db) return { items: [], failed: true };
      const database = connection.db;
      const products = await database.collection('business_products').find({
        source: 'core',
        coreProductId,
        isActive: { $ne: false },
        archivedAt: null,
      }).toArray();
      if (!products.length) return { items: [], failed: false };

      const now = Date.now();
      const warehouses = await database.collection('warehouses').find({
        isActive: { $ne: false },
        archivedAt: null,
      }).toArray();
      const warehouseById = new Map<string, any>();
      for (const warehouse of warehouses) {
        const coordinates = warehouse.location?.coordinates;
        if (!Array.isArray(coordinates) || coordinates.length !== 2 ||
            !Number.isFinite(Number(coordinates[0])) || !Number.isFinite(Number(coordinates[1])) ||
            Math.abs(Number(coordinates[0])) > 180 || Math.abs(Number(coordinates[1])) > 90) continue;
        warehouseById.set(String(warehouse._id), warehouse);
      }

      const offers: BusinessOffer[] = [];
      for (const product of products) {
        if (String(product.coreSku ?? '').trim().toUpperCase() !== canonicalCoreSku) {
          await database.collection('business_products').updateOne(
            { _id: product._id, source: 'core', coreProductId },
            { $set: { coreSku: canonicalCoreSku, updatedAt: new Date() } },
          );
        }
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
        const balances = await database.collection('inventory_balances').find({ productId: productObjectId })
          .project({ warehouseId: 1, qualityCode: 1, qualityLabel: 1, quantityBase: 1, reservedQuantityBase: 1 }).toArray();

        type QualityStock = {
          qualityCode: string;
          qualityLabel: string;
          physicalQuantity: number;
          reservedQuantity: number;
          availableQuantity: number;
        };
        type WarehouseStock = {
          physical: number;
          reserved: number;
          available: number;
          qualities: Map<string, QualityStock>;
        };
        const stockByWarehouse = new Map<string, WarehouseStock>();
        for (const balance of balances) {
          const warehouseId = String(balance.warehouseId);
          if (!warehouseById.has(warehouseId)) continue;
          const qualityCode = String(balance.qualityCode ?? '0').trim().toUpperCase();
          const coreQuality = coreQualityMap.get(qualityCode);
          if (coreQualityMap.size ? !coreQuality : qualityCode !== '0') continue;
          const qualityLabel = coreQuality?.label ?? 'طبقه‌بندی‌نشده';
          const physical = Math.max(0, Number(balance.quantityBase ?? 0));
          const reserved = Math.max(0, Number(balance.reservedQuantityBase ?? 0));
          const available = Math.max(0, physical - reserved);
          const warehouseStock = stockByWarehouse.get(warehouseId) ?? {
            physical: 0,
            reserved: 0,
            available: 0,
            qualities: new Map<string, QualityStock>(),
          };
          warehouseStock.physical += physical;
          warehouseStock.reserved += reserved;
          warehouseStock.available += available;
          const qualityStock = warehouseStock.qualities.get(qualityCode) ?? {
            qualityCode,
            qualityLabel,
            physicalQuantity: 0,
            reservedQuantity: 0,
            availableQuantity: 0,
          };
          qualityStock.physicalQuantity += physical;
          qualityStock.reservedQuantity += reserved;
          qualityStock.availableQuantity += available;
          qualityStock.qualityLabel = qualityLabel;
          warehouseStock.qualities.set(qualityCode, qualityStock);
          stockByWarehouse.set(warehouseId, warehouseStock);
        }

        // Match InventoryService.syncMarketplaceProduct: only active, geo-valid
        // pickup warehouses are eligible, and the default warehouse wins when stocked.
        const pickup = [...stockByWarehouse.entries()]
          .filter(([, stock]) => stock.available > 0)
          .map(([warehouseId, stock]) => ({ warehouse: warehouseById.get(warehouseId), stock }))
          .sort((left, right) =>
            Number(Boolean(right.warehouse?.isDefault)) - Number(Boolean(left.warehouse?.isDefault)) ||
            right.stock.available - left.stock.available ||
            String(left.warehouse?.name ?? '').localeCompare(String(right.warehouse?.name ?? ''), 'fa'),
          )[0];
        if (!pickup) continue;

        const physicalQuantity = Math.max(0, pickup.stock.physical);
        const reservedQuantity = Math.max(0, pickup.stock.reserved);
        const availableQuantity = Math.max(0, pickup.stock.available);
        const qualityStocks = [...pickup.stock.qualities.values()]
          .sort((left, right) => left.qualityCode.localeCompare(right.qualityCode))
          .map(stock => ({
            ...stock,
            physicalQuantity: Math.max(0, stock.physicalQuantity),
            reservedQuantity: Math.max(0, stock.reservedQuantity),
            availableQuantity: Math.max(0, stock.availableQuantity),
          }));
        const availableByQuality = Object.fromEntries(
          qualityStocks.map(stock => [stock.qualityCode, stock.availableQuantity]),
        );

        const warehouse: any = pickup.warehouse;
        const coordinates = warehouse.location.coordinates;
        const location = {
          ...(warehouse.name ? { warehouseName: String(warehouse.name) } : {}),
          ...(warehouse.address ? { address: String(warehouse.address) } : {}),
          ...(warehouse.city ? { city: String(warehouse.city) } : {}),
          ...(warehouse.province ? { province: String(warehouse.province) } : {}),
          longitude: Number(coordinates[0]),
          latitude: Number(coordinates[1]),
        };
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
          productName: canonicalProductName,
          productSku: canonicalCoreSku,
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
          qualityStocks,
          availableByQuality,
          location,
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
