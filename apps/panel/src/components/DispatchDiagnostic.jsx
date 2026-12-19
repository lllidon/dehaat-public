import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardList, Database, RefreshCw, Search, XCircle } from 'lucide-react';
import { coreApi } from '../lib/api';

const criteria={canonical:'نوع و روش سفارش',payment:'پرداخت و عدم مرجوعی',readiness:'آمادگی سفارش و حمل',publication:'انتشار و تخصیص',territory:'استان و شهر مجاز',capacity:'وزن و حجم مجاز',vehicle:'خودرو و زنجیره سرد',coordinates:'مختصات مبدأ و مقصد'};
const labels={ready:'آماده',accepted:'تأیید تولیدکننده',preparing:'آماده‌سازی',ready_for_dispatch:'آماده تحویل به حمل',pending_acceptance:'در انتظار تأیید',not_ready:'آماده نیست',paid:'پرداخت‌شده',pending:'در انتظار',assigned:'تخصیص‌یافته',in_transit:'در مسیر',delivered:'تحویل‌شده',cancelled:'لغوشده',not_requested:'درخواست نشده',delivery:'ارسال',pickup:'حضوری',customer_pickup:'تحویل حضوری',platform_express:'فوری',platform_shared:'اشتراکی',platform_weekly:'هفتگی',platform_logistics:'حمل عادی'};
const fmt=v=>v==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(v);
const title=v=>v==null?'ثبت نشده':labels[v]??String(v);
const yesNo=v=>v==null?null:v?'بله':'خیر';
const geo=p=>[p?.province,p?.city].filter(Boolean).join(' / ')||'نام ثبت نشده';
const normalize=v=>v.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).trim().toUpperCase();
function State({label,value}) {return <div><small>{label}</small><strong>{title(value)}</strong>{value!=null&&labels[value]&&<code dir="ltr">{value}</code>}</div>}
export default function DispatchDiagnostic({token,normalCodes}) {
  const [code,setCode]=useState(''),[data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[filters,setFilters]=useState([]);
  const requestId=useRef(0);
  async function load(value='') {
    const id=++requestId.current;
    setLoading(true);setError('');setData(null);setFilters([]);
    try {const result=await coreApi('/member/logistics/diagnostic'+(value?'?orderCode='+encodeURIComponent(value):''),token);if(id===requestId.current)setData(result);}
    catch(e){if(id===requestId.current)setError(e.status===404?'نسخه جدید Core را دریافت و اجرا کنید.':e.message);}
    finally {if(id===requestId.current)setLoading(false);}
  }
  useEffect(()=>{void load();return ()=>{requestId.current++;};},[token]);
  const rows=(data?.orders??[]).filter(row=>filters.every(key=>row.checks[key]===true));
  return <section className="dispatch-diagnostic">
    <div className="dispatch-diagnostic-banner"><AlertTriangle size={25}/><div><h3>نمای آزمایشی بدون فیلتر</h3><p>این بخش مستقیماً سفارش مرکزی و رکورد لجستیک را می‌خواند. هیچ بار یا سفری از این نما قابل پذیرش نیست.</p></div></div>
    <form className="dispatch-diagnostic-search" onSubmit={e=>{e.preventDefault();void load(normalize(code));}}>
      <label><span>کد دقیق سفارش</span><input aria-label="کد دقیق سفارش" placeholder="D0000000000" dir="ltr" value={code} onChange={e=>setCode(normalize(e.target.value))} pattern="D[0-9]{10}"/></label>
      <button className="primary" disabled={loading}><Search size={16}/> بررسی سفارش</button><button type="button" className="secondary" disabled={loading} onClick={()=>{setCode('');void load();}}><RefreshCw size={16}/> آخرین سفارش‌ها</button>
    </form>
    {loading&&<p role="status">در حال خواندن داده خام سفارش…</p>}
    {error&&<div className="dispatch-alert error" role="alert">{error}</div>}
    {data&&<>
      {data.scope==='own'?<div className="dispatch-alert"><Database size={16}/> در حالت عادی فقط سفارش‌های تولیدکننده متعلق به همین حساب بررسی می‌شوند. برای آزمایش همه حساب‌ها در محیط محلی، تنظیم <code dir="ltr">LOGISTICS_DIAGNOSTICS=true</code> را در Core فعال کنید.</div>:<div className="dispatch-alert"><Database size={16}/> حالت آزمایشی محلی فعال است؛ محدودیت تطبیق در خواندن فهرست اعمال نشده است.</div>}
      <div className="dispatch-diagnostic-filters"><div><strong>بازگرداندن موقت فیلترها برای مقایسه</strong><small>پیش‌فرض: همه خاموش — فقط روی همین فهرست آزمایشی اثر دارد.</small></div><div className="dispatch-diagnostic-choices">{Object.entries(criteria).map(([key,label])=><label key={key}><input type="checkbox" checked={filters.includes(key)} onChange={e=>setFilters(old=>e.target.checked?[...old,key]:old.filter(k=>k!==key))}/>{label}</label>)}</div>{filters.length>0&&<button className="secondary small" onClick={()=>setFilters([])}>برداشتن همه فیلترها</button>}</div>
      <div className="dispatch-list-head"><strong>نمایش {fmt(rows.length)} از {fmt(data.orders.length)} سفارش</strong><small>حداکثر {fmt(data.limit)} سفارش اخیر؛ برای سفارش قدیمی کد دقیق را وارد کنید.</small></div>
      {!rows.length?<div className="dispatch-empty"><ClipboardList size={28}/><strong>{data.orders.length?'هیچ سفارش با فیلترهای انتخابی منطبق نیست.':'سفارش در منابع قابل بررسی پیدا نشد.'}</strong><small>{data.scope==='own'?'اگر سفارش متعلق به حساب تولیدکننده دیگری است، حالت محلی را فعال کنید.':'کد را بررسی کنید. اگر در جستجوی دقیق نتیجه نیست، رکورد سفارش، وضعیت یا لجستیک در دیتابیس متصل به این Core یافت نشده است.'}</small></div>:rows.map(row=><article className="dispatch-diagnostic-row" key={row.orderCode}>
        <header><b dir="ltr">{row.orderCode}</b>{normalCodes&&<span className={'dispatch-diagnostic-pill '+(normalCodes.includes(row.orderCode)?'ok':'warn')}>{normalCodes.includes(row.orderCode)?'در فهرست عملیاتی':'در فهرست عملیاتی نیست'}</span>}</header>
        <div className="dispatch-diagnostic-sources">{[['سفارش مرکزی',row.orderExists],['وضعیت مرکزی',row.stateExists],['رکورد حمل',row.requestExists]].map(([label,exists])=><span key={label} className={exists?'ok':'fail'}>{exists?<CheckCircle2 size={16}/>:<XCircle size={16}/>} {label}: {exists?'موجود':'نیست'}</span>)}</div>
        <div className="dispatch-diagnostic-states"><State label="ثبت سفارش" value={row.creationStatus}/><State label="کانال" value={row.channel}/><State label="وضعیت سفارش" value={row.orderStatus}/><State label="پرداخت" value={row.paymentStatus}/><State label="آمادگی حمل" value={row.shipmentStatus}/><State label="شیوه تحویل" value={row.fulfillmentMode}/><State label="روش ارسال" value={row.shippingMethod}/><State label="وضعیت رکورد حمل" value={row.requestStatus}/><State label="روش ثبت‌شده در حمل" value={row.requestMethod}/><State label="مرجوعی" value={row.refundStatus}/>{row.requestExists&&<><State label="کرایه پرداخت‌شده" value={yesNo(row.freightPaid)}/><State label="تخصیص داده شده" value={yesNo(row.assigned)}/><State label="شناسه سفارش منطبق" value={yesNo(row.requestMetadata?.identityMatches)}/><State label="ارز رکورد ثبت شده" value={yesNo(row.requestMetadata?.currencyPresent)}/><State label="کد تحویل آماده" value={yesNo(row.requestMetadata?.deliveryCodePrepared)}/></>}</div>
        <div className="dispatch-diagnostic-states"><div><small>مبدأ رکورد حمل</small><strong>{geo(row.pickup)}</strong><code dir="ltr">{row.pickup?.provinceCode??'—'} / {row.pickup?.cityCode??'—'}</code></div><div><small>مقصد رکورد حمل</small><strong>{geo(row.destination)}</strong><code dir="ltr">{row.destination?.provinceCode??'—'} / {row.destination?.cityCode??'—'}</code></div><div><small>مقصد سفارش مرکزی</small><strong>{geo(row.orderDestination)}</strong><code dir="ltr">{row.orderDestination?.provinceCode??'—'} / {row.orderDestination?.cityCode??'—'}</code></div><div><small>وزن / حجم بار</small><strong>{fmt(row.weightKg)} کیلوگرم / {fmt(row.volumeM3)} مترمکعب</strong><code dir="ltr">{row.shipmentClass??'—'}</code></div></div>
        <div className="dispatch-diagnostic-checks">{Object.entries(criteria).map(([key,label])=><span key={key} className={row.checks[key]===true?'ok':row.checks[key]===false?'fail':'unknown'}>{row.checks[key]===true?<CheckCircle2 size={15}/>:row.checks[key]===false?<XCircle size={15}/>:<span>?</span>}{label}</span>)}</div>
      </article>)}
    </>}
  </section>;
}
