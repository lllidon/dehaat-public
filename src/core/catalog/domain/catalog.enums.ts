export enum CatalogEntryStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum ProductKind {
  MASTER = 'master',
  VARIANT = 'variant',
}

/** Fixed, system-wide product quality classification. Independent of category filters and product prices. */
export const PRODUCT_QUALITY_OPTIONS = [
  { code: '1', label: 'کیفیت عالی', sortOrder: 1, isActive: true },
  { code: '2', label: 'کیفیت خوب', sortOrder: 2, isActive: true },
  { code: '3', label: 'کیفیت متوسط', sortOrder: 3, isActive: true },
  { code: '4', label: 'مخصوص آبگیری', sortOrder: 4, isActive: true },
] as const;

export type ProductQualityCode = typeof PRODUCT_QUALITY_OPTIONS[number]['code'];

export function getProductQualityLabel(code: string): string | undefined {
  return PRODUCT_QUALITY_OPTIONS.find((option) => option.code === String(code).trim().toUpperCase())?.label;
}

export enum ProductAttributeType {
  TEXT = 'text',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  SELECT = 'select',
  MULTISELECT = 'multiselect',
  RANGE = 'range',
}

export enum UnitDimension {
  MASS = 'mass',
  VOLUME = 'volume',
  LENGTH = 'length',
  AREA = 'area',
  COUNT = 'count',
  TIME = 'time',
  TEMPERATURE = 'temperature',
  PACKAGE = 'package',
}

export enum TagScope {
  GENERAL = 'general',
  CATEGORY = 'category',
  BRAND = 'brand',
  PRODUCT = 'product',
}
