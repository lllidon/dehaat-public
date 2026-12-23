import { retailMarketplacePrice } from './marketplace-availability';
import { BadRequestException, Controller, Get, Headers, Param, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import { isObjectIdOrHexString, Types } from 'mongoose';
import { CoreIntegrationService } from '../core-integration/core-integration.service';
import { TenantConnectionManager } from '../tenancy/services/tenant-connection.manager';

const qualityLabels: Record<string, string> = {
  '1': 'کیفیت عالی', '2': 'کیفیت خوب', '3': 'کیفیت متوسط', '4': 'مخصوص آبگیری',
};

@Controller('integration/marketplace/business-offers')
export class BusinessOfferMarketplaceController {
  constructor(
    private readonly config: ConfigService,
    private readonly core: CoreIntegrationService,
    private readonly connections: TenantConnectionManager,
  ) {}

  @Get(['', ':coreProductId'])
  async list(@Param('coreProductId') coreProductId: string | undefined, @Headers('x-service-integration-key') supplied?: string) {
    const expected = this.config.get<string>('SERVICE_INTEGRATION_API_KEY') ?? '';
    const left = Buffer.from(expected, 'utf8');
    const right = Buffer.from(supplied ?? '', 'utf8');
    if (!expected || left.length !== right.length || !timingSafeEqual(left, right)) {
      throw new UnauthorizedException('کلید اتصال وب‌سایت معتبر نیست.');
    }
    if (coreProductId && !isObjectIdOrHexString(coreProductId)) throw new BadRequestException('شناسه محصول دهات معتبر نیست.');

    const policies = new Map<string, Promise<{ baseUnitCode: string; salesUnits?: Array<{ code: string }> }>>();
    const getPolicy = (id: string) => {
      let policy = policies.get(id);
      if (!policy) {
        policy = this.core.getCoreCatalogItem('products', id);
        policies.set(id, policy);
      }
      return policy;
    };
    const items: any[] = [];
    const warnings: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.core.listActiveBusinessTenants(cursor, 100);
      for (const tenant of page.items) {
        try {
          const connection = await this.connections.getTenantConnection(tenant);
          const products = await connection.collection<any>('business_products').find({
            ...(coreProductId ? { coreProductId } : { coreProductId: { $type: 'string' } }),
            coreQualityCode: { $in: ['1', '2', '3', '4'] },
            isActive: true,
            archivedAt: null,
          }).toArray();
          for (const product of products) {
            const policy = await getPolicy(String(product.coreProductId)).catch(() => null);
            if (!policy || policy.baseUnitCode !== product.baseUnitCode) continue;
            const numerator = Number(product.secondaryToBaseNumerator);
            const denominator = Number(product.secondaryToBaseDenominator);
            const secondary = policy.salesUnits?.some(unit => unit.code === product.secondaryUnitCode) &&
              Number.isSafeInteger(numerator) && numerator > 0 && Number.isSafeInteger(denominator) && denominator > 0
              ? { secondaryUnitCode: product.secondaryUnitCode, secondaryToBaseNumerator: numerator, secondaryToBaseDenominator: denominator }
              : {};
            const qualityCode = String(product.coreQualityCode);
            const retail = retailMarketplacePrice(product);
            if (!retail || String(product.currencyCode).toUpperCase() !== 'IRR') continue;
            const balances = await connection.collection<any>('inventory_balances').find({ productId: new Types.ObjectId(product._id) }).toArray();
            const warehouseIds = balances.map(balance => balance.warehouseId);
            const warehouses = await connection.collection<any>('warehouses').find({
              _id: { $in: warehouseIds }, isActive: true, archivedAt: null,
            }).toArray();
            const warehouseById = new Map(warehouses.map(warehouse => [String(warehouse._id), warehouse]));
            for (const balance of balances) {
              const warehouse = warehouseById.get(String(balance.warehouseId));
              const availableQuantity = Math.max(0, Number(balance.quantityBase ?? 0) - Number(balance.reservedQuantityBase ?? 0));
              if (!warehouse || !Number.isFinite(availableQuantity) || availableQuantity <= 0) continue;
              const sellerId = String(tenant.businessId);
              const offerId = String(product._id);
              const priceAmount = Number(retail.amountMinor);
              items.push({
                id: `business:${sellerId}:${offerId}:${qualityCode}:${warehouse._id}`,
                offerId, sellerType: 'business', sellerId,
                sellerName: tenant.business?.name || 'کسب‌وکار دهات',
                sellerCode: tenant.businessCode || tenant.business?.code,
                productId: String(product.coreProductId),
                productName: String(product.name),
                productSku: String(product.coreSku || product.sku),
                lineSku: String(product.coreSku || product.sku) + qualityCode,
                qualityCode, qualityLabel: qualityLabels[qualityCode],
                priceAmount, basePriceAmount: priceAmount,
                currencyCode: 'IRR', unitCode: String(product.baseUnitCode), ...secondary,
                physicalQuantity: Number(balance.quantityBase ?? 0),
                reservedQuantity: Number(balance.reservedQuantityBase ?? 0), availableQuantity,
                availableByQuality: { [qualityCode]: availableQuantity },
                qualityStocks: [{ qualityCode, qualityLabel: qualityLabels[qualityCode], lineSku: String(product.coreSku || product.sku) + qualityCode,
                  priceAmount, physicalQuantity: Number(balance.quantityBase ?? 0),
                  reservedQuantity: Number(balance.reservedQuantityBase ?? 0), availableQuantity }],
                location: { warehouseName: warehouse.name, city: warehouse.city, province: warehouse.province,
                  address: warehouse.address },
              });
            }
          }
        } catch {
          warnings.push('دریافت عرضه یکی از کسب‌وکارها ناموفق بود.');
        }
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return { items, total: items.length, warnings };
  }
}
