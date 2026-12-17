'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft, BadgeCheck, Box, ChevronLeft, ChevronRight, ClipboardList, MapPin, Minus, Plus,
  Image as ImageIcon, Info, Package, ShieldCheck, Store, Truck, ShoppingCart, CheckCircle2, Sprout, RefreshCw, Search, Star,
} from 'lucide-react';
import { useStoreCart, unitConversionFactor, type StoreCartSellerSelection } from '@/components/store-cart-provider';
import WeeklyBasketToggle from '@/components/weekly-basket-toggle';
import ReviewFeed from '@/components/review-feed';
import {
  CatalogCategory, CatalogProduct, catalogId, catalogName,
  catalogMediaUrl, catalogProductHref, catalogProductImage, catalogUnitName,
} from '@/lib/catalog';

const number = new Intl.NumberFormat('fa-IR');
const quantityNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 6 });
const CANONICAL_QUALITY_OPTIONS = [
  { code: '1', label: 'کیفیت عالی', sortOrder: 1, isActive: true },
  { code: '2', label: 'کیفیت خوب', sortOrder: 2, isActive: true },
  { code: '3', label: 'کیفیت متوسط', sortOrder: 3, isActive: true },
  { code: '4', label: 'مخصوص آبگیری', sortOrder: 4, isActive: true },
];

function qualityOptionsForProduct(_product: CatalogProduct): Array<{ value: string; label: string }> {
  return CANONICAL_QUALITY_OPTIONS.map(option => ({
    value: option.code,
    label: option.label,
  }));
}

function imageList(product: CatalogProduct) {
  return [...new Set([
    product.imageUrl,
    product.thumbnailUrl,
    ...(product.gallery || []),
  ].filter((value): value is string => Boolean(value)).map(catalogMediaUrl))];
}

function ProductGallery({ product }: { product: CatalogProduct }) {
  const images = useMemo(() => imageList(product), [product]);
  const [selected, setSelected] = useState(0);
  const [zoom, setZoom] = useState(false);
  const current = images[selected] || catalogProductImage(product);
  return (
    <section className="store-detail-gallery" aria-label="تصاویر محصول">
      <div className="store-detail-main-image">
        {images.length ? (
          <button type="button" onClick={() => setZoom(true)} aria-label="بزرگ‌نمایی تصویر محصول">
            <Image src={current} alt={product.imageAlt || product.name} width={760} height={600} unoptimized priority/>
            <span><ImageIcon size={16}/> مشاهده تصویر</span>
          </button>
        ) : <Image src={current} alt={product.name} width={760} height={600} unoptimized priority/>}
      </div>
      {images.length > 1 && (
        <div className="store-detail-thumbnails">
          {images.map((image, index) => (
            <button type="button" key={image} aria-label={'تصویر ' + number.format(index + 1)} aria-pressed={selected === index} onClick={() => setSelected(index)}>
              <Image src={image} alt="" width={100} height={80} unoptimized/>
            </button>
          ))}
        </div>
      )}
      {zoom && (
        <div className="store-image-lightbox" role="dialog" aria-modal="true" aria-label="تصویر بزرگ محصول" onClick={() => setZoom(false)}>
          <button type="button" onClick={() => setZoom(false)} aria-label="بستن تصویر">×</button>
          <Image src={current} alt={product.imageAlt || product.name} width={1200} height={1000} unoptimized/>
        </div>
      )}
    </section>
  );
}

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
  qualityStocks?: MarketplaceQualityStock[];
  availableByQuality?: Record<string, number>;
  location?: {
    warehouseName?: string;
    address?: string;
    city?: string;
    province?: string;
  };
};

function offerQualityStocks(offer: MarketplaceOffer): MarketplaceQualityStock[] {
  const rows = offer.qualityStocks?.length
    ? offer.qualityStocks
    : Object.entries(offer.availableByQuality ?? {}).map(([qualityCode, availableQuantity]) => ({
        qualityCode,
        qualityLabel: CANONICAL_QUALITY_OPTIONS.find(option => option.code === qualityCode)?.label
          ?? (qualityCode === '0' ? 'طبقه‌بندی‌نشده' : `کیفیت ${qualityCode}`),
        physicalQuantity: Number(availableQuantity) + Number(offer.reservedQuantity ?? 0),
        reservedQuantity: 0,
        availableQuantity: Number(availableQuantity) || 0,
      }));

  const fallbackRows = rows.length ? rows : [{
    qualityCode: '0',
    qualityLabel: 'طبقه‌بندی‌نشده',
    priceAmount: offer.priceAmount,
    physicalQuantity: offer.physicalQuantity,
    reservedQuantity: offer.reservedQuantity,
    availableQuantity: offer.availableQuantity,
  }];

  return [...fallbackRows].sort((left, right) => {
    const order = ['1', '2', '3', '4'];
    const leftIndex = order.indexOf(left.qualityCode);
    const rightIndex = order.indexOf(right.qualityCode);
    return (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
  });
}

function offerPriceForQuality(offer: MarketplaceOffer, qualityCode: string): number {
  const qualityPrice = Number(offerQualityStocks(offer).find(stock => stock.qualityCode === qualityCode)?.priceAmount);
  if (Number.isSafeInteger(qualityPrice) && qualityPrice > 0) return qualityPrice;
  return Math.max(0, Number(offer.basePriceAmount ?? offer.priceAmount) || 0);
}

function offerAvailableForQuality(offer: MarketplaceOffer, qualityCode: string): number {
  if (offer.availableByQuality) {
    return Math.max(0, Number(offer.availableByQuality[qualityCode] ?? 0) || 0);
  }
  const stock = offer.qualityStocks?.find(item => item.qualityCode === qualityCode);
  if (stock) return Math.max(0, Number(stock.availableQuantity) || 0);
  return offer.qualityStocks?.length ? 0 : Math.max(0, Number(offer.availableQuantity) || 0);
}

function offerUnitRatio(offer: MarketplaceOffer, unitCode: string, productBaseUnitCode: string): number | null {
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
  const selectedUnitToBase = unitConversionFactor(unitCode, productBaseUnitCode);
  const offerUnitToBase = unitConversionFactor(offer.unitCode, productBaseUnitCode);
  if (selectedUnitToBase === null || offerUnitToBase === null || offerUnitToBase <= 0) return null;
  return selectedUnitToBase / offerUnitToBase;
}

function sellerProfileHref(offer: MarketplaceOffer): string {
  const namePart = offer.sellerName.trim().replace(/\s+/g, '-').replace(/[/?#%]/g, '').slice(0, 48) || 'seller';
  const idPart = String(offer.sellerId || offer.sellerCode || 'demo').replace(/[^a-zA-Z0-9]/g, '').slice(-10) || 'demo';
  const params = new URLSearchParams();
  params.set('name', offer.sellerName);
  params.set('type', offer.sellerType);
  params.set('sellerId', offer.sellerId);
  if (offer.sellerCode) params.set('code', offer.sellerCode);
  return '/store/' + encodeURIComponent(offer.sellerType + '-' + namePart + '-' + idPart) + '?' + params.toString();
}

function SellerOffersPanel({
  offers, loading, error, warnings, selectedOfferId, onSelectOffer, qualityCode, qualityLabel, productBaseUnitCode,
}: {
  offers: MarketplaceOffer[];
  loading: boolean;
  error: string;
  warnings: string[];
  selectedOfferId: string;
  onSelectOffer: (offerId: string) => void;
  qualityCode: string;
  qualityLabel: string;
  productBaseUnitCode: string;
}) {
  const [filter, setFilter] = useState<'all' | 'producer' | 'business'>('all');
  const visibleOffers = offers.filter(offer => filter === 'all' || offer.sellerType === filter);
  const selectedOffer = offers.find(offer =>
    offer.id === selectedOfferId &&
    offerAvailableForQuality(offer, qualityCode) > 0 &&
    offerUnitRatio(offer, productBaseUnitCode, productBaseUnitCode) !== null,
  );
  const producerCount = offers.filter(offer => offer.sellerType === 'producer').length;
  const businessCount = offers.filter(offer => offer.sellerType === 'business').length;

  return (
    <section className="store-detail-panel store-sellers-panel">
      <div className="store-sellers-heading">
        <div>
          <span className="store-sellers-kicker">عرضه‌های فعال</span>
          <h2>فروشندگان و شرایط عرضه</h2>
          <p>قیمت و موجودی از اطلاعات ثبت‌شده تولیدکنندگان و پایگاه‌های اختصاصی کسب‌وکارها دریافت می‌شود.</p>
        </div>
        <div className="store-sellers-count"><strong>{number.format(offers.length)}</strong><small>عرضه فعال</small></div>
      </div>

      <div className="store-sellers-toolbar">
        <div className="store-sellers-filter" role="group" aria-label="فیلتر نوع فروشنده">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>همه <b>{number.format(offers.length)}</b></button>
          <button type="button" aria-pressed={filter === 'producer'} onClick={() => setFilter('producer')}>تولیدکنندگان <b>{number.format(producerCount)}</b></button>
          <button type="button" aria-pressed={filter === 'business'} onClick={() => setFilter('business')}>کسب‌وکارها <b>{number.format(businessCount)}</b></button>
        </div>
        <span className="store-sellers-sort"><Search size={14}/> مرتب‌سازی بر اساس قیمت کمتر</span>
      </div>

      {warnings.map(warning => <p className="store-sellers-warning" key={warning}>{warning}</p>)}

      {loading && (
        <div className="store-sellers-state" role="status"><RefreshCw size={22}/> در حال جستجوی عرضه‌ها در سامانه تولیدکنندگان و دیتابیس‌های کسب‌وکار...</div>
      )}
      {!loading && error && (
        <div className="store-sellers-state is-error" role="alert"><Store size={23}/><strong>دریافت فروشندگان ناموفق بود</strong><span>{error}</span></div>
      )}
      {!loading && !error && visibleOffers.length === 0 && (
        <div className="store-sellers-state"><Package size={28}/><strong>{offers.length ? 'در این گروه عرضه فعالی وجود ندارد' : 'هنوز عرضه فعالی برای این محصول ثبت نشده است'}</strong><span>با ثبت قیمت معتبر و موجودی قابل عرضه توسط فروشنده، اطلاعات او در این قسمت نمایش داده می‌شود.</span></div>
      )}

      {!loading && !error && visibleOffers.length > 0 && (
        <div className="store-sellers-table-wrap">
          <table className="store-sellers-table">
            <thead>
              <tr>
                <th scope="col">فروشنده</th>
                <th scope="col">قیمت و موجودی هر کیفیت</th>
                <th scope="col">قیمت مبنا</th>
                <th scope="col">موجودی کل</th>
                <th scope="col">موجودی آزاد</th>
                <th scope="col">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {visibleOffers.map(offer => {
                const isProducer = offer.sellerType === 'producer';
                const selected = selectedOfferId === offer.id;
                const qualityAvailable = offerAvailableForQuality(offer, qualityCode);
                const hasQualityStock = qualityAvailable > 0;
                const hasCompatibleUnit = offerUnitRatio(offer, productBaseUnitCode, productBaseUnitCode) !== null;
                const qualityRows = offerQualityStocks(offer);
                const location = [offer.location?.warehouseName, offer.location?.city, offer.location?.province].filter(Boolean).join(' · ');
                const unitName = catalogUnitName(offer.unitCode);
                const basePrice = Number(offer.basePriceAmount ?? offer.priceAmount) || 0;
                const currencyLabel = offer.currencyCode === 'IRR' ? 'ریال' : offer.currencyCode;
                return (
                  <tr className={selected ? 'is-selected' : ''} key={offer.id}>
                    <td data-label="فروشنده">
                      <div className="store-seller-table-identity">
                        <span className={isProducer ? 'store-seller-icon producer' : 'store-seller-icon business'}>
                          {isProducer ? <Sprout size={19}/> : <Store size={19}/>}
                        </span>
                        <div>
                          <small>{isProducer ? 'تولیدکننده' : 'کسب‌وکار عرضه‌کننده'}</small>
                          <Link href={sellerProfileHref(offer)} className="store-seller-profile-link" prefetch={false}>
                            <strong>{offer.sellerName}</strong>
                            <span>مشاهده صفحه فروشگاه <ArrowLeft size={11}/></span>
                          </Link>
                          <span>کد فروشنده: <bdi>{offer.sellerCode || '—'}</bdi></span>
                          <span>شناسه کالا: <bdi>{offer.productSku}</bdi></span>
                          {location && <span className="store-seller-table-location"><MapPin size={12}/>{location}</span>}
                          <span className={hasQualityStock ? 'store-seller-table-status' : 'store-seller-table-status unavailable'}>
                            {hasQualityStock ? `موجودی ${qualityLabel}` : `بدون موجودی ${qualityLabel}`}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td data-label="قیمت و موجودی هر کیفیت">
                      <div className="store-seller-quality-list">
                        {qualityRows.map(stock => {
                          const price = Number(stock.priceAmount ?? offer.priceAmount) || 0;
                          const available = Math.max(0, Number(stock.availableQuantity ?? offer.availableByQuality?.[stock.qualityCode] ?? 0));
                          const lineSku = stock.lineSku || `${offer.productSku}${stock.qualityCode}`;
                          return (
                            <div className="store-seller-quality-row" key={stock.qualityCode}>
                              <div className="store-seller-quality-name">
                                <strong>{stock.qualityLabel || `کیفیت ${stock.qualityCode}`}</strong>
                                <small><bdi>{lineSku}</bdi></small>
                              </div>
                              <span className="store-seller-quality-price">{number.format(price)} <small>{currencyLabel}</small></span>
                              <span className="store-seller-quality-stock">{quantityNumber.format(available)} <small>{unitName} آزاد</small></span>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td data-label="قیمت مبنا">
                      <strong className="store-seller-table-number">{number.format(basePrice)}</strong>
                      <small>ریال / {unitName}</small>
                    </td>
                    <td data-label="موجودی کل">
                      <strong className="store-seller-table-number">{quantityNumber.format(Math.max(0, Number(offer.physicalQuantity) || 0))}</strong>
                      <small>{unitName}</small>
                    </td>
                    <td data-label="موجودی آزاد">
                      <strong className="store-seller-table-number">{quantityNumber.format(Math.max(0, Number(offer.availableQuantity) || 0))}</strong>
                      <small>{Number(offer.reservedQuantity) > 0 ? `رزرو شده: ${quantityNumber.format(Number(offer.reservedQuantity))} ${unitName}` : 'قابل سفارش'}</small>
                    </td>
                    <td data-label="عملیات">
                      <button type="button" className="store-seller-select" aria-pressed={selected}
                        disabled={!hasQualityStock || !hasCompatibleUnit}
                        onClick={() => onSelectOffer(offer.id)}>
                        {selected
                          ? <><CheckCircle2 size={15}/> انتخاب شد</>
                          : !hasCompatibleUnit ? 'واحد ناسازگار' : hasQualityStock ? 'انتخاب فروشنده' : 'موجودی این کیفیت ندارد'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedOffer && (
        <div className="store-seller-selection" role="status">
          <CheckCircle2 size={18}/>
          <div>
            <strong>عرضه «{selectedOffer.sellerName}» انتخاب شد.</strong>
            <p>این عرضه همراه با شناسه فروشنده و کد کیفیت به سبد خرید منتقل می‌شود. ثبت نهایی سفارش پس از فعال‌سازی فرایند پرداخت و checkout انجام خواهد شد.</p>
          </div>
        </div>
      )}
    </section>
  );
}

function SpecificationRows({ product }: { product: CatalogProduct }) {
  const brand = catalogName(product.brandId);
  const rows: Array<[string, string]> = [
    ['نام محصول', product.name],
    ['کد کالا', product.sku],
    ...(product.barcode ? [['بارکد', product.barcode] as [string, string]] : []),
    ['واحد اصلی', catalogUnitName(product.baseUnitCode)],
    ...(product.alternativeUnitCodes?.length ? [['واحدهای قابل عرضه', product.alternativeUnitCodes.map(catalogUnitName).join('، ')] as [string, string]] : []),
    ...(brand ? [['برند', brand] as [string, string]] : []),
    ...(product.originCountryCode ? [['کشور مبدأ', product.originCountryCode] as [string, string]] : []),
    ...(product.physical?.shippingWeightG != null ? [['وزن حمل', number.format(product.physical.shippingWeightG) + ' گرم'] as [string, string]] : []),
    ...(product.physical?.standardDensityKgM3 != null ? [['چگالی استاندارد', number.format(product.physical.standardDensityKgM3) + ' کیلوگرم بر مترمکعب'] as [string, string]] : []),
    ...(product.physical?.requiresRefrigeration ? [['شرایط نگهداری', 'نیازمند زنجیره سرد'] as [string, string]] : []),
    ...(product.physical?.fragile ? [['ملاحظات حمل', 'شکستنی؛ نیازمند مراقبت در حمل'] as [string, string]] : []),
    ...(product.physical?.shippingDimensions ? [['ابعاد بسته‌بندی', [product.physical.shippingDimensions.lengthMm, product.physical.shippingDimensions.widthMm, product.physical.shippingDimensions.heightMm].map(value => number.format(value)).join(' × ') + ' میلی‌متر'] as [string, string]] : []),
  ];
  return (
    <dl className="store-specification-list">
      {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      {(product.attributes || []).map((attribute, index) => (
        <div key={attribute.key + index}><dt>{attribute.label}</dt><dd>{attribute.value}{attribute.unitCode ? ' ' + catalogUnitName(attribute.unitCode) : ''}</dd></div>
      ))}
    </dl>
  );
}


function PurchaseCard({
  selected, unitCode, setUnitCode, unitOptions, quantity, setQuantity, qualityCode, setQualityCode, qualityOptions,
  productBaseUnitCode, qualityLabel, qualityAvailableQuantity, existingCartQuantity, offer, offersLoading, offersError, ready, added, onAdd,
}: {
  selected: CatalogProduct;
  unitCode: string;
  setUnitCode: (value: string) => void;
  unitOptions: string[];
  quantity: number;
  setQuantity: (value: number) => void;
  qualityCode: string;
  setQualityCode: (value: string) => void;
  qualityOptions: Array<{ value: string; label: string }>;
  productBaseUnitCode: string;
  qualityLabel: string;
  qualityAvailableQuantity: number;
  existingCartQuantity: number;
  offer: MarketplaceOffer | null;
  offersLoading: boolean;
  offersError: string;
  ready: boolean;
  added: boolean;
  onAdd: () => void;
}) {
  const unitName = catalogUnitName(unitCode);
  const unitRatio = offer ? offerUnitRatio(offer, unitCode, productBaseUnitCode) : null;
  const supportedUnits = offer
    ? unitOptions.filter(code => offerUnitRatio(offer, code, productBaseUnitCode) !== null)
    : unitOptions;
  const unitSupported = unitRatio !== null;
  const requiredBaseQuantity = unitSupported ? quantity * Number(unitRatio) : 0;
  const pricePerSelectedUnit = offer && unitSupported ? Math.ceil(offerPriceForQuality(offer, qualityCode) * Number(unitRatio)) : null;
  const currencyLabel = offer?.currencyCode === 'IRR' ? 'ریال' : offer?.currencyCode || '—';
  const canAdd = Boolean(ready && offer && unitSupported && qualityAvailableQuantity > 0 &&
    requiredBaseQuantity + existingCartQuantity <= qualityAvailableQuantity + 0.000001);
  const sellerLocation = offer
    ? [offer.location?.warehouseName, offer.location?.city, offer.location?.province].filter(Boolean).join('، ')
    : '';

  return (
    <aside className="store-purchase-card" aria-label="خرید محصول">
      <div className="store-purchase-card-heading">
        <div><span>عرضه‌کننده محصول</span><h2>خرید محصول</h2></div>
        <span className="store-mock-badge">{offer ? 'فروشنده انتخاب‌شده' : offersLoading ? 'در حال دریافت' : 'بدون عرضه این کیفیت'}</span>
      </div>

      <div className="store-mock-seller">
        <span className="store-mock-seller-icon">
          {offer?.sellerType === 'producer' ? <Sprout size={19}/> : <Store size={19}/>}
        </span>
        <div>
          {offer
            ? <Link href={sellerProfileHref(offer)} className="store-seller-profile-link" prefetch={false}>
                <strong>{offer.sellerName}</strong>
                <span>مشاهده صفحه فروشگاه <ArrowLeft size={11}/></span>
              </Link>
            : <strong>{offersLoading ? 'در حال دریافت فهرست فروشندگان...' : 'عرضه‌کننده فعالی ثبت نشده است'}</strong>}
          <small>
            {offer
              ? <><MapPin size={13}/> {sellerLocation || 'موقعیت فروشنده ثبت نشده'}</>
              : offersError ? 'دریافت فهرست فروشندگان ناموفق بود' : 'با ثبت عرضه فعال، فروشنده در این قسمت نمایش داده می‌شود.'}
          </small>
        </div>
      </div>
      <div className="store-mock-seller-meta">
        <span><BadgeCheck size={14}/> {offer ? (offer.sellerType === 'producer' ? 'تولیدکننده' : 'کسب‌وکار عرضه‌کننده') : 'بدون فروشنده انتخاب‌شده'}</span>
        <span><ShieldCheck size={14}/> {offer ? 'عرضه واقعی و قابل رهگیری' : 'عرضه قابل سفارش وجود ندارد'}</span>
      </div>

      <div className="store-mock-commercial">
        <div><span>قیمت هر {unitName}</span><strong>{pricePerSelectedUnit === null ? '—' : number.format(pricePerSelectedUnit)} <small>{currencyLabel}</small></strong></div>
        <div><span>موجودی کیفیت {qualityLabel}</span><strong>{quantityNumber.format(qualityAvailableQuantity)} <small>{offer ? catalogUnitName(offer.unitCode) : unitName}</small></strong></div>
      </div>

      <label className="store-purchase-unit">
        <span>واحد سفارش</span>
        {supportedUnits.length > 0
          ? <select value={unitCode} onChange={event => setUnitCode(event.target.value)}>
              {supportedUnits.map(code => <option key={code} value={code}>{catalogUnitName(code)}</option>)}
            </select>
          : <strong>{unitName} · واحد عرضه با کاتالوگ محصول سازگار نیست</strong>}
        {offer?.secondaryUnitCode &&
          unitCode.trim().toLocaleLowerCase() === offer.secondaryUnitCode.trim().toLocaleLowerCase() &&
          Number(offer.secondaryToBaseNumerator) > 0 &&
          Number(offer.secondaryToBaseDenominator) > 0 &&
          <small>هر ۱ {catalogUnitName(offer.secondaryUnitCode)} معادل {quantityNumber.format(Number(offer.secondaryToBaseNumerator) / Number(offer.secondaryToBaseDenominator))} {catalogUnitName(offer.unitCode)} است.</small>}
      </label>

      {qualityOptions.length > 0 ? <label className="store-purchase-unit">
        <span>کیفیت محصول</span>
        <select value={qualityCode} onChange={event => setQualityCode(event.target.value)}>
          {qualityOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <small>شناسه این ردیف: <bdi>{selected.sku}{qualityCode}</bdi></small>
      </label> : <div className="store-purchase-unit"><span>کیفیت محصول</span><strong>طبقه‌بندی‌نشده</strong><small>شناسه این ردیف: <bdi>{selected.sku}0</bdi></small></div>}

      <div className="store-purchase-quantity">
        <span>تعداد سفارش</span>
        <div className="store-quantity-control">
          <button type="button" aria-label="افزایش تعداد" disabled={quantity >= 9999} onClick={() => setQuantity(Math.min(9999, quantity + 1))}><Plus size={16}/></button>
          <input aria-label="تعداد محصول" type="number" min={1} max={9999} value={quantity}
            onChange={event => setQuantity(Math.max(1, Math.min(9999, Math.floor(Number(event.target.value) || 1))))}/>
          <button type="button" aria-label="کاهش تعداد" disabled={quantity <= 1} onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={16}/></button>
        </div>
      </div>

      <div className="store-purchase-total">
        <span>جمع تقریبی</span>
        <strong>{pricePerSelectedUnit === null ? '—' : number.format(pricePerSelectedUnit * quantity)} <small>{currencyLabel}</small></strong>
      </div>

      <button type="button" className="store-purchase-add" disabled={!canAdd} onClick={onAdd}>
        <ShoppingCart size={17}/> افزودن عرضه انتخاب‌شده به سبد
      </button>
      {offer && !unitSupported && <small className="store-purchase-disclaimer">این فروشنده فقط واحدهای پشتیبانی‌شده در عرضه را ارائه می‌کند.</small>}
      {offer && unitSupported && requiredBaseQuantity + existingCartQuantity > qualityAvailableQuantity + 0.000001 && <small className="store-purchase-disclaimer">با احتساب مقدار همین عرضه در سبد خرید، موجودی این کیفیت برای تعداد درخواستی کافی نیست.</small>}
      <WeeklyBasketToggle productId={selected._id} productName={selected.name}/>
      {added && <Link className="store-purchase-cart-link" href="/cart"><CheckCircle2 size={16}/> محصول به سبد اضافه شد؛ مشاهده سبد <ArrowLeft size={15}/></Link>}
      <p className="store-purchase-disclaimer">
        {offer
          ? 'قیمت و موجودی از عرضه واقعی فروشنده دریافت شده‌اند. انتخاب فروشنده و کیفیت در سبد خرید حفظ می‌شود؛ ثبت نهایی سفارش تا تکمیل checkout غیرفعال است.'
          : offersLoading ? 'در حال دریافت عرضه‌های فعال...' : offersError || 'برای این کیفیت، فروشنده دارای موجودی قابل سفارش پیدا نشد.'}
      </p>
    </aside>
  );
}

export default function ProductDetailView({
  product, category, relatedProducts,
}: {
  product: CatalogProduct;
  category: CatalogCategory | null;
  relatedProducts: CatalogProduct[];
}) {
  const variants = product.variants || [];
  const [variantId, setVariantId] = useState('');
  const [unitCode, setUnitCode] = useState(product.baseUnitCode);
  const [added, setAdded] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [qualityCode, setQualityCode] = useState('1');
  const [offers, setOffers] = useState<MarketplaceOffer[]>([]);
  const [offersLoading, setOffersLoading] = useState(true);
  const [offersError, setOffersError] = useState('');
  const [offerWarnings, setOfferWarnings] = useState<string[]>([]);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const { addItem, ready, items } = useStoreCart();
  const [tab, setTab] = useState<'description' | 'sellers' | 'specifications' | 'reviews'>('description');
  const selected = variants.find(item => item._id === variantId) || product;
  const productQualityOptions = useMemo(() => qualityOptionsForProduct(product), [product]);
  useEffect(() => {
    setQualityCode(current => productQualityOptions.some(option => option.value === current) ? current : (productQualityOptions[0]?.value || '0'));
  }, [selected._id, productQualityOptions]);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadOffers() {
      setOffersLoading(true);
      setOffersError('');
      setOffers([]);
      setOfferWarnings([]);
      setSelectedOfferId('');
      try {
        const response = await fetch('/api/marketplace/product-offers?coreProductId=' + encodeURIComponent(selected._id), {
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload?.message || 'دریافت فهرست فروشندگان ناموفق بود.');
        if (!active) return;
        const items: MarketplaceOffer[] = Array.isArray(payload.items) ? payload.items : [];
        setOffers(items);
        // The API returns offers ordered by lowest price; the first active offer is the default seller.
        setSelectedOfferId(items[0]?.id || '');
        setOfferWarnings(Array.isArray(payload.warnings) ? payload.warnings : []);
      } catch (reason) {
        if (!active || controller.signal.aborted) return;
        setOffersError(reason instanceof Error ? reason.message : 'ارتباط با فهرست فروشندگان برقرار نشد.');
        setOffers([]);
        setSelectedOfferId('');
        setOfferWarnings([]);
      } finally {
        if (active && !controller.signal.aborted) setOffersLoading(false);
      }
    }

    void loadOffers();
    return () => {
      active = false;
      controller.abort();
    };
  }, [selected._id]);
  const unitOptions = useMemo(
    () => [...new Set([selected.baseUnitCode, ...(selected.alternativeUnitCodes || [])].filter(Boolean))],
    [selected],
  );
  const eligibleOffers = useMemo(
    () => offers.filter(offer =>
      offerAvailableForQuality(offer, qualityCode) > 0 &&
      offerUnitRatio(offer, selected.baseUnitCode, selected.baseUnitCode) !== null,
    ),
    [offers, qualityCode, selected.baseUnitCode],
  );
  useEffect(() => {
    if (eligibleOffers.some(offer => offer.id === selectedOfferId)) return;
    setSelectedOfferId(eligibleOffers[0]?.id || '');
  }, [eligibleOffers, selectedOfferId]);
  const selectedOffer = eligibleOffers.find(offer => offer.id === selectedOfferId) || null;
  const supportedUnitOptions = useMemo(
    () => {
      if (!selectedOffer) return unitOptions;
      const offerUnits = selectedOffer.secondaryUnitCode
        ? [...unitOptions, selectedOffer.secondaryUnitCode]
        : unitOptions;
      return [...new Set(offerUnits)].filter(code => offerUnitRatio(selectedOffer, code, selected.baseUnitCode) !== null);
    },
    [selectedOffer, unitOptions, selected.baseUnitCode],
  );
  useEffect(() => {
    if (selectedOffer && supportedUnitOptions.length > 0 && !supportedUnitOptions.includes(unitCode)) {
      setUnitCode(supportedUnitOptions[0]);
    }
  }, [selectedOffer, supportedUnitOptions, unitCode]);
  const selectedQualityLabel = productQualityOptions.find(option => option.value === qualityCode)?.label || 'طبقه‌بندی‌نشده';
  const selectedQualityAvailable = selectedOffer ? offerAvailableForQuality(selectedOffer, qualityCode) : 0;
  const existingSellerCartQuantity = selectedOffer
    ? items.filter(item =>
        item.productId === selected._id &&
        item.qualityCode === qualityCode &&
        item.sellerType === selectedOffer.sellerType &&
        item.sellerId === selectedOffer.sellerId &&
        item.offerId === selectedOffer.offerId,
      ).reduce((sum, item) => {
        const ratio = offerUnitRatio(selectedOffer, item.unitCode, selected.baseUnitCode);
        return sum + (ratio === null ? 0 : Number(item.quantity || 0) * ratio);
      }, 0)
    : 0;
  const brand = catalogName(product.brandId);
  const categoryId = catalogId(product.categoryId);
  const title = product.title || product.name;
  const description = selected.description || product.description || selected.shortDescription || product.shortDescription || 'توضیحات تکمیلی این محصول هنوز ثبت نشده است.';
  const physical = selected.physical || product.physical;

  return (
    <main className="store-catalog-page store-product-detail-page">
      <div className="store-catalog-wrap">
        <nav className="store-breadcrumb" aria-label="مسیر صفحه">
          <Link href="/">صفحه اصلی</Link><span>/</span><Link href="/products">محصولات</Link>
          {category && <><span>/</span><Link href={'/products?category=' + encodeURIComponent(category._id)}>{category.name}</Link></>}
          <span>/</span><span aria-current="page">{title}</span>
        </nav>

        <article className="store-detail-overview">
          <ProductGallery key={selected._id} product={selected}/>
          <section className="store-detail-summary">
            <div className="store-detail-kicker"><BadgeCheck size={16}/> محصول منتشرشده در کاتالوگ دهات</div>
            {category && <Link className="store-detail-category" href={'/products?category=' + encodeURIComponent(category._id)}>{category.name}</Link>}
            <h1>{title}</h1>
            {brand && <p className="store-detail-brand">برند: <strong>{brand}</strong></p>}
            <p className="store-detail-sku">کد کالا: <bdi>{selected.sku}</bdi></p>
            <p className="store-detail-short">{selected.shortDescription || product.shortDescription || description}</p>

            {variants.length > 0 && (
              <fieldset className="store-variant-picker">
                <legend>گزینه‌های محصول</legend>
                <label><input type="radio" name="product-variant" checked={!variantId} onChange={() => { setVariantId(''); setUnitCode(product.baseUnitCode); setQuantity(1); setQualityCode(productQualityOptions[0]?.value || '0'); setAdded(false); }}/><span>محصول اصلی</span></label>
                {variants.map(variant => (
                  <label key={variant._id}><input type="radio" name="product-variant" checked={variantId === variant._id} onChange={() => { setVariantId(variant._id); setUnitCode(variant.baseUnitCode); setQuantity(1); setQualityCode(productQualityOptions[0]?.value || '0'); setAdded(false); }}/><span>{variant.name}{variant.sku ? ' · ' + variant.sku : ''}</span></label>
                ))}
              </fieldset>
            )}

            <section className="store-detail-inline-description">
              <h2>توضیحات محصول</h2>
              <p>{description}</p>
              {selected.attributes?.length ? (
                <div className="store-detail-attribute-chips">{selected.attributes.map(attribute => <span key={attribute.key}>{attribute.label}: <strong>{attribute.value}</strong></span>)}</div>
              ) : null}
            </section>
          </section>
          <PurchaseCard selected={selected} unitCode={unitCode} setUnitCode={value => { setUnitCode(value); setAdded(false); }}
            unitOptions={supportedUnitOptions} quantity={quantity} setQuantity={value => { setQuantity(value); setAdded(false); }}
            qualityCode={qualityCode} setQualityCode={value => { setQualityCode(value); setAdded(false); }}
            qualityOptions={productQualityOptions} productBaseUnitCode={selected.baseUnitCode} qualityLabel={selectedQualityLabel} qualityAvailableQuantity={selectedQualityAvailable} existingCartQuantity={existingSellerCartQuantity}
            offer={selectedOffer} offersLoading={offersLoading} offersError={offersError}
            ready={ready} added={added} onAdd={() => {
              if (!selectedOffer) return;
              const seller: StoreCartSellerSelection = {
                sellerType: selectedOffer.sellerType,
                sellerId: selectedOffer.sellerId,
                offerId: selectedOffer.offerId,
                sellerName: selectedOffer.sellerName,
                ...(selectedOffer.sellerCode ? { sellerCode: selectedOffer.sellerCode } : {}),
                ...(selectedOffer.secondaryUnitCode &&
                    Number.isSafeInteger(Number(selectedOffer.secondaryToBaseNumerator)) &&
                    Number(selectedOffer.secondaryToBaseNumerator) > 0 &&
                    Number.isSafeInteger(Number(selectedOffer.secondaryToBaseDenominator)) &&
                    Number(selectedOffer.secondaryToBaseDenominator) > 0
                  ? {
                      secondaryUnitCode: selectedOffer.secondaryUnitCode,
                      secondaryToBaseNumerator: Number(selectedOffer.secondaryToBaseNumerator),
                      secondaryToBaseDenominator: Number(selectedOffer.secondaryToBaseDenominator),
                    }
                  : {}),
              };
              addItem(selected, unitCode, quantity, qualityCode, seller);
              setAdded(true);
            }}/>
        </article>

        <nav className="store-detail-tabs" aria-label="بخش‌های صفحه محصول">
          <button type="button" aria-pressed={tab === 'description'} onClick={() => setTab('description')}><Info size={16}/> معرفی محصول</button>
          <button type="button" aria-pressed={tab === 'sellers'} onClick={() => setTab('sellers')}><Store size={16}/> فروشندگان و عرضه</button>
          <button type="button" aria-pressed={tab === 'reviews'} onClick={() => setTab('reviews')}><Star size={16}/> نظرات خریداران</button>
          <button type="button" aria-pressed={tab === 'specifications'} onClick={() => setTab('specifications')}><ClipboardList size={16}/> مشخصات فنی</button>
        </nav>

        {tab === 'description' && (
          <section className="store-detail-panel">
            <h2>معرفی محصول</h2>
            <p className="store-detail-description">{description}</p>
            {selected.attributes?.length ? (
              <div className="store-detail-attribute-chips">{selected.attributes.map(attribute => <span key={attribute.key}>{attribute.label}: <strong>{attribute.value}</strong></span>)}</div>
            ) : null}
          </section>
        )}

        {tab === 'sellers' && <SellerOffersPanel
          offers={offers}
          loading={offersLoading}
          error={offersError}
          warnings={offerWarnings}
          selectedOfferId={selectedOfferId}
          onSelectOffer={setSelectedOfferId}
          qualityCode={qualityCode}
          qualityLabel={selectedQualityLabel}
          productBaseUnitCode={selected.baseUnitCode}
        />}

        {tab === 'reviews' && <ReviewFeed productId={product._id} />}

        {tab === 'specifications' && (
          <section className="store-detail-panel">
            <h2>مشخصات فنی و بسته‌بندی</h2>
            <SpecificationRows product={selected}/>
            {physical && <div className="store-detail-transport-note"><Truck size={17}/><span>اطلاعات حمل و نگهداری مطابق مشخصات ثبت‌شده در کاتالوگ مرکزی است.</span></div>}
          </section>
        )}

        {relatedProducts.length > 0 && (
          <section className="store-related-products">
            <div className="store-related-heading"><div><small>پیشنهادهای مرتبط</small><h2>محصولات مرتبط</h2></div><Link href="/products">مشاهده همه محصولات <ArrowLeft size={15}/></Link></div>
            <div className="store-related-grid">
              {relatedProducts.map(item => (
                <Link href={catalogProductHref(item)} className="store-related-card" key={item._id}>
                  <Image src={catalogProductImage(item)} alt={item.imageAlt || item.name} width={160} height={120} unoptimized/>
                  <span>{item.name}</span><ChevronLeft size={17}/>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
