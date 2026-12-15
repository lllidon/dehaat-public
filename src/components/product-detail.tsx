'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft, BadgeCheck, Box, ChevronLeft, ChevronRight, ClipboardList, MapPin, Minus, Plus, Star,
  Image as ImageIcon, Info, Package, ShieldCheck, Store, Truck, ShoppingCart, CheckCircle2,
} from 'lucide-react';
import { useStoreCart } from '@/components/store-cart-provider';
import WeeklyBasketToggle from '@/components/weekly-basket-toggle';
import {
  CatalogCategory, CatalogProduct, catalogId, catalogName,
  catalogMediaUrl, catalogProductHref, catalogProductImage, catalogUnitName,
} from '@/lib/catalog';

const number = new Intl.NumberFormat('fa-IR');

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
  selected, unitCode, setUnitCode, unitOptions, quantity, setQuantity, ready, added, onAdd,
}: {
  selected: CatalogProduct;
  unitCode: string;
  setUnitCode: (value: string) => void;
  unitOptions: string[];
  quantity: number;
  setQuantity: (value: number) => void;
  ready: boolean;
  added: boolean;
  onAdd: () => void;
}) {
  const unitName = catalogUnitName(unitCode);
  const mockPrice = 185000;
  const mockStock = 250;

  return (
    <aside className="store-purchase-card" aria-label="خرید محصول">
      <div className="store-purchase-card-heading">
        <div><span>عرضه‌کننده محصول</span><h2>خرید محصول</h2></div>
        <span className="store-mock-badge">اطلاعات نمونه</span>
      </div>

      <div className="store-mock-seller">
        <span className="store-mock-seller-icon"><Store size={19}/></span>
        <div><strong>تأمین‌کننده نمونه دهات</strong><small><MapPin size={13}/> قم، ایران</small></div>
      </div>
      <div className="store-mock-seller-meta">
        <span><Star size={14} fill="currentColor"/> <bdi>۴٫۸ از ۵</bdi> <small>امتیاز نمونه</small></span>
        <span><ShieldCheck size={14}/> پروفایل نمایشی</span>
      </div>

      <div className="store-mock-commercial">
        <div><span>قیمت واحد <small>نمونه</small></span><strong>{number.format(mockPrice)} <small>تومان</small></strong></div>
        <div><span>موجودی نمونه</span><strong>{number.format(mockStock)} <small>{unitName}</small></strong></div>
      </div>

      <label className="store-purchase-unit">
        <span>واحد سفارش</span>
        <select value={unitCode} onChange={event => setUnitCode(event.target.value)}>
          {unitOptions.map(code => <option key={code} value={code}>{catalogUnitName(code)}</option>)}
        </select>
      </label>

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
        <span>جمع نمایشی</span>
        <strong>{number.format(mockPrice * quantity)} <small>تومان</small></strong>
      </div>

      <button type="button" className="store-purchase-add" disabled={!ready} onClick={onAdd}>
        <ShoppingCart size={17}/> افزودن به سبد خرید
      </button>
      <WeeklyBasketToggle productId={selected._id} productName={selected.name}/>
      {added && <Link className="store-purchase-cart-link" href="/cart"><CheckCircle2 size={16}/> محصول به سبد اضافه شد؛ مشاهده سبد <ArrowLeft size={15}/></Link>}
      <p className="store-purchase-disclaimer">نام فروشنده، امتیاز، قیمت و موجودی صرفاً داده‌های ماک برای نمایش رابط کاربری هستند و پیشنهاد واقعی فروشنده محسوب نمی‌شوند.</p>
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
  const { addItem, ready } = useStoreCart();
  const [tab, setTab] = useState<'description' | 'sellers' | 'specifications'>('description');
  const selected = variants.find(item => item._id === variantId) || product;
  const unitOptions = [...new Set([selected.baseUnitCode, ...(selected.alternativeUnitCodes || [])].filter(Boolean))];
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
                <label><input type="radio" name="product-variant" checked={!variantId} onChange={() => { setVariantId(''); setUnitCode(product.baseUnitCode); setQuantity(1); setAdded(false); }}/><span>محصول اصلی</span></label>
                {variants.map(variant => (
                  <label key={variant._id}><input type="radio" name="product-variant" checked={variantId === variant._id} onChange={() => { setVariantId(variant._id); setUnitCode(variant.baseUnitCode); setQuantity(1); setAdded(false); }}/><span>{variant.name}{variant.sku ? ' · ' + variant.sku : ''}</span></label>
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
            unitOptions={unitOptions} quantity={quantity} setQuantity={value => { setQuantity(value); setAdded(false); }}
            ready={ready} added={added} onAdd={() => { addItem(selected, unitCode, quantity); setAdded(true); }}/>
        </article>

        <nav className="store-detail-tabs" aria-label="بخش‌های صفحه محصول">
          <button type="button" aria-pressed={tab === 'description'} onClick={() => setTab('description')}><Info size={16}/> معرفی محصول</button>
          <button type="button" aria-pressed={tab === 'sellers'} onClick={() => setTab('sellers')}><Store size={16}/> فروشندگان و عرضه</button>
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

        {tab === 'sellers' && (
          <section className="store-detail-panel store-sellers-placeholder">
            <span><Store size={30}/></span>
            <h2>فروشندگان و شرایط عرضه</h2>
            <p>کاتالوگ مرکزی دهات مشخصات مرجع کالا را نگهداری می‌کند. قیمت، موجودی، بسته‌بندی قابل سفارش و شرایط تحویل باید از پیشنهادهای فعال کسب‌وکارهای عرضه‌کننده دریافت شود.</p>
            <p>در این نسخه اطلاعات مرجع محصول نمایش داده می‌شود و پیشنهادهای فروشندگان هنوز به این صفحه متصل نشده‌اند.</p>
            <Link href="/login">ورود به حساب مشتری <ArrowLeft size={15}/></Link>
          </section>
        )}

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
