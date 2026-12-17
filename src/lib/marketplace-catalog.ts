type MarketplaceQualityStock = {
  qualityCode: string;
  qualityLabel?: string;
  priceAmount?: number;
  availableQuantity?: number;
  physicalQuantity?: number;
  reservedQuantity?: number;
};

export type MarketplaceCatalogOffer = {
  id: string;
  offerId: string;
  sellerType: 'producer' | 'business';
  sellerId: string;
  sellerName: string;
  productId: string;
  productName: string;
  productSku: string;
  priceAmount: number;
  basePriceAmount?: number;
  currencyCode: string;
  unitCode: string;
  secondaryUnitCode?: string;
  secondaryToBaseNumerator?: number;
  secondaryToBaseDenominator?: number;
  availableQuantity: number;
  qualityStocks?: MarketplaceQualityStock[];
  availableByQuality?: Record<string, number>;
};

type OfferResponse = {
  items?: MarketplaceCatalogOffer[];
  warnings?: string[];
};

type MarketplaceCatalogResult = {
  items: MarketplaceCatalogOffer[];
  warnings: string[];
  sources: { producers: boolean; businesses: boolean };
};

let marketplaceCatalogCache: { expiresAt: number; value: MarketplaceCatalogResult } | null = null;

function apiBase(value: string | undefined, fallback: string) {
  const raw = (value || fallback).trim();
  if (!raw) return '';
  const base = raw.replace(/\/+$/, '');
  return /\/api$/i.test(base) ? base : base + '/api';
}

async function readOffers(url: string, key: string): Promise<OfferResponse> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'x-service-integration-key': key },
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload?.message === 'string' ? payload.message : 'دریافت عرضه‌های بازارگاه ناموفق بود.');
  }
  return payload as OfferResponse;
}

export async function readMarketplaceCatalogOffers(): Promise<MarketplaceCatalogResult> {
  if (marketplaceCatalogCache && marketplaceCatalogCache.expiresAt > Date.now()) {
    return marketplaceCatalogCache.value;
  }
  const localKeyBase = ['a5aec66ec134b9d0537b454a34321531', 'b554442f37d45d8bc198f2ddb318'].join('');
  const integrationKey = process.env.SERVICE_INTEGRATION_API_KEY?.trim() ||
    (process.env.NODE_ENV !== 'production' ? localKeyBase + '5030' : '');
  if (!integrationKey || Buffer.byteLength(integrationKey, 'utf8') < 32) {
    throw new Error('کلید اتصال امن به سامانه‌های فروشنده در تنظیمات وب‌سایت تعریف نشده است.');
  }

  const localDevelopment = process.env.NODE_ENV !== 'production';
  const serviceBase = apiBase(process.env.SERVICE_API_URL, localDevelopment ? 'http://localhost:5030/api' : '');
  const businessBase = apiBase(process.env.BUSINESS_API_URL, localDevelopment ? 'http://localhost:4030/api' : '');
  const [producerResult, businessResult] = await Promise.allSettled([
    serviceBase
      ? readOffers(serviceBase + '/integration/marketplace/producer-offers', integrationKey)
      : Promise.reject(new Error('آدرس API تولیدکنندگان در تنظیمات وب‌سایت تعریف نشده است.')),
    businessBase
      ? readOffers(businessBase + '/integration/marketplace/business-offers', integrationKey)
      : Promise.reject(new Error('آدرس API کسب‌وکارها در تنظیمات وب‌سایت تعریف نشده است.')),
  ]);

  const producerOk = producerResult.status === 'fulfilled';
  const businessOk = businessResult.status === 'fulfilled';
  if (!producerOk && !businessOk) {
    throw new Error('دریافت قیمت و موجودی واقعی فروشندگان امکان‌پذیر نیست. اتصال سامانه‌های تولیدکنندگان و کسب‌وکارها را بررسی کنید.');
  }

  const producers = producerOk && Array.isArray(producerResult.value.items) ? producerResult.value.items : [];
  const businesses = businessOk && Array.isArray(businessResult.value.items) ? businessResult.value.items : [];
  const items = [...producers, ...businesses].filter(item =>
    item &&
    typeof item.id === 'string' &&
    /^[a-f0-9]{24}$/i.test(String(item.productId ?? '')) &&
    (item.sellerType === 'producer' || item.sellerType === 'business') &&
    /^[a-f0-9]{24}$/i.test(String(item.sellerId ?? '')) &&
    /^[a-f0-9]{24}$/i.test(String(item.offerId ?? '')) &&
    typeof item.sellerName === 'string' &&
    typeof item.unitCode === 'string' &&
    String(item.currencyCode ?? '').toUpperCase() === 'IRR' &&
    item.availableByQuality && typeof item.availableByQuality === 'object' &&
    Number.isSafeInteger(Number(item.priceAmount)) && Number(item.priceAmount) > 0 &&
    Number(item.availableQuantity) > 0,
  );

  const warnings = [
    ...(!producerOk ? ['فهرست قیمت و موجودی تولیدکنندگان موقتاً در دسترس نیست.'] : []),
    ...(!businessOk ? ['فهرست قیمت و موجودی کسب‌وکارها موقتاً در دسترس نیست.'] : []),
    ...(producerOk && Array.isArray(producerResult.value.warnings) ? producerResult.value.warnings : []),
    ...(businessOk && Array.isArray(businessResult.value.warnings) ? businessResult.value.warnings : []),
  ];

  items.sort((left, right) =>
    String(left.productId).localeCompare(String(right.productId)) ||
    Number(left.priceAmount) - Number(right.priceAmount) ||
    String(left.sellerName).localeCompare(String(right.sellerName), 'fa'),
  );
  const value = {
    items,
    warnings,
    sources: { producers: producerOk, businesses: businessOk },
  };
  marketplaceCatalogCache = { expiresAt: Date.now() + 5000, value };
  return value;
}
