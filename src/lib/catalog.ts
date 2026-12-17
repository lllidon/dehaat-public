export type CatalogQualityOption = {
  code: string;
  label: string;
  sortOrder?: number;
  isActive?: boolean;
};

export type CatalogCategory = {
  _id: string;
  name: string;
  slug: string;
  code: string;
  parentId?: string | { qualityLevels?: CatalogQualityOption[] } | null;
  level?: number;
  qualityLevels?: CatalogQualityOption[];
  sortOrder?: number;
  imageUrl?: string;
  thumbnailUrl?: string;
  shortDescription?: string;
};

export type CatalogBrand = {
  _id: string;
  name: string;
  slug: string;
  code: string;
  countryCode?: string;
  manufacturerName?: string;
};

export type CatalogAttribute = {
  key: string;
  label: string;
  value: string;
  valueType?: string;
  unitCode?: string;
};

export type CatalogProduct = {
  _id: string;
  name: string;
  title?: string;
  metaTitle?: string;
  metaDescription?: string;
  slug: string;
  sku: string;
  barcode?: string;
  shortDescription?: string;
  description?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  imageAlt?: string;
  gallery?: string[];
  categoryId: string | CatalogCategory;
  brandId?: string | CatalogBrand | null;
  baseUnitCode: string;
  alternativeUnitCodes?: string[];
  originCountryCode?: string;
  attributes?: CatalogAttribute[];
  physical?: {
    standardDensityKgM3?: number;
    shippingWeightG?: number;
    requiresRefrigeration?: boolean;
    temperatureMinC?: number;
    temperatureMaxC?: number;
    fragile?: boolean;
    shippingDimensions?: { lengthMm: number; widthMm: number; heightMm: number };
  };
  variants?: CatalogProduct[];
  isPublished?: boolean;
  createdAt?: string;
  updatedAt?: string;
  sortOrder?: number;
  kind?: string;
  qualityOptions?: CatalogQualityOption[];
};

export type CatalogList<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  warnings?: string[];
  sources?: { producers: boolean; businesses: boolean };
};

const CORE_API_BASE = (
  process.env.CORE_API_URL ||
  process.env.NEXT_PUBLIC_CORE_API_URL ||
  'http://localhost:6030/api'
).replace(/\/+$/, '');

function integrationHeaders() {
  const key = process.env.CORE_INTEGRATION_API_KEY;
  if (!key) throw new Error('CORE_INTEGRATION_API_KEY در تنظیمات وب‌سایت تعریف نشده است.');
  return { Accept: 'application/json', 'x-core-integration-key': key };
}

async function catalogRequest<T>(path: string, params?: URLSearchParams): Promise<T> {
  const suffix = params?.size ? `?${params.toString()}` : '';
  const response = await fetch(`${CORE_API_BASE}${path}${suffix}`, {
    headers: integrationHeaders(),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('، ') : payload?.message;
    throw new Error(message || `دریافت کاتالوگ دهات ناموفق بود (HTTP ${response.status}).`);
  }
  return payload as T;
}

export async function readCatalogCollection<T>(
  collection: 'products' | 'categories' | 'brands',
  params: Record<string, string | number | undefined> = {},
): Promise<CatalogList<T>> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return catalogRequest<CatalogList<T>>(`/internal/business-catalog/${collection}`, query);
}

export async function readCatalogProducts(params: {
  page?: number;
  limit?: number;
  search?: string;
  categoryIds?: string;
  brandId?: string;
  unitCode?: string;
  sort?: 'name' | 'newest';
} = {}) {
  return readCatalogCollection<CatalogProduct>('products', {
    page: params.page ?? 1,
    limit: params.limit ?? 12,
    publishedOnly: 'true',
    search: params.search,
    categoryIds: params.categoryIds,
    brandId: params.brandId,
    unitCode: params.unitCode,
    sort: params.sort ?? 'name',
  });
}

export async function readCatalogRootCategories(): Promise<CatalogCategory[]> {
  const firstPage = await readCatalogCollection<CatalogCategory>('categories', {
    page: 1,
    limit: 100,
    sort: 'name',
  });
  const pageCount = Math.max(1, Number(firstPage.pages) || 1);
  if (pageCount > 50) throw new Error('تعداد صفحات دسته‌بندی‌های کاتالوگ بیش از حد مجاز است.');

  const remainingPages = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) =>
      readCatalogCollection<CatalogCategory>('categories', {
        page: index + 2,
        limit: 100,
        sort: 'name',
      }),
    ),
  );

  return [firstPage, ...remainingPages]
    .flatMap(page => page.items)
    .filter(category => Number(category.level) === 1 && category.parentId == null)
    .sort((left, right) =>
      Number(left.sortOrder ?? 0) - Number(right.sortOrder ?? 0) ||
      left.name.localeCompare(right.name, 'fa'),
    )
    .map(category => ({
      ...category,
      imageUrl: catalogMediaUrl(category.imageUrl) || undefined,
      thumbnailUrl: catalogMediaUrl(category.thumbnailUrl) || undefined,
    }));
}

export async function readCatalogBootstrap() {
  const [categoriesResult, productsResult] = await Promise.allSettled([
    readCatalogCollection<CatalogCategory>('categories', { page: 1, limit: 100, sort: 'name' }),
    readCatalogProducts({ page: 1, limit: 12, sort: 'newest' }),
  ]);
  return {
    categories: categoriesResult.status === 'fulfilled' ? categoriesResult.value.items : [],
    products: productsResult.status === 'fulfilled' ? productsResult.value : { items: [], total: 0, page: 1, limit: 12, pages: 0 },
    unavailable: [categoriesResult, productsResult].some(result => result.status === 'rejected'),
  };
}

export async function readPublishedProduct(slug: string): Promise<CatalogProduct | null> {
  const encoded = encodeURIComponent(slug);
  const response = await fetch(`${CORE_API_BASE}/internal/business-catalog/products/slug/${encoded}`, {
    headers: integrationHeaders(),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('، ') : payload?.message;
    throw new Error(message || `دریافت محصول ناموفق بود (HTTP ${response.status}).`);
  }
  return payload as CatalogProduct;
}

export function catalogProductHref(product: Pick<CatalogProduct, 'slug' | 'sku'>) {
  return `/products/${encodeURIComponent(product.slug || product.sku)}`;
}

export function catalogMediaUrl(value?: string) {
  if (!value) return '';
  if (/^https?:\/\//i.test(value) || value.startsWith('data:') || value.startsWith('blob:')) return value;
  if (value.startsWith('/upload/')) {
    const apiBase = (process.env.NEXT_PUBLIC_CORE_API_URL || process.env.CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');
    const mediaBase = /^https?:\/\//i.test(apiBase) ? apiBase.replace(/\/api$/i, '') : 'http://localhost:6030';
    return mediaBase + value;
  }
  return value;
}

export function catalogProductImage(product: Pick<CatalogProduct, 'imageUrl' | 'thumbnailUrl' | 'gallery'>) {
  return catalogMediaUrl(product.thumbnailUrl || product.imageUrl || product.gallery?.[0]) || '/images/hero-grocery.jpg';
}

export function catalogId(value: string | { _id?: string } | null | undefined) {
  return typeof value === 'string' ? value : value?._id || '';
}

export function catalogName(value: string | { name?: string } | null | undefined) {
  return typeof value === 'string' ? value : value?.name || '';
}

export function catalogUnitName(code: string) {
  const units: Record<string, string> = {
    kg: 'کیلوگرم',
    g: 'گرم',
    ton: 'تن',
    l: 'لیتر',
    ml: 'میلی‌لیتر',
    piece: 'عدد',
    basket: 'سبد',
    box: 'جعبه',
    carton: 'کارتن',
  };
  return units[code] || code;
}
