'use client';
import {useEffect,useMemo,useState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {ArrowLeft,CalendarDays,CheckCircle2,Clock3,ListChecks,MapPin,Plus,ShoppingBasket} from 'lucide-react';
import {useStoreCart} from '@/components/store-cart-provider';
import {useWeeklyBasket,type WeeklyBasketProduct} from '@/components/weekly-basket-provider';
import type {CatalogProduct} from '@/lib/catalog';
const number=new Intl.NumberFormat('fa-IR');
const days:Record<number,string>={1:'دوشنبه',2:'سه‌شنبه',3:'چهارشنبه',4:'پنجشنبه',5:'جمعه',6:'شنبه',7:'یکشنبه'};
const frequency=(value:string)=>value==='daily'?'هر روز':value==='twice_weekly'?'هفته‌ای دو بار':'هفته‌ای یک‌بار';
const dateLabel=(value?:string|null)=>value?new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'';
function toCartProduct(p:WeeklyBasketProduct){return {_id:p._id,name:p.name,title:p.title,slug:p.slug,sku:p.sku,imageUrl:p.imageUrl,thumbnailUrl:p.imageUrl,imageAlt:p.imageAlt,categoryId:'',baseUnitCode:p.baseUnitCode,alternativeUnitCodes:p.alternativeUnitCodes,description:p.description,shortDescription:p.shortDescription,attributes:p.attributes} as CatalogProduct}
export default function WeeklyBasketCartSummary(){
 const weekly=useWeeklyBasket();const cart=useStoreCart();const [notice,setNotice]=useState('');
 useEffect(()=>{if(weekly.ready&&weekly.authenticated)void weekly.loadSubscription().catch(()=>undefined)},[weekly.ready,weekly.authenticated,weekly.loadSubscription]);
 const items=weekly.items;const available=items.filter(item=>item.isAvailable&&item.product);
 const totalUnits=useMemo(()=>items.reduce((sum,item)=>sum+item.quantity,0),[items]);
 const sub=weekly.subscriptionSnapshot?.subscription;
 const address=weekly.subscriptionSnapshot?.addresses.find(item=>item.id===sub?.delivery?.addressId);
 const nextDelivery=sub?.nextDeliveryAt?dateLabel(sub.nextDeliveryAt):'';
 const addCartProduct=(product:WeeklyBasketProduct,quantity:number)=>cart.addItem(toCartProduct(product),product.baseUnitCode,quantity);
 const addAll=()=>{available.forEach(item=>{if(item.product)addCartProduct(item.product,item.quantity)});setNotice(available.length?'اقلام قابل سفارش سبد هفتگی به سبد خرید اضافه شدند.':'محصول قابل انتقالی در سبد هفتگی وجود ندارد.')};
 return <section className="weekly-cart-summary" aria-labelledby="weekly-cart-title" dir="rtl">
  <div className="weekly-cart-summary-head"><div className="weekly-cart-title"><span className="weekly-cart-icon"><CalendarDays size={19}/></span><div><h2 id="weekly-cart-title">سبد هفتگی شما</h2><p>فهرست خریدهای ذخیره‌شده و برنامه تحویل دوره‌ای</p></div></div><Link href="/weekly-basket" className="weekly-cart-manage">مدیریت سبد هفتگی <ArrowLeft size={15}/></Link></div>
  {!weekly.ready?<div className="weekly-cart-empty">در حال دریافت اطلاعات سبد هفتگی...</div>:!weekly.authenticated?
   <div className="weekly-cart-empty"><ListChecks size={28}/><strong>سبد هفتگی به حساب مشتری متصل است</strong><p>برای مشاهده فهرست هفتگی، وارد حساب کاربری خود شوید.</p><Link href="/login?returnTo=%2Fcart">ورود به حساب <ArrowLeft size={14}/></Link></div>:
   items.length===0?<div className="weekly-cart-empty"><ShoppingBasket size={29}/><strong>هنوز محصولی در سبد هفتگی ندارید</strong><p>محصولات موردنیاز خود را ذخیره کنید تا همیشه در دسترس باشند.</p><Link href="/products">افزودن محصول به سبد هفتگی <ArrowLeft size={14}/></Link></div>:
   <>
    <div className="weekly-cart-stats"><span><b>{number.format(items.length)}</b> قلم محصول</span><span><b>{number.format(totalUnits)}</b> واحد در فهرست</span><span className={'weekly-cart-sub-status '+(sub?.status==='active'?'active':'')}>{sub?.status==='active'?'اشتراک فعال':sub?.status==='paused'?'اشتراک متوقف':sub?.status==='cancelled'?'اشتراک لغوشده':'بدون برنامه تحویل'}</span></div>
    <div className="weekly-cart-items">{items.map(item=><article className="weekly-cart-item" key={item.productId}>
     <div className="weekly-cart-item-image"><Image src={item.product?.imageUrl||'/images/hero-grocery.jpg'} alt={item.product?.imageAlt||item.product?.name||'محصول'} width={72} height={72} unoptimized/></div>
     <div className="weekly-cart-item-copy"><strong>{item.product?.title||item.product?.name||'محصول حذف‌شده از کاتالوگ'}</strong><small>{item.product?.categoryName||'محصول دهات'}{item.product?.baseUnitCode?' · '+item.product.baseUnitCode:''}</small><span className={item.isAvailable?'available':'unavailable'}>{item.isAvailable?'قابل سفارش':'نیازمند بررسی موجودی'}</span></div>
     <div className="weekly-cart-item-qty"><bdi>{number.format(item.quantity)}</bdi><small>عدد</small></div>
    </article>)}</div>
    <div className="weekly-cart-delivery">
     {sub?.status==='active'?<><div><CalendarDays size={16}/><span>برنامه تحویل</span><strong>{frequency(sub.schedule?.frequency||'weekly')} · {(sub.schedule?.weekdays||[]).map((day:number)=>days[day]).filter(Boolean).join('، ')||'روزهای انتخاب‌شده'}</strong></div><div><Clock3 size={16}/><span>ساعت تحویل</span><strong>{sub.schedule?.deliveryTime||'—'}</strong></div><div><MapPin size={16}/><span>نشانی</span><strong>{address?.title||address?.address||'نشانی ثبت‌شده'}</strong></div>{nextDelivery&&<small className="weekly-cart-next">تحویل بعدی: {nextDelivery}</small>}</>:<div className="weekly-cart-no-schedule"><CalendarDays size={16}/><span>{sub?.status==='paused'?'اشتراک موقتاً متوقف است.':'برای این فهرست هنوز برنامه تحویل فعالی تنظیم نشده است.'}</span><Link href="/weekly-basket">تنظیم برنامه <ArrowLeft size={13}/></Link></div>}
    </div>
    {notice&&<p className="weekly-cart-notice" role="status"><CheckCircle2 size={15}/>{notice}</p>}
    <div className="weekly-cart-actions"><button type="button" disabled={!cart.ready||!available.length} onClick={addAll}><Plus size={16}/> افزودن اقلام قابل سفارش به سبد خرید</button><Link href="/weekly-basket">ویرایش فهرست هفتگی <ArrowLeft size={15}/></Link></div>
   </>}
 </section>
}
