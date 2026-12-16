import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import {
  ProductAttributeType,
  ProductKind,
  TagScope,
  UnitDimension,
} from '../../domain/catalog.enums';
import {
  normalizeStoredMediaReference,
  normalizeStoredMediaReferences,
} from '../../../../platform/media/media-reference';

const safeSlug = /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u;
const imageReference = {
  validator: (value: string) => /^(https?:\/\/[^\s/]+|\/(?!\/))\S*$/i.test(value),
  message: 'Use an HTTP(S) URL or a root-relative storage path.',
};

abstract class CatalogEntryBase {
  @Prop({ required: true, trim: true, maxlength: 160 }) name!: string;
  @Prop({ trim: true, maxlength: 180 }) title?: string;
  @Prop({ trim: true, maxlength: 180 }) metaTitle?: string;
  @Prop({ trim: true, maxlength: 320 }) metaDescription?: string;
  @Prop({ trim: true, maxlength: 500 }) imageAlt?: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 180, match: safeSlug }) slug!: string;
  @Prop({ trim: true, maxlength: 500 }) shortDescription?: string;
  @Prop({ trim: true, maxlength: 20000 }) description?: string;
  @Prop({ trim: true, maxlength: 2048, set: normalizeStoredMediaReference, validate: imageReference }) imageUrl?: string;
  @Prop({ trim: true, maxlength: 2048, set: normalizeStoredMediaReference, validate: imageReference }) thumbnailUrl?: string;
  @Prop({ type: [MongoSchema.Types.ObjectId], default: [] }) tagIds!: Types.ObjectId[];
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
  @Prop({ type: Number, min: 0, max: 10000, default: 0 }) sortOrder!: number;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) createdBy!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) updatedBy!: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

@Schema({ _id: false, strict: 'throw' })
export class CategoryQualityLevelRecord {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 1, match: /^[A-Z1-9]$/ })
  code!: string;
  @Prop({ required: true, trim: true, maxlength: 40 })
  label!: string;
  @Prop({ type: Number, min: 0, max: 10000, default: 0 })
  sortOrder!: number;
  @Prop({ type: Boolean, default: true })
  isActive!: boolean;
}
const categoryQualityLevelSchema = SchemaFactory.createForClass(CategoryQualityLevelRecord);

@Schema({ collection: 'categories', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class CategoryRecord extends CatalogEntryBase {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 40, match: /^[A-Z0-9][A-Z0-9_-]*$/ })
  code!: string;
  @Prop({ type: MongoSchema.Types.ObjectId, ref: CategoryRecord.name, default: null })
  parentId!: Types.ObjectId | null;
  @Prop({ required: true, type: Number, enum: [1, 2] }) level!: number;
  /** @deprecated Legacy category-owned quality settings. Runtime quality is global and fixed in catalog.enums. */
  @Prop({ type: [categoryQualityLevelSchema], default: [] }) qualityLevels!: CategoryQualityLevelRecord[];
  @Prop({ type: [MongoSchema.Types.ObjectId], default: [] }) ancestorIds!: Types.ObjectId[];
  @Prop({ default: false }) isFeatured!: boolean;
  @Prop({ type: Date, default: null }) archivedAt?: Date | null;
}
export const CategorySchema = SchemaFactory.createForClass(CategoryRecord);
CategorySchema.index({ code: 1 }, { unique: true, name: 'uniq_category_code' });
CategorySchema.index({ slug: 1 }, { unique: true, name: 'uniq_category_slug' });
CategorySchema.index({ parentId: 1, isActive: 1, sortOrder: 1, name: 1 }, { name: 'category_tree_order' });
CategorySchema.index({ ancestorIds: 1, isActive: 1 }, { name: 'category_ancestors' });
CategorySchema.pre('validate', function () {
  if ((this.level === 1) !== (this.parentId == null)) {
    this.invalidate('parentId', 'Only level-one categories may have no parent.');
  }
  if (this.level === 1 && this.ancestorIds.length !== 0) {
    this.invalidate('ancestorIds', 'Level-one categories cannot have ancestors.');
  }
  if (this.level > 1 && this.ancestorIds.length !== this.level - 1) {
    this.invalidate('ancestorIds', 'Ancestor count must match category depth.');
  }
  if (this.level === 2 && this.qualityLevels?.length) {
    this.invalidate('qualityLevels', 'Quality levels are defined only on root categories and inherited by children.');
  }
  const qualityCodes = (this.qualityLevels ?? []).map(item => String(item.code).toUpperCase());
  if (new Set(qualityCodes).size !== qualityCodes.length || qualityCodes.includes('0')) {
    this.invalidate('qualityLevels', 'Quality codes must be unique; code 0 is reserved for unclassified stock.');
  }
});

@Schema({ collection: 'brands', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class BrandRecord extends CatalogEntryBase {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 40, match: /^[A-Z0-9][A-Z0-9_-]*$/ })
  code!: string;
  @Prop({ trim: true, uppercase: true, maxlength: 2, match: /^[A-Z]{2}$/ }) countryCode?: string;
  @Prop({ trim: true, maxlength: 2048 }) website?: string;
  @Prop({ trim: true, maxlength: 120 }) manufacturerName?: string;
}
export const BrandSchema = SchemaFactory.createForClass(BrandRecord);
BrandSchema.index({ code: 1 }, { unique: true, name: 'uniq_brand_code' });
BrandSchema.index({ slug: 1 }, { unique: true, name: 'uniq_brand_slug' });
BrandSchema.index({ isActive: 1, name: 1 }, { name: 'brand_active_name' });

@Schema({ _id: false, strict: 'throw' })
export class ProductAttributeRecord {
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80, match: /^[a-z0-9][a-z0-9._-]*$/ })
  key!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) label!: string;
  @Prop({ required: true, trim: true, maxlength: 500 }) value!: string;
  @Prop({ type: String, enum: Object.values(ProductAttributeType), default: ProductAttributeType.TEXT })
  valueType!: ProductAttributeType;
  @Prop({ trim: true, maxlength: 30 }) unitCode?: string;
}

const productAttributeSchema = SchemaFactory.createForClass(ProductAttributeRecord);


@Schema({ _id: false, strict: 'throw' })
export class ProductDimensionsRecord {
  @Prop({ required: true, min: Number.MIN_VALUE, max: 100000 }) lengthMm!: number;
  @Prop({ required: true, min: Number.MIN_VALUE, max: 100000 }) widthMm!: number;
  @Prop({ required: true, min: Number.MIN_VALUE, max: 100000 }) heightMm!: number;
}
const productDimensionsSchema = SchemaFactory.createForClass(ProductDimensionsRecord);

@Schema({ _id: false, strict: 'throw' })
export class ProductPhysicalRecord {
  @Prop({ min: Number.MIN_VALUE, max: 10000 }) standardDensityKgM3?: number;
  @Prop({ min: Number.MIN_VALUE, max: 100000000 }) shippingWeightG?: number;
  @Prop({ type: Boolean, default: false }) requiresRefrigeration!: boolean;
  @Prop({ type: Number, min: -80, max: 80 }) temperatureMinC?: number;
  @Prop({ type: Number, min: -80, max: 80 }) temperatureMaxC?: number;
  @Prop({ type: Boolean, default: false }) fragile!: boolean;
  @Prop({ type: productDimensionsSchema }) shippingDimensions?: ProductDimensionsRecord;
}
const productPhysicalSchema = SchemaFactory.createForClass(ProductPhysicalRecord);

@Schema({ collection: 'products', timestamps: true, versionKey: 'revision', strict: 'throw', optimisticConcurrency: true })
export class ProductRecord extends CatalogEntryBase {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 64, match: /^[A-Z0-9][A-Z0-9._-]*$/ })
  sku!: string;
  @Prop({ trim: true, uppercase: true, maxlength: 64 }) barcode?: string;
  @Prop({ type: String, enum: Object.values(ProductKind), default: ProductKind.MASTER, required: true })
  kind!: ProductKind;
  @Prop({ type: MongoSchema.Types.ObjectId, ref: ProductRecord.name, default: null })
  masterProductId!: Types.ObjectId | null;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) categoryId!: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, default: null, index: true }) brandId?: Types.ObjectId | null;
  @Prop({ type: [String], default: [], set: normalizeStoredMediaReferences }) gallery!: string[];
  @Prop({ type: [productAttributeSchema], default: [] }) attributes!: ProductAttributeRecord[];
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30, match: /^[a-z0-9][a-z0-9-]{0,29}$/ })
  baseUnitCode!: string;
  @Prop({ type: [String], default: [] }) alternativeUnitCodes!: string[];
  @Prop({ trim: true, uppercase: true, maxlength: 2, match: /^[A-Z]{2}$/ }) originCountryCode?: string;
  @Prop({ type: Boolean, default: false }) isPublished!: boolean;
  @Prop({ type: Date, default: null }) publishedAt?: Date | null;
  @Prop({ type: productPhysicalSchema, default: undefined }) physical?: ProductPhysicalRecord;
  @Prop({ type: Date, default: null }) archivedAt?: Date | null;
}
export const ProductSchema = SchemaFactory.createForClass(ProductRecord);
ProductSchema.index({ name: 'text', title: 'text', shortDescription: 'text', description: 'text' }, { name: 'product_catalog_text' });
ProductSchema.index({ categoryId: 1, 'attributes.key': 1, 'attributes.value': 1, isActive: 1, isPublished: 1 }, { name: 'product_category_attribute_filter' });
ProductSchema.index({ sku: 1 }, { unique: true, name: 'uniq_product_sku' });
ProductSchema.index({ slug: 1 }, { unique: true, name: 'uniq_product_slug' });
ProductSchema.index({ barcode: 1 }, { unique: true, sparse: true, name: 'uniq_product_barcode' });
ProductSchema.index({ categoryId: 1, isActive: 1, isPublished: 1 }, { name: 'product_category_public' });
ProductSchema.index({ brandId: 1, isActive: 1 }, { name: 'product_brand_active' });
ProductSchema.index({ masterProductId: 1, isActive: 1 }, { name: 'product_variants' });
ProductSchema.pre('validate', function () {
  if (this.kind === ProductKind.MASTER && this.masterProductId != null) {
    this.invalidate('masterProductId', 'A master product cannot reference another product.');
  }
  if (this.kind === ProductKind.VARIANT && this.masterProductId == null) {
    this.invalidate('masterProductId', 'A variant must reference its master product.');
  }
  const physical = this.physical;
  if ((physical?.temperatureMinC == null) !== (physical?.temperatureMaxC == null)) {
    this.invalidate('physical.temperatureMinC', 'Provide both minimum and maximum transport temperatures.');
  }
  if (physical?.temperatureMinC != null && physical?.temperatureMaxC != null && physical.temperatureMinC > physical.temperatureMaxC) {
    this.invalidate('physical.temperatureMinC', 'Minimum transport temperature cannot exceed maximum temperature.');
  }
});

@Schema({ collection: 'tags', timestamps: true, versionKey: false, strict: 'throw' })
export class TagRecord {
  @Prop({ required: true, trim: true, maxlength: 60 }) name!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 100, match: safeSlug }) key!: string;
  @Prop({ type: String, enum: Object.values(TagScope), default: TagScope.GENERAL }) scope!: TagScope;
  @Prop({ trim: true, maxlength: 300 }) description?: string;
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export const TagSchema = SchemaFactory.createForClass(TagRecord);
TagSchema.index({ key: 1 }, { unique: true, name: 'uniq_tag_key' });
TagSchema.index({ scope: 1, isActive: 1, name: 1 }, { name: 'tag_scope_active' });

@Schema({ collection: 'units', timestamps: true, versionKey: false, strict: 'throw' })
export class UnitRecord {
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30, match: /^[a-z0-9][a-z0-9-]{0,29}$/ })
  code!: string;
  @Prop({ required: true, trim: true, maxlength: 24 }) symbol!: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) nameFa!: string;
  @Prop({ trim: true, maxlength: 80 }) nameEn?: string;
  @Prop({ type: String, enum: Object.values(UnitDimension), required: true }) dimension!: UnitDimension;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30 }) baseUnitCode!: string;
  @Prop({ type: Number, required: true, min: Number.MIN_VALUE, default: 1 }) factorToBase!: number;
  @Prop({ type: Boolean, default: false }) isBase!: boolean;
  @Prop({ type: Number, min: 0, max: 6, default: 3 }) decimalPlaces!: number;
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export const UnitSchema = SchemaFactory.createForClass(UnitRecord);
UnitSchema.index({ code: 1 }, { unique: true, name: 'uniq_unit_code' });
UnitSchema.index({ dimension: 1, isActive: 1 }, { name: 'unit_dimension_active' });
UnitSchema.pre('validate', function () {
  if (this.isBase && (this.baseUnitCode !== this.code || this.factorToBase !== 1)) {
    this.invalidate('factorToBase', 'A base unit must reference itself with factor 1.');
  }
  if (!this.isBase && this.baseUnitCode === this.code) {
    this.invalidate('baseUnitCode', 'A non-base unit must reference a different base unit.');
  }
});

@Schema({ collection: 'unit_conversions', timestamps: true, versionKey: false, strict: 'throw' })
export class UnitConversionRecord {
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30 }) fromCode!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 30 }) toCode!: string;
  @Prop({ required: true, type: Number, min: Number.MIN_VALUE }) factor!: number;
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true }) createdBy!: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
export const UnitConversionSchema = SchemaFactory.createForClass(UnitConversionRecord);
UnitConversionSchema.index({ fromCode: 1, toCode: 1 }, { unique: true, name: 'uniq_unit_conversion_pair' });
UnitConversionSchema.index({ toCode: 1, isActive: 1 }, { name: 'unit_conversion_reverse_lookup' });

@Schema({ collection: 'category_attribute_definitions', timestamps: true, versionKey: false, strict: 'throw' })
export class CategoryAttributeDefinitionRecord {
 @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) categoryId!: Types.ObjectId;
 @Prop({ required: true, trim: true, lowercase: true, maxlength: 80, match: /^[a-z0-9][a-z0-9._-]*$/ }) key!: string;
 @Prop({ required: true, trim: true, maxlength: 100 }) label!: string;
 @Prop({ required: true, enum: ['text','number','boolean','select','multiselect','range'] }) type!: string;
 @Prop({ type: [String], default: [] }) options!: string[];
 @Prop({ type: Boolean, default: false }) required!: boolean;
 @Prop({ type: Boolean, default: true }) isFilterable!: boolean;
 @Prop({ type: Boolean, default: false }) isVariantAxis!: boolean;
 @Prop({ type: Number, default: 0, min: 0, max: 10000 }) sortOrder!: number;
 @Prop({ trim: true, maxlength: 30 }) unitCode?: string;
 @Prop({ type: MongoSchema.Types.Mixed, default: null }) validation?: Record<string, unknown> | null;
 @Prop({ type: Boolean, default: true }) isActive!: boolean;
}
export const CategoryAttributeDefinitionSchema = SchemaFactory.createForClass(CategoryAttributeDefinitionRecord);
CategoryAttributeDefinitionSchema.index({ categoryId: 1, key: 1 }, { unique: true, name: 'uniq_category_attribute_key' });
CategoryAttributeDefinitionSchema.index({ categoryId: 1, isFilterable: 1, isActive: 1, sortOrder: 1 });
