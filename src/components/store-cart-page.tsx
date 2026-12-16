'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft, ArrowRight, CheckCircle2, CreditCard, MapPin, Minus, Package,
  Plus, ShoppingCart, Trash2, Truck, Wallet,
} from 'lucide-react';
import { useStoreCart, type CartDeliveryMethod, type CartPaymentMethod, type StoreCartItem } from '@/components/store-cart-provider';
import WeeklyBasketCartSummary from '@/components/weekly-basket-cart-summary';

const number = new Intl.NumberFormat('fa-IR');

function CartLine({
  item, setQuantity, setUnit, setQuality, removeItem,
}: {
  item: StoreCartItem;
  setQuantity: (id: string, quantity: number) => void;
  setUnit: (id: string, unitCode: string) => void;
  setQuality: (id: string, qualityCode: string) => void;
  removeItem: (id: string) => void;
}) {
  return (
    <article className="dehaat-cart-item">
      <Link href={'/products/' + encodeURIComponent(item.slug)} className="dehaat-cart-item-image">
        <Image src={item.imageUrl || '/images/hero-grocery.jpg'} alt={item.imageAlt || item.name} width={110} height={110} unoptimized/>
      </Link>
      <div className="dehaat-cart-item-main">
        <div className="dehaat-cart-item-heading">
          <div>
            {item.categoryName && <span>{item.categoryName}</span>}
            <h2><Link href={'/products/' + encodeURIComponent(item.slug)}>{item.title || item.name}</Link></h2>
            <small>شناسه نهایی کالا: <bdi>{item.sku || '—'}</bdi></small>
            {item.sellerName
              ? <small>فروشنده: <strong>{item.sellerName}</strong> · {item.sellerType === 'business' ? 'کسب‌وکار' : 'تولیدکننده'}</small>
              : <small>فروشنده انتخاب نشده · <Link href={'/products/' + encodeURIComponent(item.slug)}>انتخاب فروشنده</Link></small>}
          </div>
          <button type="button" className="dehaat-cart-remove" onClick={() => removeItem(item.id)} aria-label={'حذف ' + item.name}>
            <Trash2 size={17}/>
          </button>
        </div>
        <div className="dehaat-cart-item-controls">
          {item.sellerType
            ? <div className="dehaat-cart-unit"><span>واحد عرضه</span><strong>{item.unitName}</strong><small>واحد عرضه‌کننده برای حفظ تطابق موجودی ثابت است.</small></div>
            : <label className="dehaat-cart-unit">
                <span>واحد خرید</span>
                <select value={item.unitCode} onChange={event => setUnit(item.id, event.target.value)}>
                  {item.unitOptions.map(unit => <option value={unit.code} key={unit.code}>{unit.name}</option>)}
                </select>
              </label>}
          {item.qualityOptions.length > 0 ? <label className="dehaat-cart-unit">
            <span>کیفیت</span>
            <select value={item.qualityCode} onChange={event => setQuality(item.id, event.target.value)}>
              {item.qualityOptions.map(option => <option value={option.code} key={option.code} disabled={option.isActive === false}>{option.label}{option.isActive === false ? ' · غیرفعال' : ''}</option>)}
            </select>
          </label> : <div className="dehaat-cart-unit"><span>کیفیت</span><strong>{item.qualityLabel || 'طبقه‌بندی‌نشده'}</strong></div>}
          {item.qualityOptions.some(option => option.code === item.qualityCode && option.isActive === false) && <small className="dehaat-cart-quality-warning">این کیفیت غیرفعال شده است؛ برای سفارش، کیفیت فعال دیگری انتخاب کنید.</small>}
          <div className="dehaat-cart-quantity" aria-label={'تعداد ' + item.name}>
            <button type="button" onClick={() => setQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1} aria-label="کاهش تعداد"><Minus size={15}/></button>
            <output aria-live="polite">{number.format(item.quantity)}</output>
            <button type="button" onClick={() => setQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= 9999} aria-label="افزایش تعداد"><Plus size={15}/></button>
          </div>
          <div className="dehaat-cart-line-price">
            <span>قیمت فعلی</span>
            <strong>استعلام قیمت</strong>
          </div>
        </div>
      </div>
    </article>
  );
}

const deliveryOptions: Array<{ value: CartDeliveryMethod; title: string; description: string; icon: typeof Truck }> = [
  { value: 'platform_logistics', title: 'ارسال از طریق دهات', description: 'هماهنگی حمل توسط شبکه لجستیک دهات؛ هزینه در این مرحله محاسبه نمی‌شود.', icon: Truck },
  { value: 'seller_delivery', title: 'ارسال توسط فروشنده', description: 'تحویل سفارش با هماهنگی عرضه‌کننده؛ هزینه فعلاً صفر در نظر گرفته می‌شود.', icon: Package },
  { value: 'customer_pickup', title: 'دریافت حضوری', description: 'دریافت از محل عرضه‌کننده پس از هماهنگی؛ نشانی و زمان تحویل بعداً تأیید می‌شود.', icon: MapPin },
];

const paymentOptions: Array<{ value: CartPaymentMethod; title: string; description: string; icon: typeof Wallet }> = [
  { value: 'wallet', title: 'کیف پول کارسا', description: 'پرداخت از اعتبار کیف پول دهات؛ اتصال و کنترل موجودی کیف پول در مرحله بعد انجام می‌شود.', icon: Wallet },
  { value: 'online', title: 'پرداخت آنلاین', description: 'پرداخت از درگاه بانکی؛ درگاه هنوز به فرایند خرید متصل نشده است.', icon: CreditCard },
  { value: 'pay_on_delivery', title: 'پرداخت هنگام تحویل', description: 'تسویه پس از تحویل، مطابق شرایطی که در مرحله نهایی سفارش تعیین می‌شود.', icon: CheckCircle2 },
];

export default function StoreCartPage() {
  const {
    items, count, ready, authenticated, syncError, deliveryMethod, paymentMethod, note,
    setQuantity, setUnit, setQuality, removeItem, clearCart, setDeliveryMethod,
    setPaymentMethod, setNote,
  } = useStoreCart();
  const [confirmClear, setConfirmClear] = useState(false);

  const deliveryLabel = deliveryOptions.find(option => option.value === deliveryMethod)?.title || deliveryOptions[0].title;
  const paymentLabel = paymentOptions.find(option => option.value === paymentMethod)?.title || paymentOptions[0].title;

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
          <div className="dehaat-cart-count"><strong>{number.format(count)}</strong><span>واحد در سبد</span></div>
        </header>

        {!ready ? (
          <div className="dehaat-cart-empty" role="status">در حال بارگذاری سبد خرید...</div>
        ) : items.length === 0 ? (
          <section className="dehaat-cart-empty">
            <span><ShoppingCart size={36}/></span>
            <h2>سبد خرید شما خالی است</h2>
            <p>برای شروع، محصولات موردنظر خود را از کاتالوگ دهات انتخاب کنید.</p>
            <Link href="/products" className="dehaat-cart-primary">مشاهده محصولات <ArrowLeft size={17}/></Link>
          </section>
        ) : (
          <div className="dehaat-cart-layout">
            <section className="dehaat-cart-panel" aria-labelledby="dehaat-cart-items-title">
              <div className="dehaat-cart-panel-heading">
                <div><h2 id="dehaat-cart-items-title">اقلام سبد</h2><span>{number.format(items.length)} قلم کالا</span></div>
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
                {items.map(item => <CartLine key={item.id} item={item} setQuantity={setQuantity} setUnit={setUnit} setQuality={setQuality} removeItem={removeItem}/>)}
              </div>
              <div className="dehaat-cart-continue"><Link href="/products"><ArrowRight size={16}/> ادامه خرید و افزودن کالا</Link></div>
            </section>

            <aside className="dehaat-cart-checkout">
              <section className="dehaat-cart-panel">
                <div className="dehaat-cart-section-title"><Truck size={19}/><h2>روش ارسال و تحویل</h2></div>
                <fieldset className="dehaat-cart-options">
                  <legend>روش تحویل سفارش را انتخاب کنید</legend>
                  {deliveryOptions.map(option => {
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
                <p className="dehaat-cart-note"><MapPin size={15}/> انتخاب نشانی دقیق، زمان‌بندی و محاسبه کرایه پس از اتصال دفتر نشانی مشتری و زیرسیستم لجستیک تکمیل می‌شود.</p>
              </section>

              <section className="dehaat-cart-panel">
                <div className="dehaat-cart-section-title"><Wallet size={19}/><h2>روش پرداخت</h2></div>
                <fieldset className="dehaat-cart-options">
                  <legend>روش پرداخت موردنظر را انتخاب کنید</legend>
                  {paymentOptions.map(option => {
                    const Icon = option.icon;
                    return (
                      <label className="dehaat-cart-option" key={option.value}>
                        <input type="radio" name="dehaat-payment" value={option.value} checked={paymentMethod === option.value} onChange={() => setPaymentMethod(option.value)}/>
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
                  <div><dt>تعداد اقلام</dt><dd>{number.format(count)} واحد</dd></div>
                  <div><dt>جمع کالاها</dt><dd>پس از استعلام قیمت</dd></div>
                  <div><dt>هزینه ارسال</dt><dd>پس از تعیین روش ارسال</dd></div>
                  <div className="dehaat-cart-total"><dt>مبلغ نهایی</dt><dd>پس از تأیید عرضه‌کننده</dd></div>
                </dl>
                <label className="dehaat-cart-order-note">
                  <span>توضیحات سفارش <small>(اختیاری)</small></span>
                  <textarea value={note} onChange={event => setNote(event.target.value)} maxLength={1000} rows={3} placeholder="نکته‌ای درباره سفارش یا نحوه تحویل دارید؟"/>
                </label>
                <div className="dehaat-cart-zero-notice">
                  <CheckCircle2 size={17}/>
                  <span>قیمت نهایی پس از استعلام از عرضه‌کننده و محاسبه هزینه ارسال مشخص می‌شود.</span>
                </div>
                {syncError && <p className="dehaat-cart-submit-hint" role="alert">خطا در همگام‌سازی سبد: {syncError}</p>}
                {!authenticated ? (
                  <Link href="/login?returnTo=%2Fcart" className="dehaat-cart-login-link">ورود یا ثبت‌نام برای ادامه خرید <ArrowLeft size={16}/></Link>
                ) : (
                  <button type="button" className="dehaat-cart-submit" disabled title="صدور فاکتور پس از تکمیل قیمت‌گذاری و موجودی فعال می‌شود.">
                    سبد خرید در حساب شما ذخیره شد
                  </button>
                )}
                <p className="dehaat-cart-submit-hint">ثبت فاکتور و دریافت وجه پس از تکمیل قیمت‌گذاری، موجودی و سرویس پرداخت فعال خواهد شد.</p>
                <div className="dehaat-cart-selection-summary"><span>روش تحویل: {deliveryLabel}</span><span>روش پرداخت: {paymentLabel}</span></div>
              </section>
            </aside>
          </div>
        )}
        <WeeklyBasketCartSummary/>
      </div>
    </main>
  );
}
