import mongoose, { Types } from 'mongoose';
import {
  CategoryRecord,
  CategorySchema,
  ProductRecord,
  ProductSchema,
  UnitRecord,
  UnitSchema,
} from './catalog.schema';

const CategoryModel = mongoose.model<CategoryRecord>('CatalogCategorySchemaSpec', CategorySchema);
const ProductModel = mongoose.model<ProductRecord>('CatalogProductSchemaSpec', ProductSchema);
const UnitModel = mongoose.model<UnitRecord>('CatalogUnitSchemaSpec', UnitSchema);

describe('Core catalog persistence invariants', () => {
  const actorId = new Types.ObjectId();

  it('accepts a level-one category without a parent or ancestors', async () => {
    const category = new CategoryModel({
      name: 'Root',
      slug: 'root',
      code: 'ROOT',
      level: 1,
      parentId: null,
      ancestorIds: [],
      createdBy: actorId,
      updatedBy: actorId,
    });
    await expect(category.validate()).resolves.toBeUndefined();
  });

  it('rejects a child category without a parent path', async () => {
    const category = new CategoryModel({
      name: 'Child',
      slug: 'child',
      code: 'CHILD',
      level: 2,
      parentId: null,
      ancestorIds: [],
      createdBy: actorId,
      updatedBy: actorId,
    });
    await expect(category.validate()).rejects.toHaveProperty('errors.parentId');
  });

  it('rejects categories deeper than the root and child levels', async () => {
    const rootId = new Types.ObjectId();
    const childId = new Types.ObjectId();
    const category = new CategoryModel({
      name: 'Grandchild',
      slug: 'grandchild',
      code: 'GRANDCHILD',
      level: 3,
      parentId: childId,
      ancestorIds: [rootId, childId],
      createdBy: actorId,
      updatedBy: actorId,
    });
    await expect(category.validate()).rejects.toHaveProperty('errors.level');
  });

  it('rejects independent quality definitions on child categories', async () => {
    const rootId = new Types.ObjectId();
    const category = new CategoryModel({
      name: 'Child with own quality',
      slug: 'child-with-own-quality',
      code: 'CHILDQUALITY',
      level: 2,
      parentId: rootId,
      ancestorIds: [rootId],
      qualityLevels: [{ code: '1', label: 'عالی' }],
      createdBy: actorId,
      updatedBy: actorId,
    });
    await expect(category.validate()).rejects.toHaveProperty('errors.qualityLevels');
  });

  it('normalizes legacy absolute Core media URLs before persistence', () => {
    const product = new ProductModel({
      name: 'Image test',
      slug: 'image-test',
      sku: 'SKU-IMAGE-TEST',
      kind: 'master',
      masterProductId: null,
      categoryId: new Types.ObjectId(),
      baseUnitCode: 'kg',
      imageUrl: 'http://localhost:6030/upload/product/main.jpg',
      thumbnailUrl: '/upload/product/thumb.jpg',
      gallery: [
        'http://localhost:6030/upload/product/one.jpg',
        'https://cdn.example.com/images/external.jpg',
      ],
      createdBy: actorId,
      updatedBy: actorId,
    });

    expect(product.imageUrl).toBe('/upload/product/main.jpg');
    expect(product.thumbnailUrl).toBe('/upload/product/thumb.jpg');
    expect(product.gallery).toEqual([
      '/upload/product/one.jpg',
      'https://cdn.example.com/images/external.jpg',
    ]);
  });

  it('requires a master reference for product variants', async () => {
    const product = new ProductModel({
      name: 'Variant',
      slug: 'variant',
      sku: 'SKU-VARIANT',
      kind: 'variant',
      masterProductId: null,
      categoryId: new Types.ObjectId(),
      baseUnitCode: 'kg',
      createdBy: actorId,
      updatedBy: actorId,
    });
    await expect(product.validate()).rejects.toHaveProperty('errors.masterProductId');
  });

  it('rejects invalid minimum/maximum transport temperature ranges', async () => {
    const product = new ProductModel({
      name: 'Cold-chain item',
      slug: 'cold-chain-item',
      sku: 'SKU-COLD-CHAIN',
      kind: 'master',
      masterProductId: null,
      categoryId: new Types.ObjectId(),
      baseUnitCode: 'kg',
      physical: { temperatureMinC: 8, temperatureMaxC: -2 },
      createdBy: actorId,
      updatedBy: actorId,
    });
    const validationError = await product.validate().then(
      () => null,
      (error: { errors?: Record<string, unknown> }) => error,
    );
    expect(validationError?.errors?.['physical.temperatureMinC']).toBeDefined();
  });

  it('requires base units to reference themselves with factor one', async () => {
    const unit = new UnitModel({
      code: 'kg',
      symbol: 'kg',
      nameFa: 'کیلوگرم',
      dimension: 'mass',
      baseUnitCode: 'kg',
      factorToBase: 2,
      isBase: true,
    });
    await expect(unit.validate()).rejects.toHaveProperty('errors.factorToBase');
  });

  it('declares unique canonical identifiers', () => {
    expect(CategorySchema.indexes().some(([keys, options]) =>
      keys.slug === 1 && options?.unique === true,
    )).toBe(true);
    expect(ProductSchema.indexes().some(([keys, options]) =>
      keys.sku === 1 && options?.unique === true,
    )).toBe(true);
  });
});

afterAll(() => {
  mongoose.deleteModel(/Catalog(Category|Product|Unit)SchemaSpec/);
});
