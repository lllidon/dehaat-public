'use client';

import {useRef,useState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {ArrowLeft,ArrowRight,CalendarDays,ChevronDown,ChevronUp,Clock3,MapPin,Minus,Plus,Settings2,ShoppingBasket,ShoppingCart,Trash2,X} from 'lucide-react';
import {useStoreCart} from '@/components/store-cart-provider';
import {useWeeklyBasket,type WeeklyBasketItem,type WeeklyBasketProduct} from '@/components/weekly-basket-provider';
import WeeklyBasketSubscription from '@/components/weekly-basket-subscription';
import {catalogUnitName,type CatalogProduct} from '@/lib/catalog';
import styles from './weekly-basket-page.module.css';

const number=new Intl.NumberFormat('fa-IR');
const dates=new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'});
const days:Record<number,string>={1:'دوشنبه',2:'سه‌شنبه',3:'چهارشنبه',4:'پنجشنبه',5:'جمعه',6:'شنبه',7:'یکشنبه'};
const frequencies:Record<string,string>={daily:'هر روز',weekly:'هفته‌ای یک‌بار',twice_weekly:'هفته‌ای دو بار'};

function cartProduct(product:WeeklyBasketProduct):CatalogProduct {
  return {
    _id:product._id,name:product.name,title:product.title,slug:product.slug,sku:product.sku,
    imageUrl:product.imageUrl,thumbnailUrl:product.imageUrl,imageAlt:product.imageAlt,
    categoryId:'',baseUnitCode:product.baseUnitCode,alternativeUnitCodes:product.alternativeUnitCodes,
    description:product.description,shortDescription:product.shortDescription,attributes:product.attributes,
  } as CatalogProduct;
}


function ProductRow({item,selected,onSelect,onQuantity,onRemove,onAdd,busy,cartReady}:{
  item:WeeklyBasketItem;
  selected:boolean;
  onSelect:(id:string,checked:boolean)=>void;
  onQuantity:(item:WeeklyBasketItem,quantity:number)=>void;
  onRemove:(item:WeeklyBasketItem)=>void;
  onAdd:(item:WeeklyBasketItem)=>void;
  busy:boolean;
  cartReady:boolean;
}) {
  const [detailsOpen,setDetailsOpen]=useState(false);
  const product=item.product;
  const name=product?.title||product?.name||'محصول غیرفعال';
  const unit=product?.baseUnitCode?catalogUnitName(product.baseUnitCode):'—';
  const available=item.isAvailable&&!!product;
  const productHref=product?'/products/'+encodeURIComponent(product.slug):'/products';
  return <article className={'dehaat-cart-item '+styles.line+(selected?' '+styles.selected:'')}>
    <div className={styles.media}>
      <input type="checkbox" className={styles.checkbox} checked={selected} disabled={!available||busy} onChange={event=>onSelect(item.productId,event.target.checked)} aria-label={'انتخاب '+name}/>
      <Link href={productHref} className="dehaat-cart-item-image">
        <Image src={product?.imageUrl||'/images/hero-grocery.jpg'} alt={product?.imageAlt||name} width={110} height={110} unoptimized/>
      </Link>
    </div>
    <div className="dehaat-cart-item-main">
      <div className="dehaat-cart-item-heading">
        <div className="dehaat-cart-item-identity">
          <span className="dehaat-cart-category">{product?.categoryName||'محصول دهات'}</span>
          <h2>{product?<Link href={productHref}>{name}</Link>:name}</h2>
          <div className="dehaat-cart-meta"><span>کد کالا: <bdi>{product?.sku||item.productId.slice(-8)}</bdi></span><span className={'weekly-stock-pill '+(available?'is-available':'is-unavailable')}>{available?'قابل سفارش':'نیازمند بررسی موجودی'}</span></div>
        </div>
        <button type="button" className="dehaat-cart-remove" disabled={busy} onClick={()=>onRemove(item)} aria-label={'حذف '+name}><Trash2 size={16}/></button>
      </div>
      <div className={styles.controls}>
        <div className={styles.control}><span>واحد خرید</span><strong>{unit}</strong></div>
        <div className={styles.control}><span>تعداد</span>
          <div className={'dehaat-cart-quantity '+styles.quantity}>
            <button type="button" disabled={busy||item.quantity<=1} onClick={()=>onQuantity(item,item.quantity-1)} aria-label={'کاهش تعداد '+name}><Minus size={15}/></button>
            <output aria-label={'تعداد '+name}>{number.format(item.quantity)}</output>
            <button type="button" disabled={busy||item.quantity>=9999} onClick={()=>onQuantity(item,item.quantity+1)} aria-label={'افزایش تعداد '+name}><Plus size={15}/></button>
          </div>
        </div>
        <div className={styles.control+' '+styles.price}><span>قیمت</span><strong>استعلام قیمت</strong><small>پس از انتخاب فروشنده</small></div>
      </div>
      <div className={styles.lineActions}>
        <button type="button" className="weekly-table-details" aria-expanded={detailsOpen} onClick={()=>setDetailsOpen(open=>!open)}>{detailsOpen?'بستن جزئیات':'جزئیات'} {detailsOpen?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button>
        <button type="button" className="weekly-table-add" disabled={busy||!available||!cartReady} onClick={()=>onAdd(item)}><ShoppingCart size={15}/> افزودن به سبد خرید</button>
      </div>
      {detailsOpen&&<div className="weekly-table-details-content">
        <p>{product?.description||product?.shortDescription||'توضیحات تکمیلی این محصول هنوز در کاتالوگ ثبت نشده است.'}</p>
        {product?.attributes?.length?product.attributes.map(attribute=><span key={attribute.key}>{attribute.label}: <b>{attribute.value}</b></span>):<small>مشخصات تکمیلی در دسترس نیست.</small>}
      </div>}
    </div>
  </article>;
}

export default function WeeklyBasketPage() {
  const weekly=useWeeklyBasket();
  const {addItem,ready:cartReady}=useStoreCart();
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState('');
  const [confirmClear,setConfirmClear]=useState(false);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const settingsDialog=useRef<HTMLDialogElement>(null);
  const items=weekly.items;
  const available=items.filter(item=>item.isAvailable&&item.product);
  const selectedAvailable=available.filter(item=>selectedIds.includes(item.productId));
  const selectOne=(id:string,checked:boolean)=>setSelectedIds(old=>checked?[...new Set([...old,id])]:old.filter(value=>value!==id));
  const selectAll=(checked:boolean)=>setSelectedIds(checked?available.map(item=>item.productId):[]);
  const change=async(item:WeeklyBasketItem,quantity:number)=>{
    setBusy(item.productId);setMessage('');setError('');
    try {
      if(quantity<1){await weekly.remove(item.productId);setSelectedIds(old=>old.filter(id=>id!==item.productId));}
      else await weekly.set(item.productId,quantity);
    } catch(error) {
      setError(error instanceof Error?error.message:'تغییر سبد هفتگی انجام نشد.');
    } finally {setBusy('');}
  };
  const clear=async()=>{
    setBusy('all');setMessage('');setError('');
    try {await weekly.clear();setSelectedIds([]);setConfirmClear(false);}
    catch(error){setError(error instanceof Error?error.message:'خالی کردن سبد هفتگی انجام نشد.');}
    finally {setBusy('');}
  };
  const addOne=(item:WeeklyBasketItem)=>{
    if(item.product&&item.isAvailable&&cartReady){
      addItem(cartProduct(item.product),item.product.baseUnitCode,item.quantity);
      setError('');setMessage(item.product.name+' به سبد خرید اضافه شد.');
    }
  };
  const addMany=(list:WeeklyBasketItem[])=>{
    if(!cartReady||!list.length)return;
    list.forEach(item=>{if(item.product&&item.isAvailable)addItem(cartProduct(item.product),item.product.baseUnitCode,item.quantity);});
    setError('');setMessage(number.format(list.length)+' قلم محصول به سبد خرید اضافه شد.');
  };
  const allSelected=available.length>0&&selectedAvailable.length===available.length;
  const locked=!!busy||weekly.pending;
  const sub=weekly.subscriptionSnapshot?.subscription;
  const address=weekly.subscriptionSnapshot?.addresses.find(item=>item.id===sub?.delivery?.addressId);
  const scheduleDays=(sub?.schedule?.weekdays||[]).map((day:number)=>days[day]).filter(Boolean).join('، ');
  const status=sub?.status==='active'?'اشتراک فعال':sub?.status==='paused'?'متوقف‌شده':sub?.status==='cancelled'?'لغوشده':'بدون برنامه فعال';

  return <main className="dehaat-cart-page" dir="rtl">
    <div className="dehaat-cart-wrap">
      <nav className="store-breadcrumb" aria-label="مسیر صفحه"><Link href="/">صفحه اصلی</Link><span>/</span><Link href="/products">محصولات</Link><span>/</span><span aria-current="page">سبد هفتگی</span></nav>
      <header className="dehaat-cart-hero">
        <div><span className="dehaat-cart-kicker"><CalendarDays size={16}/> خرید برنامه‌ریزی‌شده</span><h1>سبد خرید هفتگی من</h1><p>فهرست خریدهای همیشگی خود را مدیریت کنید و در صورت نیاز به سبد خرید منتقل کنید.</p></div>
        <div className="dehaat-cart-count"><strong>{number.format(items.length)}</strong><span>قلم کالا</span></div>
      </header>
      {!weekly.ready?<div className="dehaat-cart-empty" role="status">در حال دریافت سبد هفتگی...</div>:!weekly.authenticated?
        <section className="dehaat-cart-empty"><span><CalendarDays size={36}/></span><h2>وارد حساب مشتری شوید</h2><p>برای ذخیره فهرست خرید و تنظیم برنامه تحویل، ابتدا وارد حساب خود شوید.</p><Link className="dehaat-cart-primary" href="/login?returnTo=%2Fweekly-basket">ورود به حساب <ArrowLeft size={16}/></Link></section>:
        <div className={'dehaat-cart-layout '+styles.layout}>
          <section className="dehaat-cart-panel" aria-labelledby="weekly-products-title">
            <div className="dehaat-cart-panel-heading">
              <div><h2 id="weekly-products-title">اقلام سبد هفتگی</h2><span>{number.format(items.length)} قلم</span></div>
              {!!items.length&&<button type="button" className="dehaat-cart-clear" disabled={locked} onClick={()=>setConfirmClear(value=>!value)}><Trash2 size={15}/> حذف کل سبد</button>}
            </div>
            {confirmClear&&!!items.length&&<div className="dehaat-cart-confirm"><span>تمام اقلام سبد هفتگی حذف شوند؟</span><button type="button" disabled={locked} onClick={()=>void clear()}>بله، حذف شود</button><button type="button" disabled={locked} onClick={()=>setConfirmClear(false)}>انصراف</button></div>}
            {error&&<p className="weekly-error" role="alert">{error}</p>}
            {weekly.failed&&!error&&<p className="weekly-error" role="alert">ارتباط با سبد هفتگی برقرار نشد. دوباره تلاش کنید.</p>}
            {message&&<div className={'weekly-status '+styles.notice} role="status"><span>{message}</span><Link href="/cart">مشاهده سبد خرید <ArrowLeft size={14}/></Link></div>}
            {!!items.length?<><div className={styles.selection}>
              <label><input type="checkbox" className={styles.checkbox} checked={allSelected} disabled={!available.length||locked} onChange={event=>selectAll(event.target.checked)}/> انتخاب همه اقلام قابل سفارش</label><span>{number.format(selectedAvailable.length)} انتخاب شده</span>
            </div><div className="dehaat-cart-lines">{items.map(item=><ProductRow key={item.productId} item={item} selected={selectedAvailable.some(row=>row.productId===item.productId)} onSelect={selectOne} onQuantity={change} onRemove={row=>void change(row,0)} onAdd={addOne} busy={locked} cartReady={cartReady}/>)}</div></>:
              <div className="weekly-empty"><ShoppingBasket size={36}/><h2>سبد هفتگی شما خالی است</h2><p>از صفحه محصولات، کالاهای موردنیازتان را به سبد هفتگی اضافه کنید.</p><Link className="weekly-primary-link" href="/products">مشاهده محصولات <ArrowLeft size={14}/></Link></div>}
            <div className="dehaat-cart-continue"><Link href="/products"><ArrowRight size={16}/> ادامه خرید و افزودن کالا</Link></div>
          </section>
          <aside className={'dehaat-cart-checkout '+styles.sidebar}>
            <section className="dehaat-cart-panel dehaat-cart-summary">
              <div className={styles.sectionTitle}><ShoppingBasket size={19}/><h2>خلاصه سبد هفتگی</h2></div>
              <dl><div><dt>تعداد کالاها</dt><dd>{number.format(items.length)}</dd></div><div><dt>قابل سفارش</dt><dd>{number.format(available.length)}</dd></div><div><dt>نیازمند بررسی</dt><dd>{number.format(items.length-available.length)}</dd></div><div className="dehaat-cart-total"><dt>قیمت نهایی</dt><dd>پس از استعلام</dd></div></dl>
              <button type="button" className={'dehaat-cart-submit '+styles.submit} disabled={!selectedAvailable.length||locked||!cartReady} onClick={()=>addMany(selectedAvailable)}><ShoppingCart size={16}/> افزودن انتخاب‌شده‌ها ({number.format(selectedAvailable.length)})</button>
              <button type="button" className={styles.secondary} disabled={!available.length||locked||!cartReady} onClick={()=>addMany(available)}><Plus size={16}/> افزودن همه اقلام قابل سفارش</button>
              <Link href="/cart" className={styles.cartLink}>مشاهده سبد خرید عادی <ArrowLeft size={15}/></Link>
              <p className="dehaat-cart-submit-hint">انتقال کالاها به سبد خرید، فهرست هفتگی شما را تغییر نمی‌دهد.</p>
            </section>
            <section id="weekly-subscription" className="dehaat-cart-panel">
              <div className={styles.sectionTitle}><CalendarDays size={19}/><h2>تنظیمات خرید هفتگی</h2></div>
              <div className={styles.schedule}>
                <span className={'weekly-cart-sub-status '+styles.status+(sub?.status==='active'?' active':'')}>{weekly.subscriptionLoading?'در حال دریافت برنامه…':status}</span>
                {sub&&sub.status!=='cancelled'&&<>
                  <div><CalendarDays size={16}/><span>تناوب تحویل<strong>{frequencies[sub.schedule?.frequency]||'—'}{scheduleDays?' · '+scheduleDays:''}</strong></span></div>
                  <div><Clock3 size={16}/><span>ساعت تحویل<strong>{sub.schedule?.deliveryTime||'—'}</strong></span></div>
                  <div><MapPin size={16}/><span>نشانی تحویل<strong>{address?.title||address?.address||'—'}</strong></span></div>
                  {sub.status==='active'&&sub.nextDeliveryAt&&<div><CalendarDays size={16}/><span>تحویل بعدی<strong>{dates.format(new Date(sub.nextDeliveryAt))}</strong></span></div>}
                </>}
                {!sub&&!weekly.subscriptionLoading&&<p>روز، ساعت و نشانی تحویل را برای خریدهای دوره‌ای تنظیم کنید.</p>}
              </div>
              <button type="button" className={styles.secondary} onClick={()=>settingsDialog.current?.showModal()}><Settings2 size={17}/> مدیریت برنامه و اشتراک</button>
            </section>
          </aside>
          <dialog ref={settingsDialog} className={styles.dialog} aria-labelledby="weekly-settings-title" onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
            <div className={styles.dialogInner}>
              <header className={styles.dialogHeader}><h2 id="weekly-settings-title"><Settings2 size={20}/> تنظیمات سبد هفتگی</h2><button type="button" aria-label="بستن تنظیمات" onClick={()=>settingsDialog.current?.close()}><X size={20}/></button></header>
              <WeeklyBasketSubscription/>
            </div>
          </dialog>
        </div>}
    </div>
  </main>;
}
