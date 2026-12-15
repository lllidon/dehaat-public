export enum CatalogEntryStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum ProductKind {
  MASTER = 'master',
  VARIANT = 'variant',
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
