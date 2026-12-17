import { NextRequest, NextResponse } from 'next/server';
import { readCatalogProducts, type CatalogProduct } from '@/lib/catalog';
import { readMarketplaceCatalogOffers, type MarketplaceCatalogOffer } from '@/lib/marketplace-catalog';

export const dynamic = 'force-dynamic';

const QUALITY_CODES = new Set(['1', '2', '3', '4']);

type ProductFilters = {
  search?: string;
  categoryIds?: string;
  unitCode?: string;
  sort?: 'name' | 'newest';
};

const catalogProductCache = new Map<string, { expiresAt: number; items: CatalogProduct[] }>();

async function readAllCatalogProducts(filters: ProductFilters): Promise<CatalogProduct[]> {
  const cacheKey = JSON.stringify(filters);
  const cached = catalogProductCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.items;

  const first = await readCatalogProducts({ ...filters, page: 1, limit: 100 });
  const pages = Math.max(1, Number(first.pages) || 1);
  if (pages > 50) {
    throw new Error('تعداد محصولات کاتالوگ برای اعمال فیلتر قیمت و کیفیت بیش از حد مجاز است.');
  }

  const items = [...first.items];
  const concurrency = 5;
  for (let page = 2; page <= pages; page += concurrency) {
    const batch = Array.from(
      { length: Math.min(concurrency, pages - page + 1) },
      (_, index) => page + index,
    );
    const results = await Promise.all(batch.map(currentPage =>
      readCatalogProducts({ ...filters, page: currentPage, limit: 100 }),
    ));
    for (const result of results) items.push(...result.items);
  }
  if (catalogProductCache.size >= 30) {
    const oldestKey = catalogProductCache.keys().next().value;
    if (oldestKey) catalogProductCache.delete(oldestKey);
  }
  catalogProductCache.set(cacheKey, { expiresAt: Date.now() + 15000, items });
  return items;
}

function unitConversionFactor(unitCode: string, baseUnitCode: string): number | null {
  const unit = String(unitCode || '').toLowerCase();
  const base = String(baseUnitCode || '').toLowerCase();
  if (!unit || !base) return null;
  if (unit === base) return 1;
  const massToGram: Record<string, number> = { g: 1, kg: 1000, ton: 1000000 };
  if (massToGram[unit] && massToGram[base]) return massToGram[unit] / massToGram[base];
  const volumeToMl: Record<string, number> = { ml: 1, l: 1000 };
  if (volumeToMl[unit] && volumeToMl[base]) return volumeToMl[unit] / volumeToMl[base];
  return null;
}

function offerPriceRatio(offer: MarketplaceCatalogOffer, productBaseUnitCode: string): number | null {
  const selectedCode = String(productBaseUnitCode || '').trim().toLowerCase();
  const secondaryCode = String(offer.secondaryUnitCode || '').trim().toLowerCase();
  if (selectedCode && secondaryCode && selectedCode === secondaryCode) {
    const numerator = Number(offer.secondaryToBaseNumerator);
    const denominator = Number(offer.secondaryToBaseDenominator);
    if (!Number.isSafeInteger(numerator) || numerator <= 0 ||
        !Number.isSafeInteger(denominator) || denominator <= 0) return null;
    return numerator / denominator;
  }
  const selectedUnitToBase = unitConversionFactor(productBaseUnitCode, productBaseUnitCode);
  const offerUnitToBase = unitConversionFactor(offer.unitCode, productBaseUnitCode);
  if (selectedUnitToBase === null || offerUnitToBase === null || offerUnitToBase <= 0) return null;
  return selectedUnitToBase / offerUnitToBase;
}

function offerMatchesFilters(
  offer: MarketplaceCatalogOffer,
  productBaseUnitCode: string,
  qualityCode: string,
  minPrice?: number,
  maxPrice?: number,
): boolean {
  const rows = Array.isArray(offer.qualityStocks) && offer.qualityStocks.length
    ? offer.qualityStocks
    : Object.entries(offer.availableByQuality ?? {}).map(([code, availableQuantity]) => ({
        qualityCode: code,
        availableQuantity,
      }));
  const relevantRows = rows.filter(stock => {
    const code = String(stock.qualityCode ?? '').trim().toUpperCase();
    const available = Number(stock.availableQuantity ?? offer.availableByQuality?.[code] ?? 0);
    return QUALITY_CODES.has(code) &&
      (!qualityCode || code === qualityCode) &&
      Number.isFinite(available) && available > 0;
  });
  if (!relevantRows.length) return false;
  if (minPrice === undefined && maxPrice === undefined) return true;

  const ratio = offerPriceRatio(offer, productBaseUnitCode);
  if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) return false;
  return relevantRows.some(stock => {
    const priceAmount = Number(stock.priceAmount ?? offer.priceAmount ?? offer.basePriceAmount);
    if (!Number.isSafeInteger(priceAmount) || priceAmount <= 0) return false;
    const pricePerBaseUnit = Math.ceil(priceAmount * ratio);
    return (minPrice === undefined || pricePerBaseUnit >= minPrice) &&
      (maxPrice === undefined || pricePerBaseUnit <= maxPrice);
  });
}

async function readFilteredCatalog(params: {
  page: number;
  limit: number;
  filters: ProductFilters;
  qualityCode: string;
  minPrice?: number;
  maxPrice?: number;
}) {
  const [products, marketplace] = await Promise.all([
    readAllCatalogProducts(params.filters),
    readMarketplaceCatalogOffers(),
  ]);
  const offersByProduct = new Map<string, MarketplaceCatalogOffer[]>();
  for (const offer of marketplace.items) {
    const rows = offersByProduct.get(offer.productId) ?? [];
    rows.push(offer);
    offersByProduct.set(offer.productId, rows);
  }

  const filtered = products.filter(product =>
    (offersByProduct.get(product._id) ?? []).some(offer =>
      offerMatchesFilters(offer, product.baseUnitCode, params.qualityCode, params.minPrice, params.maxPrice),
    ),
  );
  const total = filtered.length;
  const start = (params.page - 1) * params.limit;
  return {
    items: filtered.slice(start, start + params.limit),
    total,
    page: params.page,
    limit: params.limit,
    pages: Math.ceil(total / params.limit),
    warnings: marketplace.warnings,
    sources: marketplace.sources,
  };
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const limit = Math.min(48, Math.max(1, Number(params.get('limit')) || 12));
  const qualityCode = params.get('qualityCode')?.trim() || '';
  const minPriceRaw = params.get('minPrice');
  const maxPriceRaw = params.get('maxPrice');
  const hasMarketplaceFilters = Boolean(qualityCode || minPriceRaw?.trim() || maxPriceRaw?.trim());

  if (qualityCode && !QUALITY_CODES.has(qualityCode)) {
    return NextResponse.json({ message: 'سطح کیفیت انتخاب‌شده معتبر نیست.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const minPrice = minPriceRaw?.trim() ? Number(minPriceRaw) : undefined;
  const maxPrice = maxPriceRaw?.trim() ? Number(maxPriceRaw) : undefined;
  if ((minPrice !== undefined && (!Number.isSafeInteger(minPrice) || minPrice < 0)) ||
      (maxPrice !== undefined && (!Number.isSafeInteger(maxPrice) || maxPrice < 0)) ||
      (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)) {
    return NextResponse.json({ message: 'محدوده قیمت معتبر نیست؛ حداقل باید از حداکثر بیشتر نباشد.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const filters: ProductFilters = {
    search: params.get('search') || undefined,
    categoryIds: params.get('categoryIds') || undefined,
    unitCode: params.get('unitCode') || undefined,
    sort: params.get('sort') === 'newest' ? 'newest' : 'name',
  };

  try {
    if (hasMarketplaceFilters) {
      const result = await readFilteredCatalog({ page, limit, filters, qualityCode, minPrice, maxPrice });
      return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
    }
    const result = await readCatalogProducts({ page, limit, ...filters });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ارتباط با کاتالوگ دهات برقرار نشد.';
    return NextResponse.json({ message }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
