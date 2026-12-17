import { NextResponse } from 'next/server';
import { readCatalogProducts, type CatalogProduct } from '@/lib/catalog';
import {
  readMarketplaceCatalogOffers,
  type MarketplaceCatalogOffer,
} from '@/lib/marketplace-catalog';

export const dynamic = 'force-dynamic';

type PriceRange = {
  minPriceRial: number;
  maxPriceRial: number;
};

let priceRangeCache: { expiresAt: number; value: PriceRange } | null = null;

async function readAllCatalogProducts(): Promise<CatalogProduct[]> {
  const first = await readCatalogProducts({ page: 1, limit: 100, sort: 'newest' });
  const pages = Math.max(1, Number(first.pages) || 1);
  if (pages > 50) {
    throw new Error('تعداد صفحات محصولات برای محاسبه محدوده قیمت بیش از حد مجاز است.');
  }

  const items = [...first.items];
  const concurrency = 5;
  for (let page = 2; page <= pages; page += concurrency) {
    const batch = Array.from(
      { length: Math.min(concurrency, pages - page + 1) },
      (_, index) => page + index,
    );
    const results = await Promise.all(batch.map(currentPage =>
      readCatalogProducts({ page: currentPage, limit: 100, sort: 'newest' }),
    ));
    for (const result of results) items.push(...result.items);
  }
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
  const offerUnitToBase = unitConversionFactor(offer.unitCode, productBaseUnitCode);
  if (offerUnitToBase === null || offerUnitToBase <= 0) return null;
  return 1 / offerUnitToBase;
}

async function calculatePriceRange(): Promise<PriceRange> {
  const [products, marketplace] = await Promise.all([
    readAllCatalogProducts(),
    readMarketplaceCatalogOffers(),
  ]);
  const productsById = new Map(products.map(product => [product._id, product] as [string, CatalogProduct]));
  let minPriceRial = Number.POSITIVE_INFINITY;
  let maxPriceRial = 0;

  for (const offer of marketplace.items) {
    const product = productsById.get(offer.productId);
    if (!product) continue;
    const ratio = offerPriceRatio(offer, product.baseUnitCode);
    if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) continue;

    const rows: Array<{ qualityCode: string; availableQuantity?: number; priceAmount?: number }> =
      Array.isArray(offer.qualityStocks) && offer.qualityStocks.length
        ? offer.qualityStocks
        : Object.entries(offer.availableByQuality ?? {}).map(([qualityCode, availableQuantity]) => ({
            qualityCode,
            availableQuantity,
          }));

    for (const stock of rows) {
      const available = Number(stock.availableQuantity ?? offer.availableByQuality?.[stock.qualityCode] ?? 0);
      if (!Number.isFinite(available) || available <= 0) continue;
      const priceAmount = Number(stock.priceAmount ?? offer.priceAmount ?? offer.basePriceAmount);
      if (!Number.isSafeInteger(priceAmount) || priceAmount <= 0) continue;
      const pricePerBaseUnit = Math.ceil(priceAmount * ratio);
      if (!Number.isSafeInteger(pricePerBaseUnit) || pricePerBaseUnit <= 0) continue;
      minPriceRial = Math.min(minPriceRial, pricePerBaseUnit);
      maxPriceRial = Math.max(maxPriceRial, pricePerBaseUnit);
    }
  }

  return {
    minPriceRial: Number.isFinite(minPriceRial) ? minPriceRial : 0,
    maxPriceRial,
  };
}

async function readPriceRange(): Promise<PriceRange> {
  if (priceRangeCache && priceRangeCache.expiresAt > Date.now()) return priceRangeCache.value;
  const value = await calculatePriceRange();
  priceRangeCache = { expiresAt: Date.now() + 30_000, value };
  return value;
}

export async function GET() {
  try {
    const range = await readPriceRange();
    return NextResponse.json(range, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'دریافت محدوده قیمت ناموفق بود.';
    return NextResponse.json({ message }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
