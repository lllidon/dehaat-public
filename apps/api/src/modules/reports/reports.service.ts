import { BadRequestException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { tenantModel } from '../../common/tenant-model';
import { TenantRequest } from '../../common/tenant-request';
import { InventoryBalanceSchema } from '../inventory/inventory.schemas';
import { InvoiceSchema } from '../sales/sales.schemas';

@Injectable()
export class ReportsService {
  private dateRange(from?: string, to?: string) {
    const range: Record<string, Date> = {};
    if (from) {
      const value = new Date(from);
      if (!Number.isFinite(value.getTime())) throw new BadRequestException('تاریخ شروع گزارش معتبر نیست.');
      range.$gte = value;
    }
    if (to) {
      const value = new Date(to);
      if (!Number.isFinite(value.getTime())) throw new BadRequestException('تاریخ پایان گزارش معتبر نیست.');
      value.setHours(23, 59, 59, 999);
      range.$lte = value;
    }
    if (range.$gte && range.$lte && range.$gte > range.$lte) throw new BadRequestException('بازه زمانی گزارش معتبر نیست.');
    return range;
  }

  async salesByQuality(
    request: TenantRequest,
    options: { from?: string; to?: string; productId?: string; qualityCode?: string; page?: number; limit?: number },
  ) {
    if (options.productId && !Types.ObjectId.isValid(options.productId)) throw new BadRequestException('شناسه محصول برای گزارش معتبر نیست.');
    if (options.qualityCode && !/^[A-Z0-9]$/i.test(options.qualityCode)) throw new BadRequestException('کد کیفیت برای گزارش معتبر نیست.');
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(options.limit) || 50));
    const match: Record<string, any> = {
      status: { $in: ['issued', 'partially_paid', 'paid'] },
      issuedAt: { $exists: true },
      $or: [
        { 'marketplaceSource.provider': { $ne: 'dehaat' } },
        { 'marketplaceSource.provider': 'dehaat', 'marketplaceSource.settlementStatus': 'settled' },
      ],
    };
    const range = this.dateRange(options.from, options.to);
    if (Object.keys(range).length) match.issuedAt = range;
    if (options.productId) match['items.productId'] = new Types.ObjectId(options.productId);
    if (options.qualityCode) match['items.qualityCode'] = options.qualityCode.toUpperCase();

    const invoices = tenantModel<any>(request.tenantConnection, 'BusinessInvoice', InvoiceSchema, 'invoices');
    const result = await invoices.aggregate([
      { $match: match },
      { $unwind: '$items' },
      ...(options.productId ? [{ $match: { 'items.productId': new Types.ObjectId(options.productId) } }] : []),
      ...(options.qualityCode ? [{ $match: { 'items.qualityCode': options.qualityCode.toUpperCase() } }] : []),
      {
        $group: {
          _id: {
            productId: '$items.productId',
            productSku: { $ifNull: ['$items.productSku', '$items.sku'] },
            qualityCode: { $ifNull: ['$items.qualityCode', '0'] },
            qualityLabel: { $ifNull: ['$items.qualityLabel', 'طبقه‌بندی‌نشده'] },
          },
          quantityBase: { $sum: { $ifNull: ['$items.baseQuantity', '$items.quantity'] } },
          grossMinor: { $sum: { $ifNull: ['$items.grossMinor', 0] } },
          discountMinor: { $sum: { $ifNull: ['$items.discountMinor', 0] } },
          taxMinor: { $sum: { $ifNull: ['$items.taxMinor', 0] } },
          netSalesMinor: { $sum: { $ifNull: ['$items.totalMinor', 0] } },
          cogsMinor: { $sum: { $ifNull: ['$items.cogsMinor', { $multiply: [{ $ifNull: ['$items.baseQuantity', 0] }, { $ifNull: ['$items.cogsUnitCostMinor', 0] }] }] } },
          invoiceIds: { $addToSet: '$_id' },
        },
      },
      {
        $project: {
          _id: 0,
          productId: '$_id.productId',
          productSku: '$_id.productSku',
          qualityCode: '$_id.qualityCode',
          qualityLabel: '$_id.qualityLabel',
          quantityBase: 1,
          grossMinor: 1,
          discountMinor: 1,
          taxMinor: 1,
          netSalesMinor: 1,
          cogsMinor: 1,
          grossProfitMinor: { $subtract: ['$netSalesMinor', '$cogsMinor'] },
          invoiceCount: { $size: '$invoiceIds' },
        },
      },
      {
        $facet: {
          items: [{ $sort: { productSku: 1, qualityCode: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
          summary: [{
            $group: {
              _id: null,
              quantityBase: { $sum: '$quantityBase' },
              grossMinor: { $sum: '$grossMinor' },
              discountMinor: { $sum: '$discountMinor' },
              netSalesMinor: { $sum: '$netSalesMinor' },
              cogsMinor: { $sum: '$cogsMinor' },
              grossProfitMinor: { $sum: '$grossProfitMinor' },
              rowCount: { $sum: 1 },
            },
          }],
          count: [{ $count: 'total' }],
        },
      },
    ]).exec();
    const data = result[0] ?? {};
    return {
      items: data.items ?? [],
      summary: data.summary?.[0] ?? { quantityBase: 0, grossMinor: 0, discountMinor: 0, netSalesMinor: 0, cogsMinor: 0, grossProfitMinor: 0, rowCount: 0 },
      total: data.count?.[0]?.total ?? 0,
      page,
      limit,
    };
  }

  async inventoryByQuality(request: TenantRequest, options: { productId?: string; warehouseId?: string; qualityCode?: string }) {
    if (options.productId && !Types.ObjectId.isValid(options.productId)) throw new BadRequestException('شناسه محصول برای گزارش معتبر نیست.');
    if (options.warehouseId && !Types.ObjectId.isValid(options.warehouseId)) throw new BadRequestException('شناسه انبار برای گزارش معتبر نیست.');
    if (options.qualityCode && !/^[A-Z0-9]$/i.test(options.qualityCode)) throw new BadRequestException('کد کیفیت برای گزارش معتبر نیست.');
    const match: Record<string, any> = {};
    if (options.productId) match.productId = new Types.ObjectId(options.productId);
    if (options.warehouseId) match.warehouseId = new Types.ObjectId(options.warehouseId);
    if (options.qualityCode) match.qualityCode = options.qualityCode.toUpperCase();
    const balances = tenantModel<any>(request.tenantConnection, 'InventoryBalance', InventoryBalanceSchema, 'inventory_balances');
    const items = await balances.aggregate([
      { $match: match },
      {
        $addFields: {
          qualityCode: { $ifNull: ['$qualityCode', '0'] },
          qualityLabel: { $ifNull: ['$qualityLabel', 'طبقه‌بندی‌نشده'] },
          availableQuantityBase: { $max: [0, { $subtract: ['$quantityBase', { $ifNull: ['$reservedQuantityBase', 0] }] }] },
        },
      },
      { $lookup: { from: 'business_products', localField: 'productId', foreignField: '_id', as: 'product' } },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'warehouses', localField: 'warehouseId', foreignField: '_id', as: 'warehouse' } },
      { $unwind: { path: '$warehouse', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          productId: 1,
          productName: { $ifNull: ['$product.name', 'محصول نامشخص'] },
          productSku: { $ifNull: ['$product.sku', ''] },
          warehouseId: 1,
          warehouseName: { $ifNull: ['$warehouse.name', 'انبار نامشخص'] },
          qualityCode: 1,
          qualityLabel: 1,
          quantityBase: 1,
          reservedQuantityBase: { $ifNull: ['$reservedQuantityBase', 0] },
          availableQuantityBase: 1,
          averageCostMinor: { $ifNull: ['$averageCostMinor', 0] },
          stockValueMinor: { $multiply: ['$availableQuantityBase', { $ifNull: ['$averageCostMinor', 0] }] },
        },
      },
      { $sort: { productSku: 1, warehouseName: 1, qualityCode: 1 } },
      { $limit: 1000 },
    ]).exec();
    return {
      items,
      summary: items.reduce((sum: any, item: any) => ({
        quantityBase: sum.quantityBase + Number(item.quantityBase ?? 0),
        reservedQuantityBase: sum.reservedQuantityBase + Number(item.reservedQuantityBase ?? 0),
        availableQuantityBase: sum.availableQuantityBase + Number(item.availableQuantityBase ?? 0),
        stockValueMinor: sum.stockValueMinor + Number(item.stockValueMinor ?? 0),
      }), { quantityBase: 0, reservedQuantityBase: 0, availableQuantityBase: 0, stockValueMinor: 0 }),
    };
  }
}
