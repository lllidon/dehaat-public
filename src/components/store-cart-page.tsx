'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft, ArrowRight, CheckCircle2, Clock3, CreditCard, Info, LoaderCircle, MapPin, Minus, Package,
  Plus, ShoppingCart, Trash2, Truck, Users, Wallet, X,
} from 'lucide-react';
import { useStoreCart, unitConversionFactor, type CartDeliveryMethod, type CartPaymentMethod, type StoreCartItem } from '@/components/store-cart-provider';
import { catalogUnitName } from '@/lib/catalog';
import WeeklyBasketCartSummary from '@/components/weekly-basket-cart-summary';

const checkoutEndpoint = '/api/customer/checkout/wallet';
const number = new Intl.NumberFormat('fa-IR');
const quantityNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 3 });
const moneyNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });

type CartMarketplaceOffer = {
  offerId: string;
  sellerType: 'producer' | 'business';
  sellerId: string;
  priceAmount: number;
  basePriceAmount?: number;
  currencyCode: string;
  unitCode: string;
  secondaryUnitCode?: string;
  secondaryToBaseNumerator?: number;
  secondaryToBaseDenominator?: number;
  availableQuantity: number;
  qualityStocks?: Array<{ qualityCode: string; priceAmount?: number; availableQuantity: number }>;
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
    city?: string;
    warehouseName?: string;
    latitude: number;
    longitude: number;
  }>;
};

type CartLinePricing = {
  status: 'ready' | 'loading' | 'no-seller' | 'missing' | 'unsupported' | 'quality-unavailable' | 'price-missing';
  unitPrice: number | null;
  lineTotal: number | null;
  currencyCode: string;
  availableQuantity: number | null;
};

function cartOfferUnitRatio(offer: CartMarketplaceOffer, unitCode: string, baseUnitCode: string): number | null {
  const selectedCode = String(unitCode ?? '').trim().toLocaleLowerCase();
  const secondaryCode = String(offer.secondaryUnitCode ?? '').trim().toLocaleLowerCase();
  if (selectedCode && secondaryCode && selectedCode === secondaryCode) {
    const numerator = Number(offer.secondaryToBaseNumerator);
    const denominator = Number(offer.secondaryToBaseDenominator);
    if (!Number.isSafeInteger(numerator) || numerator <= 0 ||
        !Number.isSafeInteger(denominator) || denominator <= 0) return null;
    const ratio = numerator / denominator;
    return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
  }
  return unitConversionFactor(unitCode, offer.unitCode || baseUnitCode);
}

function resolveCartLinePricing(
  item: StoreCartItem,
  offers: CartMarketplaceOffer[],
  loading: boolean,
): CartLinePricing {
  const empty = (status: CartLinePricing['status']): CartLinePricing => ({
    status, unitPrice: null, lineTotal: null, currencyCode: 'IRR', availableQuantity: null,
  });
  if (!item.sellerType || !item.sellerId || !item.offerId) return empty('no-seller');
  if (loading) return empty('loading');
  const offer = offers.find(candidate =>
    candidate.sellerType === item.sellerType &&
    candidate.sellerId === item.sellerId &&
    candidate.offerId === item.offerId,
  );
  if (!offer) return empty('missing');

  const unitFactor = cartOfferUnitRatio(offer, item.unitCode, item.baseUnitCode);
  if (unitFactor === null || unitFactor <= 0) return empty('unsupported');

  const qualityRows = Array.isArray(offer.qualityStocks) ? offer.qualityStocks : [];
  const qualityStock = qualityRows.find(stock => stock.qualityCode === item.qualityCode);
  const hasQualityRows = qualityRows.length > 0;
  const availabilityMap = offer.availableByQuality;
  const hasMappedQuality = Boolean(
    availabilityMap && Object.prototype.hasOwnProperty.call(availabilityMap, item.qualityCode),
  );
  const qualityExists = hasQualityRows ? Boolean(qualityStock) : availabilityMap ? hasMappedQuality : true;
  if (!qualityExists) return empty('quality-unavailable');

  const availableInOfferUnit = hasMappedQuality
    ? Math.max(0, Number(availabilityMap?.[item.qualityCode]) || 0)
    : qualityStock
      ? Math.max(0, Number(qualityStock.availableQuantity) || 0)
      : Math.max(0, Number(offer.availableQuantity) || 0);
  const sourcePrice = qualityStock?.priceAmount ?? (!hasQualityRows ? offer.basePriceAmount ?? offer.priceAmount : undefined);
  const basePrice = Number(sourcePrice);
  const unitPrice = Number.isFinite(basePrice) && basePrice > 0 ? Math.ceil(basePrice * unitFactor) : null;
  const availableQuantity = availableInOfferUnit / unitFactor;
  if (unitPrice === null) {
    return { ...empty('price-missing'), availableQuantity, currencyCode: offer.currencyCode };
  }
  return {
    status: 'ready',
    unitPrice,
    lineTotal: Math.ceil(unitPrice * item.quantity),
    currencyCode: offer.currencyCode,
    availableQuantity,
  };
}

function quantityStep(unitCode: string) {
  const steps: Record<string, number> = { ton: 0.001, kg: 0.1, g: 1, l: 0.1, ml: 1 };
  return steps[unitCode] || 1;
}

function currencyLabel(code: string) {
  return code === 'IRR' ? 'ریال' : code;
}

function haversineDistanceKm(
  fromLatitude: number,
  fromLongitude: number,
  toLatitude: number,
  toLongitude: number,
): number {
  const radians = (value: number) => value * Math.PI / 180;
  const latitudeDelta = radians(toLatitude - fromLatitude);
  const longitudeDelta = radians(toLongitude - fromLongitude);
  const value = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(fromLatitude)) * Math.cos(radians(toLatitude)) *
    Math.sin(longitudeDelta / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(Math.max(0, 1 - value)));
}

const distanceNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 });

function CartLine({
  item, pricing, setQuantity, setUnit, removeItem, offer,
}: {
  item: StoreCartItem;
  pricing: CartLinePricing;
  offer?: CartMarketplaceOffer;
  setQuantity: (id: string, quantity: number) => void;
  setUnit: (id: string, unitCode: string, currentFactorToBase?: number, nextFactorToBase?: number) => void;
  removeItem: (id: string) => void;
}) {
  const step = quantityStep(item.unitCode);
  const factorForUnit = (code: string) => offer
    ? cartOfferUnitRatio(offer, code, item.baseUnitCode)
    : unitConversionFactor(code, item.baseUnitCode);
  const unitOptions = [...new Set([
    ...item.unitOptions.map(unit => unit.code),
    ...(offer?.unitCode ? [offer.unitCode] : []),
    ...(offer?.secondaryUnitCode && factorForUnit(offer.secondaryUnitCode) !== null ? [offer.secondaryUnitCode] : []),
  ].filter(Boolean))].map(code => ({ code, name: catalogUnitName(code) }));
  const unitConversionSupported = factorForUnit(item.unitCode) !== null;
  const displayUnitName = catalogUnitName(item.unitCode);
  const secondaryUnitSelected = Boolean(
    offer?.secondaryUnitCode &&
    item.unitCode.trim().toLocaleLowerCase() === offer.secondaryUnitCode.trim().toLocaleLowerCase(),
  );
  const secondaryUnitRatio = secondaryUnitSelected ? factorForUnit(item.unitCode) : null;
  const ratioDescription = secondaryUnitRatio !== null && offer?.unitCode
    ? `هر ۱ ${displayUnitName} = ${quantityNumber.format(secondaryUnitRatio)} ${catalogUnitName(offer.unitCode)}`
    : '';
  const [quantityDraft, setQuantityDraft] = useState(String(item.quantity));
  useEffect(() => setQuantityDraft(String(item.quantity)), [item.quantity]);
  const priceMessage: Record<CartLinePricing['status'], string> = {
    ready: '',
    loading: 'در حال دریافت قیمت…',
    'no-seller': 'ابتدا فروشنده را انتخاب کنید',
    missing: 'عرضه فروشنده در دسترس نیست',
    unsupported: 'تبدیل این واحد تعریف نشده است',
    'quality-unavailable': 'این کیفیت توسط فروشنده عرضه نشده',
    'price-missing': 'قیمت این کیفیت ثبت نشده است',
  };
  return (
    <article className="dehaat-cart-item">
      <Link href={'/products/' + encodeURIComponent(item.slug)} className="dehaat-cart-item-image">
        <Image src={item.imageUrl || '/images/hero-grocery.jpg'} alt={item.imageAlt || item.name} width={110} height={110} unoptimized/>
      </Link>
      <div className="dehaat-cart-item-main">
        <div className="dehaat-cart-item-heading">
          <div className="dehaat-cart-item-identity">
            {item.categoryName && <span className="dehaat-cart-category">{item.categoryName}</span>}
            <h2><Link href={'/products/' + encodeURIComponent(item.slug)}>{item.title || item.name}</Link></h2>
            <div className="dehaat-cart-meta">
              <span>شناسه نهایی کالا: <bdi>{item.sku || '—'}</bdi></span>
              <span className="dehaat-cart-quality-pill">{item.qualityLabel || (item.qualityCode ? `کیفیت ${item.qualityCode}` : 'کیفیت نامشخص')}</span>
              {item.sellerName
                ? <span>فروشنده: <strong>{item.sellerName}</strong> · {item.sellerType === 'business' ? 'کسب‌وکار' : 'تولیدکننده'}</span>
                : <span>فروشنده انتخاب نشده · <Link href={'/products/' + encodeURIComponent(item.slug)}>انتخاب فروشنده</Link></span>}
              <span className="dehaat-cart-quality-hint">برای سفارش کیفیت دیگر، این ردیف را حذف و دوباره اضافه کنید.</span>
            </div>
          </div>
          <button type="button" className="dehaat-cart-remove" onClick={() => removeItem(item.id)} aria-label={'حذف ' + item.name}>
            <Trash2 size={17}/>
          </button>
        </div>

        <div className="dehaat-cart-item-controls dehaat-cart-controls-unified">
          <label className="dehaat-cart-unit">
            <span>واحد خرید</span>
            <select value={item.unitCode} disabled={!unitConversionSupported} onChange={event => {
              const nextCode = event.target.value;
              const currentFactor = factorForUnit(item.unitCode);
              const nextFactor = factorForUnit(nextCode);
              if (currentFactor !== null && nextFactor !== null) {
                setUnit(item.id, nextCode, currentFactor, nextFactor);
              }
            }}>
              {unitOptions.map(unit => (
                <option value={unit.code} key={unit.code} disabled={factorForUnit(unit.code) === null}>
                  {unit.name}
                </option>
              ))}
            </select>
            <small className={ratioDescription ? 'dehaat-cart-unit-ratio' : 'dehaat-cart-unit-help'}>
              {ratioDescription || (unitConversionSupported ? 'مقدار معادل با تغییر واحد حفظ می‌شود.' : 'ضریب تبدیل این واحد تعریف نشده است.')}
            </small>
          </label>

          <div className="dehaat-cart-quantity-wrap">
            <span>تعداد / {displayUnitName}</span>
            <div className="dehaat-cart-quantity" aria-label={'تعداد ' + item.name}>
              <button type="button" onClick={() => setQuantity(item.id, item.quantity - step)}
                disabled={item.quantity <= 0.001 + 0.000001} aria-label="کاهش تعداد"><Minus size={15}/></button>
              <input aria-label={'مقدار ' + item.name} type="number" inputMode="decimal" min="0.001" max="9999"
                step={step} value={quantityDraft}
                onChange={event => setQuantityDraft(event.target.value)}
                onBlur={() => {
                  const value = Number(quantityDraft);
                  if (Number.isFinite(value) && value > 0) setQuantity(item.id, value);
                  else setQuantityDraft(String(item.quantity));
                }}/>
              <button type="button" onClick={() => setQuantity(item.id, item.quantity + step)}
                disabled={item.quantity >= 9999} aria-label="افزایش تعداد"><Plus size={15}/></button>
            </div>
          </div>

          <div className="dehaat-cart-line-price">
            <div className="dehaat-cart-price-pair">
              <span>قیمت هر {displayUnitName}</span>
              <strong>{pricing.unitPrice === null ? priceMessage[pricing.status] : <>{moneyNumber.format(pricing.unitPrice)} <small>{currencyLabel(pricing.currencyCode)}</small></>}</strong>
            </div>
            <div className="dehaat-cart-price-pair dehaat-cart-line-total">
              <span>مبلغ این ردیف</span>
              <strong>{pricing.lineTotal === null ? '—' : <>{moneyNumber.format(pricing.lineTotal)} <small>{currencyLabel(pricing.currencyCode)}</small></>}</strong>
            </div>
            {pricing.availableQuantity !== null && (
              <small className={pricing.availableQuantity + 0.000001 >= item.quantity ? 'dehaat-cart-stock-ok' : 'dehaat-cart-stock-low'}>
                موجودی آزاد: {quantityNumber.format(pricing.availableQuantity)} {displayUnitName}
              </small>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

const deliveryOptions: Array<{
  value: CartDeliveryMethod;
  title: string;
  description: string;
  icon: typeof Truck;
  guide: string[];
}> = [
  {
    value: 'customer_pickup', title: 'تحویل حضوری', icon: MapPin,
    description: 'رایگان · سفارش را خودتان از تولیدکننده تحویل می‌گیرید.',
    guide: ['برای دریافت حضوری نشانی مقصد لازم نیست.', 'زمان و محل دریافت را با تولیدکننده هماهنگ کنید.'],
  },
  {
    value: 'platform_express', title: 'تحویل فوری', icon: Clock3,
    description: 'کرایه بر اساس نوع و مقدار بار، وزن، حجم و فاصله تا مقصد محاسبه می‌شود.',
    guide: ['کرایه هر فروشنده جداگانه محاسبه می‌شود. مجموع کرایه را پیش از پرداخت در خلاصه سفارش می‌بینید.'],
  },
  {
    value: 'platform_shared', title: 'تحویل اشتراکی', icon: Users,
    description: 'حدود یک‌سوم کرایه فوری · تحویل طی ۳ تا ۵ روز',
    guide: ['بار شما همراه سفارش‌های هم‌مسیر ارسال می‌شود. زمان تحویل حدود سه برابر روش فوری است.'],
  },
  {
    value: 'platform_weekly', title: 'تحویل هفتگی', icon: Package,
    description: 'رایگان · ارسال به نشانی شما در نوبت هفتگی',
    guide: ['هزینه ارسال از شما دریافت نمی‌شود. روز دقیق تحویل هنوز مشخص نیست.'],
  },
];

const paymentOptions: Array<{ value: CartPaymentMethod; title: string; description: string; icon: typeof Wallet; disabled?: boolean }> = [
  { value: 'wallet', title: 'کیف پول ریالی', description: 'پرداخت مستقیم سفارش از موجودی قابل استفاده کیف پول دهات.', icon: Wallet },
  { value: 'online', title: 'پرداخت آنلاین', description: 'مبلغ پس از تأیید درگاه به کیف پول منتقل و بلافاصله برای تسویه سفارش‌ها استفاده می‌شود.', icon: CreditCard },
  { value: 'pay_on_delivery', title: 'پرداخت هنگام تحویل', description: 'این روش در مرحله بعدی چرخه سفارش فعال خواهد شد.', icon: CheckCircle2, disabled: true },
];

export default function StoreCartPage() {
  const {
    items, ready, authenticated, syncError, syncNotice, deliveryMethod, paymentMethod, note,
    selectedDeliveryAddress, selectedDeliveryAddressId, deliveryAddresses, deliveryAddressesLoading,
    setQuantity, setUnit, removeItem, clearCart, setDeliveryMethod,
    setPaymentMethod, setNote,
  } = useStoreCart();
  const [confirmClear, setConfirmClear] = useState(false);
  const [deliveryGuideOpen, setDeliveryGuideOpen] = useState(false);
  const [offersByProduct, setOffersByProduct] = useState<Record<string, CartMarketplaceOffer[]>>({});
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersError, setOffersError] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutNotice, setCheckoutNotice] = useState('');
  const [checkoutOrders, setCheckoutOrders] = useState<Array<{orderCode:string;grandTotalMinor?:number;paymentStatus:string}>>([]);
  const [checkoutGroupId, setCheckoutGroupId] = useState('');
  const [savedCheckoutFingerprint, setSavedCheckoutFingerprint] = useState('');
  const onlinePaymentRequestKey = useRef('');

  useEffect(() => {
    if (!deliveryGuideOpen) return;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDeliveryGuideOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [deliveryGuideOpen]);

  const checkoutFingerprint = JSON.stringify({
    deliveryMethod,
    deliveryAddress: deliveryMethod === 'customer_pickup' || !selectedDeliveryAddress ? null : {
      id: selectedDeliveryAddress.id,
      updatedAt: selectedDeliveryAddress.updatedAt || '',
    },
    note,
    items: items.map(item => ({
      id:item.id,productId:item.productId,quantity:item.quantity,unitCode:item.unitCode,
      qualityCode:item.qualityCode,sellerType:item.sellerType,sellerId:item.sellerId,offerId:item.offerId,
    })).sort((a,b)=>a.id.localeCompare(b.id)),
  });


  const productIdsKey = useMemo(
    () => [...new Set(items.map(item => item.productId))].sort().join(','),
    [items],
  );

  useEffect(() => {
    const savedId = localStorage.getItem('dehaat.wallet-checkout.group') || '';
    const savedFingerprint = localStorage.getItem('dehaat.wallet-checkout.fingerprint') || '';
    if (savedId && savedFingerprint) {
      setCheckoutGroupId(savedId);
      setSavedCheckoutFingerprint(savedFingerprint);
    }
  }, []);

  useEffect(() => {
    onlinePaymentRequestKey.current = '';
  }, [checkoutFingerprint]);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const result = params.get('checkoutPayment');
    if (!result) return;
    if (result === 'success') {
      const paidFingerprint = localStorage.getItem('dehaat.wallet-checkout.fingerprint') || '';
      const cartUnchanged = Boolean(paidFingerprint && paidFingerprint === checkoutFingerprint);
      if (cartUnchanged) {
        clearCart();
        setCheckoutNotice('پرداخت درگاه با موفقیت تأیید شد و سفارش‌های سبد شما تسویه شدند.');
      } else {
        setCheckoutNotice('پرداخت سفارش‌ها موفق بود؛ چون سبد خرید در زمان پرداخت تغییر کرده، اقلام فعلی برای بررسی شما حفظ شدند.');
      }
      localStorage.removeItem('dehaat.wallet-checkout.group');
      localStorage.removeItem('dehaat.wallet-checkout.fingerprint');
      setCheckoutGroupId('');
      setSavedCheckoutFingerprint('');
      onlinePaymentRequestKey.current = '';
      try {
        const saved = localStorage.getItem('dehaat.checkout.last-result');
        const parsed = saved ? JSON.parse(saved) : [];
        if (Array.isArray(parsed)) setCheckoutOrders(parsed);
        localStorage.removeItem('dehaat.checkout.last-result');
      } catch { /* The receipt summary is optional; the server remains authoritative. */ }
    } else if (result === 'cancelled') {
      setCheckoutError('پرداخت لغو شد؛ سفارش‌ها در وضعیت پرداخت‌نشده باقی مانده‌اند و می‌توانید روش دیگری انتخاب کنید.');
    } else if (result === 'failed') {
      setCheckoutError('پرداخت درگاه تکمیل نشد. می‌توانید دوباره از کیف پول یا درگاه اقدام کنید.');
    } else if (result === 'processing') {
      setCheckoutNotice('پرداخت درگاه تأیید شده، اما تسویه سفارش‌ها کامل نشده است؛ برای تکمیل سفارش‌های باقی‌مانده دوباره روش پرداخت را انتخاب کنید.');
    }
    params.delete('checkoutPayment');
    const query = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
  }, [ready, clearCart, checkoutFingerprint]);


  useEffect(() => {
    const productIds = productIdsKey ? productIdsKey.split(',') : [];
    if (!productIds.length) {
      setOffersByProduct({});
      setOffersLoading(false);
      setOffersError('');
      return;
    }
    const controller = new AbortController();
    setOffersLoading(true);
    setOffersError('');
    void Promise.all(productIds.map(async productId => {
      try {
        const response = await fetch('/api/marketplace/product-offers?coreProductId=' + encodeURIComponent(productId), {
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload?.message || 'دریافت قیمت عرضه‌ها ناموفق بود.');
        return [productId, Array.isArray(payload.items) ? payload.items as CartMarketplaceOffer[] : [], ''] as const;
      } catch (error) {
        if (controller.signal.aborted) return [productId, [], ''] as const;
        return [productId, [], error instanceof Error ? error.message : 'خطا در دریافت قیمت.'] as const;
      }
    })).then(results => {
      if (controller.signal.aborted) return;
      const nextOffers: Record<string, CartMarketplaceOffer[]> = {};
      const errors = results.filter(result => result[2]).map(result => result[2]);
      for (const [productId, offers] of results) nextOffers[productId] = [...offers];
      setOffersByProduct(nextOffers);
      setOffersError(errors[0] || '');
    }).finally(() => {
      if (!controller.signal.aborted) setOffersLoading(false);
    });
    return () => controller.abort();
  }, [productIdsKey]);

  const pricedItems = items.map(item => {
    const itemOffers = offersByProduct[item.productId] || [];
    const offer = itemOffers.find(candidate =>
      candidate.sellerType === item.sellerType &&
      candidate.sellerId === item.sellerId &&
      candidate.offerId === item.offerId,
    );
    return {
      item,
      offer,
      pricing: resolveCartLinePricing(item, itemOffers, offersLoading),
    };
  });
  const deliveryDistanceRows = useMemo(() => {
    const coordinates = selectedDeliveryAddress?.location?.coordinates;
    if (!coordinates || coordinates.length !== 2) return [];
    const [customerLongitude, customerLatitude] = coordinates;
    if (!Number.isFinite(customerLatitude) || !Number.isFinite(customerLongitude)) return [];
    const sellers = new Map<string, {
      name: string;
      producerSites: Array<{
        name?: string; city?: string; warehouseName?: string; latitude?: number; longitude?: number;
      }>;
      fallbackLocations: Array<{
        name?: string; city?: string; warehouseName?: string; latitude?: number; longitude?: number;
      }>;
    }>();
    for (const item of items) {
      if (!item.sellerType || !item.sellerId) continue;
      const key = item.sellerType + ':' + item.sellerId;
      const offer = (offersByProduct[item.productId] || []).find(candidate =>
        candidate.sellerType === item.sellerType &&
        candidate.sellerId === item.sellerId &&
        candidate.offerId === item.offerId,
      );
      const current = sellers.get(key) || {
        name: (item.sellerName || 'فروشنده') + ' · ' + (item.sellerType === 'producer' ? 'تولیدکننده' : 'کسب‌وکار'),
        producerSites: [],
        fallbackLocations: [],
      };
      if (Array.isArray(offer?.locations)) current.producerSites.push(...offer.locations);
      if (offer?.location) current.fallbackLocations.push(offer.location);
      sellers.set(key, current);
    }
    return [...sellers.values()].map(seller => {
      const sellerLocations = seller.producerSites.length ? seller.producerSites : seller.fallbackLocations;
      const distances = sellerLocations.flatMap(location => {
        const latitude = Number(location.latitude);
        const longitude = Number(location.longitude);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
            !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return [];
        return [{
          distanceKm: haversineDistanceKm(customerLatitude, customerLongitude, latitude, longitude),
          siteName: String(location.name || location.city || location.warehouseName || 'محل ثبت‌شده فروشنده'),
        }];
      }).sort((left, right) => left.distanceKm - right.distanceKm);
      return {
        name: seller.name,
        distanceKm: distances[0]?.distanceKm ?? null,
        siteName: distances[0]?.siteName ?? '',
      };
    });
  }, [items, offersByProduct, selectedDeliveryAddress]);
  const pricedSubtotal = pricedItems.reduce((sum, row) => sum + (row.pricing.lineTotal ?? 0), 0);
  const pricedCount = pricedItems.filter(row => row.pricing.lineTotal !== null).length;
  const unpricedCount = items.length - pricedCount;
  const allItemsPriced = items.length > 0 && unpricedCount === 0;

  const deliveryLabel = deliveryOptions.find(option => option.value === deliveryMethod)?.title || (deliveryMethod === 'delivery' ? 'ارسال به نشانی · روش حمل را انتخاب کنید' : 'انتخاب نشده');
  const paymentLabel = paymentOptions.find(option => option.value === paymentMethod)?.title || paymentOptions[0].title;
  const stockEnough = pricedItems.every(row =>
    row.pricing.availableQuantity !== null &&
    row.item.quantity <= row.pricing.availableQuantity + 0.000001,
  );
  const destinationRequired = deliveryMethod !== 'customer_pickup' && deliveryMethod !== 'unselected';
  const paidShipping = deliveryMethod === 'platform_express' || deliveryMethod === 'platform_shared';
  const hasSelectedDestination = Boolean(selectedDeliveryAddress && selectedDeliveryAddressId);
  const [quote, setQuote] = useState<{key:string; fee?:number; id?:string; error?:string}>();
  const [retry, setRetry] = useState(0);
  const canQuote = paidShipping && authenticated && ready && allItemsPriced && stockEnough && hasSelectedDestination && !offersLoading;
  const quoteRequest = canQuote ? JSON.stringify({quoteOnly:true,items,deliveryMethod,deliveryAddressId:selectedDeliveryAddressId}) : '';
  const quoteKey = quoteRequest && JSON.stringify([quoteRequest,selectedDeliveryAddress?.updatedAt,pricedSubtotal,retry]);
  useEffect(() => {
    setQuote(undefined);
    if (!quoteRequest) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(checkoutEndpoint, {
          method:'POST', headers:{'Content-Type':'application/json'}, body:quoteRequest, signal:controller.signal, cache:'no-store',
        });
        const data = await response.json();
        if (!response.ok || !Number.isSafeInteger(data.shippingMinor) || data.shippingMinor<=0 || !/^[a-f0-9]{64}$/.test(data.quoteId))
          throw new Error(data.message || 'استعلام کرایه ناموفق بود.');
        if (!controller.signal.aborted) setQuote({key:quoteKey,fee:data.shippingMinor,id:data.quoteId});
      } catch (error) {
        if (!controller.signal.aborted) setQuote({key:quoteKey,error:error instanceof Error ? error.message : 'خطا در استعلام کرایه'});
      }
    },350);
    return () => {clearTimeout(timer); controller.abort();};
  },[quoteKey,quoteRequest]);
  const currentQuote = quoteKey && quote?.key === quoteKey ? quote : undefined;
  const shipping = deliveryMethod === 'customer_pickup' || deliveryMethod === 'platform_weekly' ? 0 : currentQuote?.fee;
  const shippingText = shipping === 0 ? 'رایگان' : shipping !== undefined ? moneyNumber.format(shipping)+' ریال'
    : !paidShipping ? 'روش تحویل را انتخاب کنید' : currentQuote?.error ? 'استعلام ناموفق' : canQuote ? 'در حال محاسبه…' : 'نیازمند نشانی و تأیید اقلام';
  const checkoutReady = shipping !== undefined && authenticated && ready && allItemsPriced && stockEnough &&
    (!destinationRequired || hasSelectedDestination) && !offersLoading && !checkoutBusy;
  const canWalletCheckout = checkoutReady && paymentMethod === 'wallet';
  const canOnlineCheckout = checkoutReady && paymentMethod === 'online';

  const submitWalletCheckout = async () => {
    if (!canWalletCheckout) return;
    setCheckoutBusy(true); setCheckoutError(''); setCheckoutNotice('');
    const nextGroupId = checkoutGroupId && savedCheckoutFingerprint === checkoutFingerprint
      ? checkoutGroupId : crypto.randomUUID();
    setCheckoutGroupId(nextGroupId);
    setSavedCheckoutFingerprint(checkoutFingerprint);
    localStorage.setItem('dehaat.wallet-checkout.group', nextGroupId);
    localStorage.setItem('dehaat.wallet-checkout.fingerprint', checkoutFingerprint);
    try {
      const response = await fetch(checkoutEndpoint, {
        method:'POST',
        headers:{'Content-Type':'application/json','Accept':'application/json'},
        cache:'no-store',
        body:JSON.stringify({
          checkoutGroupId:nextGroupId,items,note,deliveryMethod,shippingQuoteId:currentQuote?.id,
          ...(destinationRequired && selectedDeliveryAddressId ? { deliveryAddressId: selectedDeliveryAddressId } : {}),
        }),
      });
      const payload = await response.json().catch(()=>({}));
      if (paidShipping && response.status===409) setRetry(n=>n+1);
      if (!response.ok) throw new Error(payload?.message || 'پرداخت و ثبت سفارش ناموفق بود.');
      const orders = Array.isArray(payload?.orders) ? payload.orders : [];
      setCheckoutOrders(orders);
      if (payload?.allPaid === true) {
        clearCart();
        localStorage.removeItem('dehaat.wallet-checkout.group');
        localStorage.removeItem('dehaat.wallet-checkout.fingerprint');
        setCheckoutGroupId('');
        setSavedCheckoutFingerprint('');
        setCheckoutNotice('پرداخت با موفقیت انجام شد و سفارش‌های شما ثبت شدند.');
      } else {
        setCheckoutNotice('سفارش‌ها ثبت شدند؛ برای سفارش‌های پرداخت‌نشده، کیف پول را شارژ کنید و همین پرداخت را دوباره انجام دهید.');
      }
    } catch (reason) {
      setCheckoutError(reason instanceof Error ? reason.message : 'پرداخت از کیف پول ناموفق بود.');
    } finally { setCheckoutBusy(false); }
  };

  const submitOnlineCheckout = async () => {
    if (!canOnlineCheckout) return;
    setCheckoutBusy(true); setCheckoutError(''); setCheckoutNotice('');
    const nextGroupId = checkoutGroupId && savedCheckoutFingerprint === checkoutFingerprint
      ? checkoutGroupId : crypto.randomUUID();
    setCheckoutGroupId(nextGroupId);
    setSavedCheckoutFingerprint(checkoutFingerprint);
    localStorage.setItem('dehaat.wallet-checkout.group', nextGroupId);
    localStorage.setItem('dehaat.wallet-checkout.fingerprint', checkoutFingerprint);
    if (!onlinePaymentRequestKey.current) onlinePaymentRequestKey.current = crypto.randomUUID();
    try {
      const response = await fetch(checkoutEndpoint, {
        method:'POST',
        headers:{'Content-Type':'application/json','Accept':'application/json'},
        cache:'no-store',
        body:JSON.stringify({
          checkoutGroupId:nextGroupId,items,note,deliveryMethod,shippingQuoteId:currentQuote?.id,
          paymentMethod:'online',
          gatewayRequestId:onlinePaymentRequestKey.current,
          ...(destinationRequired && selectedDeliveryAddressId ? { deliveryAddressId: selectedDeliveryAddressId } : {}),
        }),
      });
      const payload = await response.json().catch(()=>({}));
      if (paidShipping && response.status===409) setRetry(n=>n+1);
      if (!response.ok) {
        onlinePaymentRequestKey.current = '';
        throw new Error(payload?.message || 'ایجاد پرداخت درگاه ناموفق بود.');
      }
      const orders = Array.isArray(payload?.orders) ? payload.orders : [];
      setCheckoutOrders(orders);
      if (payload?.redirectUrl) {
        window.location.assign(payload.redirectUrl);
        return;
      }
      if (payload?.allPaid === true) {
        clearCart();
        localStorage.removeItem('dehaat.wallet-checkout.group');
        localStorage.removeItem('dehaat.wallet-checkout.fingerprint');
        setCheckoutGroupId('');
        setSavedCheckoutFingerprint('');
        onlinePaymentRequestKey.current = '';
        setCheckoutNotice('سفارش‌های این سبد قبلاً تسویه شده‌اند.');
        setCheckoutBusy(false);
        return;
      }
      throw new Error('نشانی درگاه دریافت نشد؛ وضعیت سفارش‌ها را بررسی و دوباره تلاش کنید.');
    } catch (reason) {
      setCheckoutError(reason instanceof Error ? reason.message : 'پرداخت از طریق درگاه ناموفق بود.');
      setCheckoutBusy(false);
    }
  };


  return (
    <main className="dehaat-cart-page">
      <div className="dehaat-cart-wrap">
        <nav className="store-breadcrumb" aria-label="مسیر صفحه">
          <Link href="/">صفحه اصلی</Link><span>/</span><Link href="/products">محصولات</Link><span>/</span><span aria-current="page">سبد خرید</span>
        </nav>

        <header className="dehaat-cart-hero">
          <div>
            <span className="dehaat-cart-kicker"><ShoppingCart size={15}/> سبد خرید دهات</span>
            <h1>سبد خرید شما</h1>
            <p>اقلام موردنظر را بررسی کنید و روش تحویل و پرداخت را انتخاب کنید.</p>
          </div>
          <div className="dehaat-cart-count"><strong>{number.format(items.length)}</strong><span>قلم کالا</span></div>
        </header>

        {!ready ? (
          <div className="dehaat-cart-empty" role="status">در حال بارگذاری سبد خرید...</div>
        ) : items.length === 0 ? (
          <section className="dehaat-cart-empty">
            <span><ShoppingCart size={36}/></span>
            <h2>سبد خرید شما خالی است</h2>
            <p>برای شروع، محصولات موردنظر خود را از کاتالوگ دهات انتخاب کنید.</p>
            {checkoutNotice && <div className="dehaat-cart-checkout-result"><CheckCircle2 size={16}/><div><b>{checkoutNotice}</b>{checkoutOrders.map(order=><small key={order.orderCode}>سفارش <bdi>{order.orderCode}</bdi> · {order.paymentStatus==='paid'?'پرداخت‌شده':'در انتظار پرداخت'}</small>)}</div></div>}
            <Link href="/products" className="dehaat-cart-primary">مشاهده محصولات <ArrowLeft size={17}/></Link>
          </section>
        ) : (
          <div className="dehaat-cart-layout">
            <section className="dehaat-cart-panel" aria-labelledby="dehaat-cart-items-title">
              <div className="dehaat-cart-panel-heading">
                <div><h2 id="dehaat-cart-items-title">اقلام سبد</h2><span>{number.format(items.length)} ردیف کالا</span></div>
                <button type="button" className="dehaat-cart-clear" onClick={() => setConfirmClear(value => !value)}><Trash2 size={15}/> حذف کل سبد</button>
              </div>
              {confirmClear && (
                <div className="dehaat-cart-confirm">
                  <span>تمام اقلام سبد خرید حذف شوند؟</span>
                  <button type="button" onClick={() => { clearCart(); setConfirmClear(false); }}>بله، حذف شود</button>
                  <button type="button" onClick={() => setConfirmClear(false)}>انصراف</button>
                </div>
              )}
              <div className="dehaat-cart-lines">
                {pricedItems.map(({ item, offer, pricing }) => (
                  <CartLine key={item.id} item={item} offer={offer} pricing={pricing}
                    setQuantity={setQuantity} setUnit={setUnit} removeItem={removeItem}/>
                ))}
              </div>
              <div className="dehaat-cart-continue"><Link href="/products"><ArrowRight size={16}/> ادامه خرید و افزودن کالا</Link></div>
            </section>

            <aside className="dehaat-cart-checkout">
              <section className="dehaat-cart-panel">
                <div className="dehaat-cart-section-heading">
                  <div className="dehaat-cart-section-title"><Truck size={19}/><h2>روش ارسال و تحویل</h2></div>
                  <button
                    type="button"
                    className="dehaat-cart-help-button"
                    aria-haspopup="dialog"
                    aria-expanded={deliveryGuideOpen}
                    aria-controls="dehaat-delivery-guide-dialog"
                    onClick={() => setDeliveryGuideOpen(true)}
                  >
                    <Info size={14}/> راهنمای ارسال
                  </button>
                </div>
                <fieldset className="dehaat-cart-options">
                  <legend>روش دریافت سفارش را انتخاب کنید</legend>
                  <label className="dehaat-cart-option">
                    <input type="radio" name="receipt" checked={deliveryMethod==='customer_pickup'} onChange={()=>setDeliveryMethod('customer_pickup')}/>
                    <span className="dehaat-cart-option-icon"><MapPin size={18}/></span>
                    <span className="dehaat-cart-option-copy"><strong>تحویل حضوری</strong><small>{deliveryOptions[0].description}</small></span>
                  </label>
                  <label className="dehaat-cart-option">
                    <input type="radio" name="receipt" checked={destinationRequired} onChange={()=>setDeliveryMethod('delivery')}/>
                    <span className="dehaat-cart-option-icon"><Truck size={18}/></span>
                    <span className="dehaat-cart-option-copy"><strong>ارسال به نشانی من</strong><small>تحویل در نشانی انتخاب‌شده</small></span>
                  </label>
                </fieldset>
                {destinationRequired && <>
                <fieldset className="dehaat-cart-options">
                  <legend>روش حمل را انتخاب کنید</legend>
                  {deliveryOptions.slice(1).map(option => {
                    const Icon = option.icon;
                    return (
                      <label className="dehaat-cart-option" key={option.value}>
                        <input type="radio" name="dehaat-delivery" value={option.value} checked={deliveryMethod === option.value} onChange={() => setDeliveryMethod(option.value)}/>
                        <span className="dehaat-cart-option-icon"><Icon size={18}/></span>
                        <span className="dehaat-cart-option-copy"><strong>{option.title}</strong><small>{option.description}</small></span>
                      </label>
                    );
                  })}
                </fieldset>
                <div className="dehaat-cart-distance-panel">
                  <div className="dehaat-cart-distance-heading">
                    <MapPin size={16}/>
                    <strong>فاصله تقریبی از موقعیت تحویل</strong>
                    {selectedDeliveryAddress && <span>{selectedDeliveryAddress.city} · {selectedDeliveryAddress.title}</span>}
                  </div>
                  {!selectedDeliveryAddress ? (
                    <p>
                      {authenticated
                        ? deliveryAddressesLoading
                          ? 'در حال دریافت نشانی‌های شما...'
                          : deliveryAddresses.length
                            ? 'برای محاسبه فاصله، موقعیت تحویل را از دکمه بالای صفحه انتخاب کنید.'
                            : 'برای محاسبه فاصله و ارسال سفارش، ابتدا یک نشانی همراه با موقعیت نقشه ثبت کنید.' 
                        : 'برای محاسبه فاصله، ابتدا وارد حساب مشتری شوید و نشانی تحویل را انتخاب کنید.'}
                      {' '}<Link href={authenticated ? '/account?tab=addresses' : '/login?returnTo=%2Fcart'}>{authenticated ? 'مدیریت نشانی‌ها' : 'ورود به حساب'}</Link>
                    </p>
                  ) : offersLoading ? (
                    <p>در حال محاسبه فاصله تا محل فروشندگان...</p>
                  ) : deliveryDistanceRows.length ? (
                    <div className="dehaat-cart-distance-list">
                      {deliveryDistanceRows.map((row, index) => (
                        <div className="dehaat-cart-distance-row" key={row.name + ':' + index}>
                          <span>{row.name}{row.siteName ? <small>{row.siteName}</small> : null}</span>
                          <strong>{row.distanceKm === null ? 'موقعیت ثبت نشده' : 'حدود ' + distanceNumber.format(row.distanceKm) + ' کیلومتر'}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p>برای محاسبه فاصله، ابتدا فروشنده کالاهای سبد را انتخاب کنید.</p>
                  )}
                  <small className="dehaat-cart-distance-footnote">فاصله به‌صورت مستقیم و تقریبی از مختصات ثبت‌شده محاسبه می‌شود؛ مسافت جاده‌ای و زمان سفر ممکن است متفاوت باشد.</small>
                </div>
                <p className="dehaat-cart-note"><MapPin size={15}/> مقصد تحویل از نشانی انتخاب‌شده در هدر گرفته می‌شود. <Link href="/account?tab=addresses">مدیریت نشانی‌ها</Link>.</p>
                </>}
              </section>

              <section className="dehaat-cart-panel">
                <div className="dehaat-cart-section-title"><Wallet size={19}/><h2>روش پرداخت</h2></div>
                <fieldset className="dehaat-cart-options">
                  <legend>روش پرداخت موردنظر را انتخاب کنید</legend>
                  {paymentOptions.map(option => {
                    const Icon = option.icon;
                    return (
                      <label className="dehaat-cart-option" key={option.value}>
                        <input type="radio" name="dehaat-payment" value={option.value} checked={paymentMethod === option.value} disabled={option.disabled} onChange={() => setPaymentMethod(option.value)}/>
                        <span className="dehaat-cart-option-icon"><Icon size={18}/></span>
                        <span className="dehaat-cart-option-copy"><strong>{option.title}</strong><small>{option.description}</small></span>
                      </label>
                    );
                  })}
                </fieldset>
              </section>

              <section id="dehaat-cart-summary" className="dehaat-cart-panel dehaat-cart-summary">
                <h2>خلاصه سفارش</h2>
                <dl>
                  <div><dt>تعداد اقلام</dt><dd>{number.format(items.length)} قلم</dd></div>
                  <div><dt>جمع اقلام قیمت‌دار</dt><dd>{pricedCount ? <>{moneyNumber.format(pricedSubtotal)} ریال</> : '—'}</dd></div>
                  {unpricedCount > 0 && <div><dt>نیازمند انتخاب فروشنده / استعلام</dt><dd>{number.format(unpricedCount)} قلم</dd></div>}
                  <div><dt>هزینه ارسال</dt><dd>{shippingText}</dd></div>
                  <div className="dehaat-cart-total"><dt>مبلغ قابل پرداخت</dt><dd>{allItemsPriced && shipping !== undefined ? <>{moneyNumber.format(pricedSubtotal + shipping)} ریال</> : 'پس از تکمیل استعلام'}</dd></div>
                </dl>
                {currentQuote?.error && <p role="alert">{currentQuote.error} <button type="button" onClick={()=>setRetry(n=>n+1)}>استعلام مجدد</button></p>}
                <label className="dehaat-cart-order-note">
                  <span>توضیحات سفارش <small>(اختیاری)</small></span>
                  <textarea value={note} onChange={event => setNote(event.target.value)} maxLength={1000} rows={3} placeholder="نکته‌ای درباره سفارش یا نحوه تحویل دارید؟"/>
                </label>
                <div className="dehaat-cart-zero-notice">
                  <CheckCircle2 size={17}/>
                  <span>{unpricedCount > 0 ? 'قیمت برخی اقلام به دلیل انتخاب‌نشدن فروشنده یا نبود قیمت برای کیفیت انتخابی، نیازمند بررسی است.' : shipping === undefined ? shippingText : 'هزینه ارسال در مبلغ قابل پرداخت لحاظ شده است.'}</span>
                </div>
                {offersError && <p className="dehaat-cart-submit-hint" role="alert">{offersError}</p>}
                {syncNotice && <div className="dehaat-cart-zero-notice" role="status"><Info size={17}/><span>{syncNotice}</span></div>}
                {syncError && <p className="dehaat-cart-submit-hint" role="alert">خطا در همگام‌سازی سبد: {syncError}</p>}
                {!authenticated ? (
                  <Link href="/login?returnTo=%2Fcart" className="dehaat-cart-login-link">ورود یا ثبت‌نام برای ادامه خرید <ArrowLeft size={16}/></Link>
                ) : (
                  <button type="button" className="dehaat-cart-submit"
                    onClick={paymentMethod === 'online' ? submitOnlineCheckout : submitWalletCheckout}
                    disabled={!(canWalletCheckout || canOnlineCheckout)}>
                    {checkoutBusy ? <LoaderCircle className="spin" size={16}/> : paymentMethod === 'online' ? <CreditCard size={16}/> : <Wallet size={16}/>}
                    {checkoutBusy ? 'در حال ثبت و پرداخت سفارش...' : paymentMethod === 'online' ? 'پرداخت و ثبت سفارش از درگاه' : 'پرداخت و ثبت سفارش از کیف پول'}
                  </button>
                )}
                {!allItemsPriced && <p className="dehaat-cart-submit-hint">برای پرداخت، فروشنده و قیمت معتبر همه اقلام را انتخاب کنید.</p>}
                {destinationRequired && !selectedDeliveryAddress && <p className="dehaat-cart-submit-hint">برای ثبت سفارش، ابتدا موقعیت تحویل را از هدر انتخاب کنید.</p>}
                {allItemsPriced && !stockEnough && <p className="dehaat-cart-submit-hint">موجودی آزاد یکی از اقلام برای مقدار انتخابی کافی نیست.</p>}
                {paymentMethod === 'pay_on_delivery' && <p className="dehaat-cart-submit-hint">پرداخت هنگام تحویل هنوز فعال نشده است؛ کیف پول یا درگاه اینترنتی را انتخاب کنید.</p>}
                {checkoutError && <p className="dehaat-cart-submit-hint" role="alert">{checkoutError}</p>}
                {checkoutNotice && <div className="dehaat-cart-checkout-result"><CheckCircle2 size={16}/><div><b>{checkoutNotice}</b>{checkoutOrders.map(order=><small key={order.orderCode}>سفارش <bdi>{order.orderCode}</bdi> · {order.paymentStatus==='paid'?'پرداخت‌شده':'در انتظار پرداخت'}</small>)}</div></div>}
                {checkoutOrders.some(order=>order.paymentStatus!=='paid') && <Link href="/account?tab=wallet" className="dehaat-cart-wallet-link">افزایش موجودی کیف پول <ArrowLeft size={15}/></Link>}
                <div className="dehaat-cart-selection-summary"><span>روش تحویل: {deliveryLabel}</span><span>روش پرداخت: {paymentLabel}</span></div>
              </section>
            </aside>
          </div>
        )}
        <WeeklyBasketCartSummary/>
      </div>

      {deliveryGuideOpen && (
        <div
          className="dehaat-delivery-guide-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setDeliveryGuideOpen(false);
          }}
        >
          <section
            id="dehaat-delivery-guide-dialog"
            className="dehaat-delivery-guide-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dehaat-delivery-guide-title"
            aria-describedby="dehaat-delivery-guide-intro"
            tabIndex={-1}
          >
            <header className="dehaat-delivery-guide-header">
              <div>
                <span className="dehaat-delivery-guide-mark"><Info size={18}/></span>
                <div>
                  <h2 id="dehaat-delivery-guide-title">راهنمای روش‌های ارسال</h2>
                  <p id="dehaat-delivery-guide-intro">تفاوت روش‌های تحویل را ببینید و متناسب با زمان و شرایط خود انتخاب کنید.</p>
                </div>
              </div>
              <button type="button" className="dehaat-delivery-guide-close" aria-label="بستن راهنمای ارسال" onClick={() => setDeliveryGuideOpen(false)}>
                <X size={18}/>
              </button>
            </header>

            <div className="dehaat-delivery-guide-grid">
              {deliveryOptions.map(option => {
                const Icon = option.icon;
                return (
                  <article className="dehaat-delivery-guide-card" key={option.value}>
                    <div className="dehaat-delivery-guide-card-heading">
                      <span><Icon size={17}/></span>
                      <div><strong>{option.title}</strong><small>{option.description}</small></div>
                    </div>
                    <ul>{option.guide.map(point => <li key={point}>{point}</li>)}</ul>
                  </article>
                );
              })}
            </div>

            <div className="dehaat-delivery-guide-note">
              <Info size={16}/>
              <p>دریافت حضوری و تحویل هفتگی رایگان هستند. برای ارسال به نشانی، یکی از سه روش حمل را انتخاب کنید. کرایه پیش از ثبت سفارش دوباره بررسی می‌شود.</p>
            </div>
            <footer className="dehaat-delivery-guide-footer">
              <button type="button" onClick={() => setDeliveryGuideOpen(false)}>متوجه شدم</button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}
