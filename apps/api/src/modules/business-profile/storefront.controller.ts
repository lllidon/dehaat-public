import { Controller, Get, Header, NotFoundException, Param, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import { StorefrontData, StorefrontSnapshotService } from './storefront-snapshot.service';
import { Types } from 'mongoose';
import { CoreIntegrationService } from '../core-integration/core-integration.service';
import { TenantConnectionManager } from '../tenancy/services/tenant-connection.manager';

@Controller('storefront')
export class StorefrontController {
  constructor(private readonly core: CoreIntegrationService, private readonly connections: TenantConnectionManager, private readonly snapshots: StorefrontSnapshotService) {}
  @Get(':businessCode/product-images/:id')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async productImage(@Param('businessCode') code: string, @Param('id') id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException();
    const descriptor = await this.core.resolveTenant(code === 'LOCAL' ? {} : { businessCode: code });
    const connection = await this.connections.getTenantConnection(descriptor);
    const db = connection.db;
    if (!db) throw new NotFoundException();
    const image = await db.collection('product_images').findOne({ _id: new Types.ObjectId(id) });
    if (!image) throw new NotFoundException();
    const bytes = Buffer.isBuffer(image.bytes) ? image.bytes : Buffer.from(image.bytes.buffer);
    return new StreamableFile(bytes, { type: String(image.mime) });
  }
  @Get('toot')
  @Header('Cache-Control', 'no-store')
  async toot() {
    let descriptor;
    try {
      descriptor = await this.core.resolveTenant({ businessCode: 'TOOT' });
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        const snapshot = await this.snapshots.read();
        if (snapshot) return { ...snapshot.data, availability: { stale: true, updatedAt: snapshot.updatedAt } };
      }
      throw error;
    }
    const connection = await this.connections.getTenantConnection(descriptor);
    const db = connection.db;
    if (!db) throw new Error('Database unavailable');
    const settings = await db.collection('business_settings').findOne({ _id: 'default' } as any);
    const categories = await db.collection('business_categories').find({ isActive: true, archivedAt: null }).project({ name: 1, parentId: 1 }).toArray();
    const ids = categories.map(c => c._id);
    const products = await db.collection('business_products').find({ isActive: true, archivedAt: null, categoryId: { $in: ids } }).project({
      name: 1, sku: 1, categoryId: 1, baseUnitCode: 1, imageUrl: 1, thumbnailUrl: 1, description: 1, prices: 1
    }).toArray();
    const now = Date.now();
    const data: StorefrontData = {
      name: descriptor.business?.name || settings?.businessName || '',
      settings: settings?.storefront || {},
      categories: categories.map(c => ({ id: String(c._id), name: c.name, parentId: c.parentId ? String(c.parentId) : null })),
      products: products.map(p => {
        const price = (p.prices || []).filter((x:any) => x.tierCode === 'retail' && !x.customerId && !x.warehouseId &&
          Number(x.minQuantity || 0) <= 1 && (x.maxQuantity == null || x.maxQuantity >= 1) &&
          (!x.effectiveFrom || new Date(x.effectiveFrom).getTime() <= now) && (!x.effectiveTo || new Date(x.effectiveTo).getTime() >= now))
          .sort((a:any,b:any)=>(b.priority||0)-(a.priority||0))[0];
        return { id: String(p._id), name: p.name, sku: p.sku, category: String(p.categoryId), unit: p.baseUnitCode,
          price: price?.amountMinor ?? null, imageUrl: p.thumbnailUrl || p.imageUrl || '', detail: p.description || '' };
      })
    };
    const updatedAt = await this.snapshots.save(data);
    return { ...data, availability: { stale: false, updatedAt } };
  }
}
