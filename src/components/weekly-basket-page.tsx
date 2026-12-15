'use client';

import {useState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft, BadgePercent, CalendarDays, Check, ChevronDown, ChevronUp,
  Clock3, Leaf, Minus, Package, Plus, ShoppingBasket, Sparkles, Star, Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  useStoreCart,
} from '@/components/store-cart-provider';
import {
  useWeeklyBasket,
  type WeeklyBasketItem,
  type WeeklyBasketProduct,
} from '@/components/weekly-basket-provider';
import WeeklyBasketSubscription from '@/components/weekly-basket-subscription';
import type {CatalogProduct} from '@/lib/catalog';

const number=new Intl.NumberFormat('fa-IR');

function cartProduct(product:WeeklyBasketProduct):CatalogProduct {
  return {
    _id:product._id,name:product.name,title:product.title,slug:product.slug,sku:product.sku,
    imageUrl:product.imageUrl,thumbnailUrl:product.imageUrl,imageAlt:product.imageAlt,
    categoryId:'',baseUnitCode:product.baseUnitCode,alternativeUnitCodes:product.alternativeUnitCodes,
    description:product.description,shortDescription:product.shortDescription,attributes:product.attributes,
  } as CatalogProduct;
}

function ProductTableRow({
  item,selected,onSelect,onQuantity,onRemove,onAdd,busy,
}:{
  item:WeeklyBasketItem;
  selected:boolean;
  onSelect:(id:string,checked:boolean)=>void;
  onQuantity:(item:WeeklyBasketItem,quantity:number)=>void;
  onRemove:(item:WeeklyBasketItem)=>void;
  onAdd:(item:WeeklyBasketItem)=>void;
  busy:boolean;
}) {
  const [detailsOpen,setDetailsOpen]=useState(false);
  const product=item.product;
  return <>
    <tr className={selected?'weekly-table-product is-selected':'weekly-table-product'}>
      <td data-label="انتخاب" className="weekly-table-select">
        <label className="weekly-select-control" aria-label={'انتخاب '+(product?.name||'محصول')}>
          <input type="checkbox" checked={selected} onChange={event=>onSelect(item.productId,event.target.checked)}/>
          <span><Check size={14}/></span>
        </label>
      </td>
      <td data-label="محصول" className="weekly-table-product-cell">
        <div className="weekly-table-product-info">
          <Link href={product?'/products/'+encodeURIComponent(product.slug):'/products'} className="weekly-table-image">
            <Image src={product?.imageUrl||'/images/hero-grocery.jpg'} alt={product?.imageAlt||product?.name||'محصول ناموجود'} width={72} height={72} unoptimized/>
          </Link>
          <div className="weekly-table-product-copy">
            <span>{product?.categoryName||'محصول دهات'}</span>
            <strong>{product?<Link href={'/products/'+encodeURIComponent(product.slug)}>{product.title||product.name}</Link>:'این محصول در کاتالوگ فعال نیست'}</strong>
            <small>{product?.shortDescription||'مشاهده مشخصات و جزئیات محصول'}</small>
          </div>
        </div>
      </td>
      <td data-label="کد کالا"><bdi className="weekly-table-sku">{product?.sku||item.productId.slice(-8)}</bdi></td>
      <td data-label="وضعیت موجودی">
        <span className={'weekly-stock-pill '+(item.isAvailable?'is-available':'is-unavailable')}>{item.isAvailable?'قابل سفارش':'نیازمند بررسی'}</span>
      </td>
      <td data-label="واحد"><span className="weekly-table-unit">{product?.baseUnitCode||'—'}</span></td>
      <td data-label="تعداد">
        <div className="weekly-product-quantity">
          <button type="button" disabled={busy||item.quantity>=9999} onClick={()=>onQuantity(item,item.quantity+1)} aria-label="افزایش تعداد"><Plus size={14}/></button>
          <output>{number.format(item.quantity)}</output>
          <button type="button" disabled={busy||item.quantity<=1} onClick={()=>onQuantity(item,item.quantity-1)} aria-label="کاهش تعداد"><Minus size={14}/></button>
        </div>
      </td>
      <td data-label="قیمت">
        <div className="weekly-table-price"><strong>استعلام قیمت</strong><small>{product?.baseUnitCode?'برای هر '+product.baseUnitCode:'پس از انتخاب عرضه‌کننده'}</small></div>
      </td>
      <td data-label="عملیات" className="weekly-table-actions">
        <button type="button" className="weekly-table-add" disabled={busy||!item.isAvailable||!product} onClick={()=>onAdd(item)}><ShoppingBasket size={14}/> افزودن به سبد</button>
        <button type="button" className="weekly-table-details" aria-expanded={detailsOpen} onClick={()=>setDetailsOpen(value=>!value)}>{detailsOpen?'بستن جزئیات':'جزئیات'} {detailsOpen?<ChevronUp size={14}/>:<ChevronDown size={14}/>}</button>
        <button type="button" className="weekly-table-remove" disabled={busy} onClick={()=>onRemove(item)} aria-label="حذف محصول"><Trash2 size={15}/></button>
      </td>
    </tr>
    {detailsOpen&&<tr className="weekly-table-details-row"><td colSpan={8}>
      <div className="weekly-table-details-content">
        <p>{product?.description||product?.shortDescription||'توضیحات تکمیلی این محصول هنوز در کاتالوگ ثبت نشده است.'}</p>
        {product?.attributes?.length?product.attributes.map(attribute=><span key={attribute.key}>{attribute.label}: <b>{attribute.value}</b></span>):<small>مشخصات تکمیلی در دسترس نیست.</small>}
      </div>
    </td></tr>}
  </>;
}

function DemoPanels() {
  return <section className="weekly-demo-section" aria-label="پیش‌نمایش بخش‌های پیشنهادی">
    <div className="weekly-demo-heading"><div><span>امکانات بازار دهات</span><h2>پیشنهادها و خدمات خرید</h2></div><small>بخش‌های در حال تکمیل با اطلاعات نمونه نمایش داده می‌شوند.</small></div>
    <div className="weekly-demo-grid">
      <article className="weekly-demo-card">
        <div className="weekly-demo-card-top"><span className="weekly-demo-icon"><Leaf size={18}/></span><span className="weekly-demo-label">نمونه نمایشی</span></div>
        <small>پیشنهادهای فصلی</small><h3>محصولات تازه فصل</h3>
        <p>پیشنهاد میوه، سبزی و محصولات کشاورزی متناسب با فصل.</p>
        <div className="weekly-demo-tags"><span>🍊 مرکبات</span><span>🥬 سبزیجات</span><span>🍎 میوه تازه</span></div>
        <Link href="/products">مشاهده محصولات <ArrowLeft size={14}/></Link>
      </article>
      <article className="weekly-demo-card">
        <div className="weekly-demo-card-top"><span className="weekly-demo-icon"><BadgePercent size={18}/></span><span className="weekly-demo-label">نمونه نمایشی</span></div>
        <small>پیشنهادهای ویژه</small><h3>تخفیف‌های خرید هفتگی</h3>
        <p>پیشنمایش تخفیف‌های حجمی و پیشنهادهای منتخب فروشندگان.</p>
        <div className="weekly-demo-highlight"><strong>۵ تا ۱۰٪</strong><span>تخفیف نمونه؛ هنوز فعال نیست</span></div>
        <Link href="/products">بررسی کالاها <ArrowLeft size={14}/></Link>
      </article>
      <article className="weekly-demo-card">
        <div className="weekly-demo-card-top"><span className="weekly-demo-icon"><CalendarDays size={18}/></span><span className="weekly-demo-label">نمونه نمایشی</span></div>
        <small>پیش‌نمایش برنامه تحویل</small><h3>خرید منظم، تحویل قابل‌برنامه‌ریزی</h3>
        <p>نمونه‌ای از برنامه‌ای که پس از انتخاب روز و نشانی در اشتراک ثبت می‌شود.</p>
        <div className="weekly-demo-schedule"><span><CalendarDays size={14}/> شنبه</span><span><Clock3 size={14}/> ۹ تا ۱۲</span><span><Package size={14}/> ارسال عادی</span></div>
        <Link href="#weekly-subscription">تنظیم برنامه واقعی <ArrowLeft size={14}/></Link>
      </article>
    </div>
    <p className="weekly-demo-disclaimer"><Sparkles size={14}/> اطلاعات این کارت‌ها صرفاً برای پیش‌نمایش رابط کاربری است و تخفیف، موجودی یا برنامه تحویل واقعی محسوب نمی‌شود.</p>
  </section>;
}

export default function WeeklyBasketPage() {
  const weekly=useWeeklyBasket();
  const {addItem,ready:cartReady}=useStoreCart();
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState('');
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const items=weekly.items;
  const available=items.filter(item=>item.isAvailable&&item.product);
  const selected=items.filter(item=>selectedIds.includes(item.productId));
  const selectedAvailable=selected.filter(item=>item.isAvailable&&item.product);
  const selectOne=(id:string,checked:boolean)=>setSelectedIds(old=>checked?[...new Set([...old,id])]:old.filter(value=>value!==id));
  const selectAll=(checked:boolean)=>setSelectedIds(checked?available.map(item=>item.productId):[]);
  const change=async(item:WeeklyBasketItem,quantity:number)=>{
    setBusy(item.productId);setMessage('');
    try {
      if(quantity<1){await weekly.remove(item.productId);setSelectedIds(old=>old.filter(id=>id!==item.productId));}
      else await weekly.set(item.productId,quantity);
    } catch(error) {
      setMessage(error instanceof Error?error.message:'تغییر سبد هفتگی انجام نشد.');
    } finally {setBusy('');}
  };
  const clear=async()=>{
    setBusy('all');setMessage('');
    try {await weekly.clear();setSelectedIds([]);}
    catch(error){setMessage(error instanceof Error?error.message:'خالی کردن سبد هفتگی انجام نشد.');}
    finally {setBusy('');}
  };
  const addOne=(item:WeeklyBasketItem)=>{
    if(item.product&&item.isAvailable&&cartReady){
      addItem(cartProduct(item.product),item.product.baseUnitCode,item.quantity);
      setMessage(item.product.name+' به سبد خرید اضافه شد.');
    }
  };
  const addMany=(list:WeeklyBasketItem[])=>{
    if(!cartReady)return;
    list.forEach(item=>{if(item.product&&item.isAvailable)addItem(cartProduct(item.product),item.product.baseUnitCode,item.quantity);});
    setMessage(number.format(list.length)+' قلم محصول به سبد خرید اضافه شد.');
  };
  const allSelected=available.length>0&&selectedAvailable.length===available.length;
  const totalQuantity=items.reduce((sum,item)=>sum+item.quantity,0);

  if(!weekly.ready)return <main className="weekly-page" dir="rtl"><div className="weekly-wrap"><div className="weekly-loading">در حال دریافت سبد هفتگی...</div></div></main>;
  if(!weekly.authenticated)return <main className="weekly-page" dir="rtl"><div className="weekly-wrap"><nav className="weekly-breadcrumb"><Link href="/">صفحه اصلی</Link><span>/</span><span>سبد هفتگی من</span></nav><section className="weekly-empty"><CalendarDays size={42}/><h1>سبد هفتگی من</h1><p>برای نگهداری فهرست خرید و تنظیم برنامه تحویل، ابتدا وارد حساب مشتری شوید.</p><Link className="weekly-primary-link" href="/login?returnTo=%2Fweekly-basket">ورود به حساب</Link></section></div></main>;

  return <main className="weekly-page" dir="rtl">
    <div className="weekly-wrap">
      <nav className="weekly-breadcrumb"><Link href="/">صفحه اصلی</Link><span>/</span><span>سبد هفتگی من</span></nav>
      <section className="weekly-hero">
        <div className="weekly-hero-copy">
          <span><CalendarDays size={16}/> برنامه‌ریزی خرید</span>
          <h1>سبد هفتگی من</h1>
          <p>محصولات موردنیازت را ذخیره کن، تعداد را تغییر بده و خرید هفتگی را در زمان مناسب انجام بده.</p>
          <div className="weekly-hero-stats">
            <div><strong>{number.format(items.length)}</strong><span>قلم محصول</span></div>
            <div><strong>{number.format(available.length)}</strong><span>قابل سفارش</span></div>
            <div><strong>{number.format(items.length-available.length)}</strong><span>نیازمند بررسی</span></div>
            <div><strong>{number.format(totalQuantity)}</strong><span>مجموع تعداد</span></div>
          </div>
        </div>
        <div className="weekly-hero-art"><ShoppingBasket size={58}/><span>خرید هفتگی، ساده‌تر از همیشه</span></div>
      </section>

      <section id="weekly-products" className="weekly-products-main">
        <div className="weekly-section-heading weekly-products-heading">
          <div><span>فهرست شخصی شما</span><h2>محصولات سبد هفتگی</h2></div>
          <div className="weekly-list-actions">
            <Link className="weekly-action-link" href="/products">افزودن محصول <Plus size={14}/></Link>
            {!!items.length&&<button type="button" className="weekly-clear" disabled={!!busy||weekly.pending} onClick={()=>void clear()}><Trash2 size={15}/> خالی کردن سبد</button>}
          </div>
        </div>
        {message&&<p className="weekly-status" role="status">{message}</p>}
        {weekly.failed&&<p className="weekly-error" role="alert">ارتباط با سبد هفتگی برقرار نشد. دوباره تلاش کنید.</p>}
        {!!items.length&&<div className="weekly-bulk-toolbar">
          <label><input type="checkbox" checked={allSelected} onChange={event=>selectAll(event.target.checked)}/> انتخاب همه محصولات قابل سفارش</label>
          <span>{number.format(selectedIds.length)} محصول انتخاب شده</span>
          <button type="button" disabled={!selectedAvailable.length||!!busy||weekly.pending||!cartReady} onClick={()=>addMany(selectedAvailable)}><ShoppingBasket size={15}/> افزودن انتخاب‌شده‌ها</button>
          <button type="button" className="is-secondary" disabled={!available.length||!!busy||weekly.pending||!cartReady} onClick={()=>addMany(available)}><Plus size={15}/> افزودن همه محصولات</button>
        </div>}
        {items.length?
          <div className="weekly-table-wrap">
            <table className="weekly-products-table">
              <thead><tr>
                <th scope="col" className="weekly-th-select"><span className="sr-only">انتخاب</span></th>
                <th scope="col">محصول</th><th scope="col">کد کالا</th><th scope="col">وضعیت موجودی</th>
                <th scope="col">واحد</th><th scope="col">تعداد</th><th scope="col">قیمت</th><th scope="col">عملیات</th>
              </tr></thead>
              <tbody>{items.map(item=><ProductTableRow key={item.productId} item={item} selected={selectedIds.includes(item.productId)} onSelect={selectOne} onQuantity={change} onRemove={row=>void change(row,0)} onAdd={addOne} busy={!!busy||weekly.pending}/>)}</tbody>
            </table>
          </div>:
          <section className="weekly-empty"><ShoppingBasket size={40}/><h2>سبد هفتگی شما خالی است</h2><p>از صفحه محصولات، با انتخاب «افزودن به سبد هفتگی» کالاهای موردنیازتان را ذخیره کنید.</p><Link className="weekly-primary-link" href="/products">مشاهده محصولات</Link></section>
        }
      </section>

      <DemoPanels/>
      <div id="weekly-subscription"><WeeklyBasketSubscription/></div>
    </div>
  </main>;
}
