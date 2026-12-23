import { Schema } from 'mongoose';
import {
  normalizeStoredCoreMediaReference,
  normalizeStoredCoreMediaReferences,
} from '../../common/media-reference';

export const BusinessCategorySchema = new Schema({
  source: { type: String, enum: ['core', 'custom'], required: true },
  coreId: { type: String },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
  code: { type: String, trim: true, uppercase: true, match: /^[A-Z]\d{2}$/ },
  parentId: { type: Schema.Types.ObjectId, ref: 'BusinessCategory', default: null },
  level: { type: Number, required: true, min: 1, max: 2 },
  qualityLevels: { type: [{ _id: false, code: { type: String, required: true, uppercase: true, trim: true, maxlength: 1, match: /^[A-Z1-9]$/ }, label: { type: String, required: true, trim: true, maxlength: 40 }, sortOrder: { type: Number, default: 0 }, isActive: { type: Boolean, default: true } }], default: [] },
  imageUrl: { type: String, trim: true, maxlength: 2048, set: normalizeStoredCoreMediaReference },
  thumbnailUrl: { type: String, trim: true, maxlength: 2048, set: normalizeStoredCoreMediaReference },
  description: { type: String, trim: true, maxlength: 3000 },
  isActive: { type: Boolean, default: true },
  archivedAt: { type: Date, default: null },
}, { collection: 'business_categories', timestamps: true, strict: 'throw', optimisticConcurrency: true });
BusinessCategorySchema.index({ source: 1, slug: 1 }, { unique: true });
BusinessCategorySchema.index({ coreId: 1 }, { unique: true, sparse: true });
BusinessCategorySchema.index({ code: 1 }, { unique: true, sparse: true });
BusinessCategorySchema.index({ parentId: 1, isActive: 1, name: 1 });
BusinessCategorySchema.pre('validate', function () {
  if ((Number(this.level) === 1) !== (this.parentId == null)) {
    this.invalidate('parentId', 'Only root categories may have no parent.');
  }
  if (Number(this.level) === 2 && this.qualityLevels?.length) {
    this.invalidate('qualityLevels', 'Quality levels are defined only on root categories and inherited by children.');
  }
  const codes = (this.qualityLevels ?? []).map((item: any) => String(item.code).toUpperCase());
  if (new Set(codes).size !== codes.length || codes.includes('0')) {
    this.invalidate('qualityLevels', 'Quality codes must be unique; code 0 is reserved for unclassified stock.');
  }
});


export const BusinessProductAttributeSchema = new Schema({
  code: { type: String, required: true, trim: true, lowercase: true, match: /^[a-z0-9][a-z0-9_-]*$/ },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  type: { type: String, enum: ['text', 'number', 'select', 'boolean'], required: true },
  options: { type: [String], default: [] },
  unit: { type: String, trim: true, maxlength: 30 },
  isRequired: { type: Boolean, default: false },
  isSystem: { type: Boolean, default: false },
  sort: { type: Number, default: 100 },
  isActive: { type: Boolean, default: true },
  archivedAt: { type: Date, default: null },
}, { collection: 'product_attribute_definitions', timestamps: true, strict: 'throw', optimisticConcurrency: true });
BusinessProductAttributeSchema.index({ code: 1 }, { unique: true });
BusinessProductAttributeSchema.index({ isActive: 1, sort: 1, name: 1 });

export const BusinessBrandSchema = new Schema({
  source: { type: String, enum: ['core', 'custom'], required: true },
  coreId: { type: String },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
  imageUrl: { type: String, trim: true, maxlength: 2048, set: normalizeStoredCoreMediaReference },
  thumbnailUrl: { type: String, trim: true, maxlength: 2048, set: normalizeStoredCoreMediaReference },
  description: { type: String, trim: true, maxlength: 3000 },
  isActive: { type: Boolean, default: true },
  archivedAt: { type: Date, default: null },
}, { collection: 'business_brands', timestamps: true, strict: 'throw', optimisticConcurrency: true });
BusinessBrandSchema.index({ source: 1, slug: 1 }, { unique: true });
BusinessBrandSchema.index({ coreId: 1 }, { unique: true, sparse: true });

const ProductPriceSchema = new Schema({
  tierCode: { type: String, enum: ['retail', 'wholesale', 'contract'], required: true },
  amountMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  minQuantity: { type: Number, min: 0, default: 0 },
  maxQuantity: { type: Number, min: 0, default: null },
  customerId: { type: Schema.Types.ObjectId, default: null },
  warehouseId: { type: Schema.Types.ObjectId, default: null },
  effectiveFrom: { type: Date, default: null },
  effectiveTo: { type: Date, default: null },
  priority: { type: Number, min: 0, max: 10000, default: 0 },
}, { _id: false, strict: 'throw' });

export const BusinessProductSchema = new Schema({
  source: { type: String, enum: ['core', 'custom'], required: true },
  coreProductId: { type: String },
<<<<<<< HEAD
  coreQualityCode: { type: String, enum: ['1', '2', '3', '4'] },
=======
  coreCategoryId: { type: String, trim: true },
>>>>>>> 064269a03e593452ea0fc80a6464d98011ee0693
  coreSku: { type: String, trim: true },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 64, match: /^[A-Z0-9][A-Z0-9._-]*$/ },
  barcode: { type: String, trim: true, maxlength: 64 },
  description: { type: String, trim: true, maxlength: 5000 },
  imageUrl: { type: String, trim: true, maxlength: 2048, set: normalizeStoredCoreMediaReference },
  thumbnailUrl: { type: String, trim: true, maxlength: 2048, set: normalizeStoredCoreMediaReference },
  gallery: { type: [String], default: [], set: normalizeStoredCoreMediaReferences },
  categoryId: { type: Schema.Types.ObjectId, ref: 'BusinessCategory', required: true },
  brandId: { type: Schema.Types.ObjectId, ref: 'BusinessBrand', default: null },
  baseUnitCode: { type: String, required: true, trim: true, lowercase: true, default: 'kg' },
  secondaryUnitCode: { type: String, trim: true, lowercase: true, default: null },
  secondaryToBaseNumerator: {
    type: Number,
    min: 1,
    validate: (value: unknown) => value == null || Number.isSafeInteger(value),
    default: null,
  },
  secondaryToBaseDenominator: {
    type: Number,
    min: 1,
    validate: (value: unknown) => value == null || Number.isSafeInteger(value),
    default: null,
  },
  purchasePriceMinor: { type: Number, min: 0, validate: Number.isSafeInteger, default: 0 },
  prices: { type: [ProductPriceSchema], default: [] },
  attributes: {
    type: [{
      code: { type: String, required: true, trim: true },
      name: { type: String, required: true, trim: true },
      type: { type: String, enum: ['text', 'number', 'select', 'boolean'], required: true },
      value: { type: Schema.Types.Mixed, required: true },
      unit: { type: String, trim: true },
    }],
    default: [],
  },
  currencyCode: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ },
  isActive: { type: Boolean, default: true },
  archivedAt: { type: Date, default: null },
}, { collection: 'business_products', timestamps: true, strict: 'throw', optimisticConcurrency: true });
BusinessProductSchema.index({ sku: 1 }, { unique: true });
BusinessProductSchema.index({ barcode: 1 }, { unique: true, sparse: true });
BusinessProductSchema.index({ coreProductId: 1, coreQualityCode: 1 }, { unique: true, partialFilterExpression: { coreProductId: { $type: 'string' }, coreQualityCode: { $type: 'string' } } });
BusinessProductSchema.index({ categoryId: 1, isActive: 1 });
BusinessProductSchema.index({ brandId: 1, isActive: 1 });
BusinessProductSchema.index({ name: 1, isActive: 1 });

BusinessProductSchema.pre('validate', function () {
  const hasSecondary = Boolean(this.secondaryUnitCode);
  if (hasSecondary && (!this.secondaryToBaseNumerator || !this.secondaryToBaseDenominator)) {
    this.invalidate('secondaryToBaseNumerator', 'ضریب تبدیل واحد دوم الزامی است.');
  }
  if (!hasSecondary && (this.secondaryToBaseNumerator != null || this.secondaryToBaseDenominator != null)) {
    this.invalidate('secondaryUnitCode', 'برای ضریب تبدیل باید واحد دوم مشخص شود.');
  }
  const tiers = (this.prices ?? []).map((price: any) => price.tierCode);
  if (new Set(tiers).size !== tiers.length || tiers.length > 3) {
    this.invalidate('prices', 'حداکثر سه سطح قیمت غیرتکراری مجاز است.');
  }
});
