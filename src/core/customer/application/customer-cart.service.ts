import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model, Types } from 'mongoose';
import { CategoryRecord, ProductRecord } from '../../catalog/infrastructure/persistence/catalog.schema';
import { CustomerCartDto, CustomerCartItemDto, MergeCustomerCartDto } from '../presentation/http/dto/customer-cart.dto';
import { CustomerCartRecord } from '../infrastructure/persistence/customer-cart.schema';

type CartDocument = HydratedDocument<CustomerCartRecord>;
type NormalizedItem = { productId: Types.ObjectId; unitCode: string; quantity: number; qualityCode: '1' | '2' | '3' };

const CUSTOMER_CART_QUALITY_LABELS: Record<'1' | '2' | '3', string> = {
  '1': 'عالی',
  '2': 'متوسط',
  '3': 'معمولی',
};

@Injectable()
export class CustomerCartService {
  constructor(
    @InjectModel(CustomerCartRecord.name) private readonly carts: Model<CustomerCartRecord>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
  ) {}

  private async mutate(customerId: string, operation: (cart: CartDocument) => Promise<boolean> | boolean): Promise<CartDocument> {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      let cart = await this.carts.findOne({ customerId: new Types.ObjectId(customerId) }).exec();
      const isNew = !cart;
      if (!cart) {
        cart = new this.carts({
          customerId: new Types.ObjectId(customerId), items: [],
          deliveryMethod: 'platform_logistics', paymentMethod: 'wallet',
          note: '', processedMergeIds: [],
        });
      }
      try {
        const changed = await operation(cart);
        if (!changed && !isNew) return cart;
        await cart.save();
        return cart;
      } catch (error) {
        const candidate = error as { name?: string; code?: number };
        if (candidate.name === 'VersionError' || candidate.code === 11000) continue;
        throw error;
      }
    }
    throw new ConflictException('سبد خرید هم‌زمان در دستگاه دیگری تغییر کرده است؛ دوباره تلاش کنید.');
  }

  private async normalizeItems(items: CustomerCartItemDto[]): Promise<NormalizedItem[]> {
    if (!Array.isArray(items) || items.length > 100) throw new BadRequestException('سبد خرید حداکثر می‌تواند ۱۰۰ قلم کالا داشته باشد.');
    const combined = new Map<string, NormalizedItem>();
    for (const item of items) {
      if (!Types.ObjectId.isValid(item.productId)) throw new BadRequestException('شناسه یکی از محصولات معتبر نیست.');
      if (!/^[a-z0-9][a-z0-9-]{0,29}$/.test(item.unitCode)) throw new BadRequestException('واحد یکی از محصولات معتبر نیست.');
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 9999) throw new BadRequestException('تعداد هر کالا باید بین ۱ تا ۹۹۹۹ باشد.');
      const qualityCode = item.qualityCode ?? '1';
      const key = item.productId + '::' + item.unitCode + '::' + qualityCode;
      const previous = combined.get(key);
      combined.set(key, {
        productId: new Types.ObjectId(item.productId), unitCode: item.unitCode,
        quantity: Math.min(9999, (previous?.quantity ?? 0) + item.quantity), qualityCode,
      });
    }
    if (!combined.size) return [];
    const ids = [...new Set([...combined.values()].map(item => String(item.productId)))];
    const products = await this.products.find({
      _id: { $in: ids.map(id => new Types.ObjectId(id)) },
      isActive: true, isPublished: true, archivedAt: null,
    }).lean().exec();
    const byId = new Map(products.map(product => [String(product._id), product]));
    if (byId.size !== ids.length) throw new BadRequestException('یکی از محصولات سبد دیگر فعال یا قابل عرضه نیست؛ سبد را به‌روزرسانی کنید.');
    for (const item of combined.values()) {
      const product = byId.get(String(item.productId));
      if (!product) throw new NotFoundException('محصول سبد خرید پیدا نشد.');
      const validUnits = [product.baseUnitCode, ...(product.alternativeUnitCodes ?? [])];
      if (!validUnits.includes(item.unitCode)) throw new BadRequestException('واحد انتخاب‌شده برای یکی از محصولات معتبر نیست.');
    }
    return [...combined.values()];
  }

  private async serialize(cart: CartDocument) {
    const productIds = cart.items.map(item => item.productId);
    const products = productIds.length ? await this.products.find({ _id: { $in: productIds } }).lean().exec() : [];
    const productById = new Map(products.map(product => [String(product._id), product]));
    const categoryIds = [...new Set(products.map(product => String(product.categoryId)).filter(id => Types.ObjectId.isValid(id)))];
    const categories = categoryIds.length
      ? await this.categories.find({ _id: { $in: categoryIds.map(id => new Types.ObjectId(id)) } }).select('_id name').lean().exec()
      : [];
    const categoryById = new Map(categories.map(category => [String(category._id), category]));
    return {
      id: String(cart._id), customerId: String(cart.customerId),
      items: cart.items.map(line => {
        const product = productById.get(String(line.productId));
        const available = Boolean(product && product.isActive && product.isPublished && product.archivedAt == null);
        const unitCodes = product ? [...new Set([product.baseUnitCode, ...(product.alternativeUnitCodes ?? []), line.unitCode])] : [line.unitCode];
        const category = product ? categoryById.get(String(product.categoryId)) : undefined;
        return {
          id: String(line.productId) + '::' + line.unitCode + '::' + (line.qualityCode ?? '1'),
          productId: String(line.productId),
          slug: product?.slug ?? '',
          name: product?.name ?? 'محصول ناموجود',
          title: product?.title || product?.name || 'محصول ناموجود',
          sku: product ? product.sku + (line.qualityCode ?? '1') : '',
          productSku: product?.sku ?? '',
          qualityCode: line.qualityCode ?? '1',
          qualityLabel: CUSTOMER_CART_QUALITY_LABELS[line.qualityCode ?? '1'],
          imageUrl: product?.thumbnailUrl || product?.imageUrl || product?.gallery?.[0] || '',
          imageAlt: product?.imageAlt || product?.name || '',
          categoryName: category?.name ?? '',
          unitCode: line.unitCode,
          unitName: line.unitCode,
          unitOptions: unitCodes.map(code => ({ code, name: code })),
          quantity: line.quantity,
          isAvailable: available,
        };
      }),
      deliveryMethod: cart.deliveryMethod, paymentMethod: cart.paymentMethod,
      note: cart.note, updatedAt: cart.updatedAt,
    };
  }

  async get(customerId: string) {
    const cart = await this.mutate(customerId, () => false);
    return this.serialize(cart);
  }

  async replace(customerId: string, input: CustomerCartDto) {
    const items = await this.normalizeItems(input.items);
    const cart = await this.mutate(customerId, document => {
      document.items = items as any;
      if (input.deliveryMethod) document.deliveryMethod = input.deliveryMethod;
      if (input.paymentMethod) document.paymentMethod = input.paymentMethod;
      if (input.note !== undefined) document.note = input.note.slice(0, 1000);
      return true;
    });
    return this.serialize(cart);
  }

  async merge(customerId: string, input: MergeCustomerCartDto) {
    const cart = await this.mutate(customerId, async document => {
      if ((document.processedMergeIds ?? []).includes(input.mergeId)) return false;
      const hadExistingItems = document.items.length > 0;
      const merged = new Map<string, CustomerCartItemDto>();
      for (const line of document.items) {
        const qualityCode = line.qualityCode ?? '1';
        const key = String(line.productId) + '::' + line.unitCode + '::' + qualityCode;
        merged.set(key, { productId: String(line.productId), unitCode: line.unitCode, quantity: line.quantity, qualityCode });
      }
      for (const line of input.items) {
        const qualityCode = line.qualityCode ?? '1';
        const key = line.productId + '::' + line.unitCode + '::' + qualityCode;
        const previous = merged.get(key);
        merged.set(key, {
          productId: line.productId, unitCode: line.unitCode,
          quantity: Math.min(9999, (previous?.quantity ?? 0) + line.quantity), qualityCode,
        });
      }
      document.items = await this.normalizeItems([...merged.values()]) as any;
      if (!hadExistingItems) {
        if (input.deliveryMethod) document.deliveryMethod = input.deliveryMethod;
        if (input.paymentMethod) document.paymentMethod = input.paymentMethod;
        if (input.note && !document.note) document.note = input.note.slice(0, 1000);
      }
      document.processedMergeIds = [...(document.processedMergeIds ?? []).filter(id => id !== input.mergeId), input.mergeId].slice(-25);
      return true;
    });
    return this.serialize(cart);
  }

  async clear(customerId: string) {
    const cart = await this.mutate(customerId, document => {
      document.items = [];
      return true;
    });
    return this.serialize(cart);
  }
}
