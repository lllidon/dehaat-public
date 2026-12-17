import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type MarketplaceQualityStock = {
  qualityCode: string;
  qualityLabel: string;
  lineSku?: string;
  priceAmount?: number;
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
};

type MarketplaceOffer = {
  id: string;
  offerId: string;
  sellerType: 'producer' | 'business';
  sellerId: string;
  sellerName: string;
  sellerCode?: string;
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
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  qualityCode?: string;
  qualityLabel?: string;
  lineSku?: string;
  qualityStocks?: MarketplaceQualityStock[];
  availableByQuality?: Record<string, number>;
  location?: {
    warehouseName?: string;
    address?: string;
    city?: string;
    province?: string;
    latitude?: number;
    longitude?: number;
  };
  locations?: Array<{
    name?: string;
    provinceCode?: string;
    cityCode?: string;
    latitude: number;
    longitude: number;
  }>;
};

type OfferResponse = { items?: MarketplaceOffer[]; total?: number; warnings?: string[] };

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
    throw new Error(typeof payload?.message === 'string' ? payload.message : 'دریافت عرضه‌ها از سامانه فروشنده ناموفق بود.');
  }
  return payload as OfferResponse;
}

function groupProducerOffers(offers: MarketplaceOffer[]): MarketplaceOffer[] {
  const producers = new Map<string, MarketplaceOffer>();
  const businesses: MarketplaceOffer[] = [];

  for (const offer of offers) {
    if (offer.sellerType !== 'producer') {
      businesses.push({
        ...offer,
        basePriceAmount: Number(offer.basePriceAmount ?? offer.priceAmount),
      });
      continue;
    }

    const key = `${offer.sellerId}:${offer.offerId}`;
    const current = producers.get(key);
    const incomingStocks: MarketplaceQualityStock[] = offer.qualityStocks?.length
      ? offer.qualityStocks
      : [{
          qualityCode: String(offer.qualityCode ?? '0').trim().toUpperCase(),
          qualityLabel: String(offer.qualityLabel ?? 'طبقه‌بندی‌نشده'),
          lineSku: offer.lineSku,
          priceAmount: Number(offer.priceAmount),
          physicalQuantity: Number(offer.physicalQuantity ?? 0),
          reservedQuantity: Number(offer.reservedQuantity ?? 0),
          availableQuantity: Number(offer.availableQuantity ?? 0),
        }];

    const merged = new Map<string, MarketplaceQualityStock>();
    for (const stock of current?.qualityStocks ?? []) {
      merged.set(String(stock.qualityCode).trim().toUpperCase(), stock);
    }
    for (const stock of incomingStocks) {
      const qualityCode = String(stock.qualityCode ?? '0').trim().toUpperCase();
      merged.set(qualityCode, {
        ...stock,
        qualityCode,
        qualityLabel: String(stock.qualityLabel ?? (qualityCode === '0' ? 'طبقه‌بندی‌نشده' : `کیفیت ${qualityCode}`)),
        ...(Number.isSafeInteger(Number(stock.priceAmount)) && Number(stock.priceAmount) > 0
          ? { priceAmount: Number(stock.priceAmount) }
          : {}),
        lineSku: stock.lineSku || `${offer.productSku}${qualityCode}`,
        physicalQuantity: Math.max(0, Number(stock.physicalQuantity ?? 0)),
        reservedQuantity: Math.max(0, Number(stock.reservedQuantity ?? 0)),
        availableQuantity: Math.max(0, Number(stock.availableQuantity ?? 0)),
      });
    }

    const qualityStocks = [...merged.values()].sort((left, right) => {
      const order = ['1', '2', '3', '4'];
      const leftIndex = order.indexOf(left.qualityCode);
      const rightIndex = order.indexOf(right.qualityCode);
      return (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
    });

    producers.set(key, {
      ...(current ?? offer),
      id: `producer:${offer.sellerId}:${offer.offerId}`,
      qualityStocks,
    });
  }

  const normalizedProducers = [...producers.values()].map(offer => {
    const qualityStocks = offer.qualityStocks ?? [];
    const baseStock = qualityStocks.find(stock => stock.qualityCode === '1' && Number(stock.priceAmount) > 0)
      ?? qualityStocks.find(stock => Number(stock.priceAmount) > 0);
    const sourceBasePrice = Number(offer.basePriceAmount);
    const basePriceAmount = Number.isSafeInteger(sourceBasePrice) && sourceBasePrice > 0
      ? sourceBasePrice
      : Number(baseStock?.priceAmount ?? offer.priceAmount);
    const physicalQuantity = qualityStocks.reduce((sum, stock) => sum + Number(stock.physicalQuantity ?? 0), 0);
    const reservedQuantity = qualityStocks.reduce((sum, stock) => sum + Number(stock.reservedQuantity ?? 0), 0);
    const availableQuantity = qualityStocks.reduce((sum, stock) => sum + Number(stock.availableQuantity ?? 0), 0);

    return {
      ...offer,
      priceAmount: basePriceAmount,
      basePriceAmount,
      physicalQuantity,
      reservedQuantity,
      availableQuantity,
      availableByQuality: Object.fromEntries(
        qualityStocks.map(stock => [stock.qualityCode, Number(stock.availableQuantity ?? 0)] as const),
      ),
    };
  });

  return [...normalizedProducers, ...businesses];
}

export async function GET(request: NextRequest) {
  const coreProductId = request.nextUrl.searchParams.get('coreProductId')?.trim() ?? '';
  if (!/^[a-f\d]{24}$/i.test(coreProductId)) {
    return NextResponse.json({ message: 'شناسه محصول مرجع معتبر نیست.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const localKeyBase = ['a5aec66ec134b9d0537b454a34321531', 'b554442f37d45d8bc198f2ddb318'].join('');
  const integrationKey = process.env.SERVICE_INTEGRATION_API_KEY?.trim() ||
    (process.env.NODE_ENV !== 'production' ? localKeyBase + '5030' : '');
  if (!integrationKey || Buffer.byteLength(integrationKey, 'utf8') < 32) {
    return NextResponse.json(
      { message: 'کلید اتصال امن به سامانه‌های فروشنده در تنظیمات وب‌سایت تعریف نشده است.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const localDevelopment = process.env.NODE_ENV !== 'production';
  const serviceBase = apiBase(process.env.SERVICE_API_URL, localDevelopment ? 'http://localhost:5030/api' : '');
  const businessBase = apiBase(process.env.BUSINESS_API_URL, localDevelopment ? 'http://localhost:4030/api' : '');
  const [producerResult, businessResult] = await Promise.allSettled([
    serviceBase
      ? readOffers(serviceBase + '/integration/marketplace/producer-offers/' + encodeURIComponent(coreProductId), integrationKey)
      : Promise.reject(new Error('آدرس API سرویس‌دهندگان در تنظیمات وب‌سایت تعریف نشده است.')),
    businessBase
      ? readOffers(businessBase + '/integration/marketplace/business-offers/' + encodeURIComponent(coreProductId), integrationKey)
      : Promise.reject(new Error('آدرس API کسب‌وکارها در تنظیمات وب‌سایت تعریف نشده است.')),
  ]);

  const producerOk = producerResult.status === 'fulfilled';
  const businessOk = businessResult.status === 'fulfilled';
  if (!producerOk && !businessOk) {
    return NextResponse.json(
      { message: 'در حال حاضر دریافت فهرست فروشندگان از سامانه‌های تولیدکنندگان و کسب‌وکارها امکان‌پذیر نیست.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const producers = producerOk && Array.isArray(producerResult.value.items) ? producerResult.value.items : [];
  const businesses = businessOk && Array.isArray(businessResult.value.items) ? businessResult.value.items : [];
  const eligibleItems = [...producers, ...businesses].filter(item =>
    item &&
    typeof item.id === 'string' &&
    item.productId === coreProductId &&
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
  const items = groupProducerOffers(eligibleItems).sort((left, right) =>
    Number(left.basePriceAmount ?? left.priceAmount) - Number(right.basePriceAmount ?? right.priceAmount) ||
    Number(right.availableQuantity) - Number(left.availableQuantity) ||
    left.sellerName.localeCompare(right.sellerName, 'fa'),
  );

  const warnings = [
    ...(!producerOk ? ['فهرست تولیدکنندگان موقتاً در دسترس نیست.'] : []),
    ...(!businessOk ? ['فهرست کسب‌وکارها موقتاً در دسترس نیست.'] : []),
    ...(producerOk && Array.isArray(producerResult.value.warnings) ? producerResult.value.warnings : []),
    ...(businessOk && Array.isArray(businessResult.value.warnings) ? businessResult.value.warnings : []),
  ];
  return NextResponse.json({
    items,
    total: items.length,
    sources: { producers: producerOk, businesses: businessOk },
    warnings,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
