import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock3, LocateFixed, MapPin, Package, RefreshCw, Route, Truck, X } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './driver-logistics.css';
import { coreApi } from '../lib/api';

const fmt = n => new Intl.NumberFormat('fa-IR', {maximumFractionDigits:2}).format(n ?? 0);
const methods = {platform_express:'فوری',platform_shared:'اشتراکی (۳ تا ۵ روز)',platform_weekly:'هفتگی',platform_logistics:'حمل عادی'};
const statuses = {planned:'برنامه‌ریزی‌شده',accepted:'پذیرفته‌شده',loading:'در حال بارگیری',in_transit:'در مسیر',delivered:'تحویل‌شده',cancelled:'لغوشده'};
const types={motorcycle:'موتورسیکلت',car:'سواری',sedan:'سواری',pickup:'وانت',van:'ون',refrigerated_van:'ون یخچال‌دار',light_truck:'کامیونت',truck:'کامیون',semi_trailer:'تریلی',tractor_trailer:'تریلی',refrigerated_truck:'کامیون یخچال‌دار','refrigerated-truck':'کامیون یخچال‌دار'};
const active = ['planned','accepted','loading','in_transit'];
const xy = point => [point[1],point[0]];
const tooltip = text => {const node=document.createElement('span');node.textContent=text;return node;};

function DispatchMap({origin,requests,selected,stops}) {
  const ref=useRef(null), mapRef=useRef(null), layerRef=useRef(null);
  useEffect(()=>{
    const map=L.map(ref.current,{scrollWheelZoom:false}).setView([32,54],5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
    layerRef.current=L.layerGroup().addTo(map); mapRef.current=map;
    const observer=new ResizeObserver(()=>map.invalidateSize());observer.observe(ref.current);
    return ()=>{observer.disconnect();map.remove();mapRef.current=null;};
  },[]);
  useEffect(()=>{
    const map=mapRef.current,layer=layerRef.current;if(!map||!layer)return;
    layer.clearLayers();
    const points=[];
    const dot=(p,color,label,radius=7)=>{
      if(!Array.isArray(p)||p.length!==2)return;
      points.push(xy(p)); L.circleMarker(xy(p),{radius,color:'#fff',weight:2,fillColor:color,fillOpacity:1}).bindTooltip(tooltip(label)).addTo(layer);
    };
    if(origin)dot(origin,'#2563eb','موقعیت راننده',9);
    const chosen=selected?.length?requests.filter(r=>selected.includes(r.id)):requests;
    for(const r of chosen){
      dot(r.pickup?.coordinates,'#16834f','مبدأ '+r.orderCode);
      dot(r.delivery?.coordinates,'#d97706','مقصد '+r.orderCode);
    }
    if(stops?.length){
      const path=[...(origin?[xy(origin)]:[]),...stops.map(s=>xy(s.point))];
      L.polyline(path,{color:'#218354',weight:3,dashArray:'7 7'}).addTo(layer);
      stops.forEach((s,i)=>dot(s.point,s.kind==='pickup'?'#16834f':'#d97706',fmt(i+1)+' · '+(s.kind==='pickup'?'بارگیری':'تحویل'),6));
    }
    if(points.length)map.fitBounds(L.latLngBounds(points),{padding:[40,40],maxZoom:13});
  },[origin,requests,selected,stops]);
  return <div className="dispatch-map-wrap"><div ref={ref} className="dispatch-map" aria-label="نقشه مبدأ و مقصد سفارش‌های حمل"/><div className="dispatch-legend"><span><i style={{background:'#2563eb'}}/> راننده</span><span><i style={{background:'#16834f'}}/> مبدأ بار</span><span><i style={{background:'#d97706'}}/> مقصد</span><small>خطوط نمایش مسیر پیشنهادی هندسی‌اند، نه مسیریابی خیابانی.</small></div></div>;
}

export default function DriverLogistics({token,onOpenProfile}) {
  const [data,setData]=useState(null), [loading,setLoading]=useState(true), [error,setError]=useState('');
  const [busy,setBusy]=useState(false), [tab,setTab]=useState('market'), [method,setMethod]=useState('all');
  const [location,setLocation]=useState(null), [selected,setSelected]=useState([]),[codes,setCodes]=useState({});
  const [notice,setNotice]=useState(''),[page,setPage]=useState(1),[search,setSearch]=useState('');
  const load=useCallback(async()=>{setLoading(true);setError('');try{
    const query=location?'?lng='+encodeURIComponent(location[0])+'&lat='+encodeURIComponent(location[1]):'';
    const result=await coreApi('/member/logistics/board'+query,token);
    setData(result);setSelected([]);setPage(1);
  }catch(e){setError(e.status===404?'مرکز لجستیک در هسته در دسترس نیست. نسخه جدید Core را دریافت، بیلد و اجرا کنید.':e.message);setData(null);}finally{setLoading(false);}},[token,location]);
  useEffect(()=>{void load();},[load]);
  const locate=()=>{
    if(!navigator.geolocation){setNotice('موقعیت‌یابی این مرورگر در دسترس نیست. از موقعیت تأییدشده پرونده استفاده می‌شود.');return;}
    navigator.geolocation.getCurrentPosition(p=>{setLocation([p.coords.longitude,p.coords.latitude]);setNotice('فاصله‌ها بر اساس موقعیت فعلی محاسبه می‌شوند.');},
      ()=>setNotice('دسترسی به موقعیت فعلی ممکن نیست؛ موقعیت ثبت‌شده پرونده استفاده می‌شود.'),{timeout:10000,maximumAge:60000});
  };
  async function mutate(path,body,message){
    setBusy(true);setError('');setNotice('');
    try{await coreApi(path,token,{method:'POST',body});setNotice(message);setTab('trips');await load();}
    catch(e){setError(e.message);if(e.status===409){await load();setError(e.message);}}finally{setBusy(false);}
  }
  const tripActive=data?.trips?.some(t=>active.includes(t.status));
  const requests=(data?.requests??[]).filter(r=>(method==='all'||r.method===method)&&(!search.trim()||[r.orderCode,r.pickup?.label,r.pickup?.city,r.delivery?.city].some(value=>String(value??'').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))));
  const currentPage=requests.slice((page-1)*8,page*8);
  const proposal=data?.suggestions?.find(p=>p.requestIds.length===selected.length&&p.requestIds.every(i=>selected.includes(i)));
  const accept=ids=>mutate('/member/logistics/trips/accept',{requestIds:ids,...(location?{start:location}:{})},'سفر پذیرفته شد؛ اطلاعات تماس برای هماهنگی در سفرهای من نمایش داده می‌شود.');
  return <section className="panel dispatch-board">
    <div className="dispatch-heading"><div><h2><Truck size={23}/> مرکز لجستیک دهات</h2><p>سفارش‌های آماده حمل، سفرهای پیشنهادی و هماهنگی بارگیری</p></div><div className="dispatch-actions"><button className="secondary small" onClick={locate}><LocateFixed size={16}/> موقعیت فعلی</button><button className="secondary small" onClick={load} disabled={loading||busy}><RefreshCw size={16}/> تازه‌سازی</button></div></div>
    {error&&<div className="dispatch-alert error" role="alert">{error} <a className="secondary small" href="/account">بررسی و ویرایش مجوز راننده</a><button className="secondary small" onClick={onOpenProfile}>پرونده خدمات</button></div>}
    {notice&&<div className="dispatch-alert" role="status">{notice}</div>}
    {loading&&!data&&<div className="dispatch-empty"><RefreshCw size={24}/> در حال دریافت سفارش‌های لجستیک…</div>}
    {data&&<>
      {data.locationRequired&&<div className="dispatch-alert"><MapPin size={18}/><span>نقطه راننده در پرونده قدیمی ثبت نشده است؛ سفارش‌های سازگار قابل پذیرش هستند. برای محاسبه فاصله تا مبدأ و پیشنهاد ترکیبی، موقعیت فعلی را فعال کنید.</span><button className="secondary small" onClick={locate}>ثبت موقعیت فعلی</button></div>}
      <div className="dispatch-metrics">
        <div><small>وسیله نقلیه</small><strong>{types[data.vehicle.type]??data.vehicle.type} · {data.vehicle.plate}</strong></div>
        <div><small>ظرفیت تأییدشده</small><strong>{fmt(data.vehicle.capacityKg)} کیلوگرم / {fmt(data.vehicle.capacityM3)} مترمکعب</strong></div>
        <div><small>سفارش سازگار</small><strong>{fmt(data.requests.length)}</strong></div><div><small>سفر فعال</small><strong>{fmt(data.trips.filter(t=>active.includes(t.status)).length)}</strong></div>
      </div>
      <nav className="dispatch-tabs" aria-label="بخش‌های لجستیک">{[['market','سفارش‌های قابل حمل'],['suggestions','پیشنهاد ترکیب مسیر'],['trips','سفرهای من']].map(([key,title])=><button key={key} className={tab===key?'active':''} onClick={()=>{setTab(key);setSelected([]);}}>{title}{key==='suggestions'&&' ('+fmt(data.suggestions.length)+')'}</button>)}</nav>
      {tripActive&&tab!=='trips'&&<div className="dispatch-alert"><Clock3 size={16}/> تا پایان یا لغو سفر جاری، پذیرش سفر جدید ممکن نیست.</div>}
      {tab!=='trips'&&<small className="dispatch-muted">پذیرش حمل به معنی تعیین مبلغ تسویه راننده نیست؛ تعرفه تسویه در مرحله بعد تنظیم می‌شود.</small>}
      {data.backlog&&<p className="dispatch-muted">بخشی از صف بررسی شد؛ برای دریافت سفارش‌های بیشتر تازه‌سازی کنید.</p>}
      {tab==='market'&&<>
        <div className="dispatch-list-head"><strong>سفارش‌های قابل پذیرش ({fmt(requests.length)})</strong><div className="dispatch-market-controls"><input aria-label="جستجوی سفارش حمل" placeholder="کد سفارش، مبدأ یا مقصد" value={search} onChange={e=>{setSearch(e.target.value.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))));setPage(1);setSelected([]);}}/><select aria-label="نوع ارسال" value={method} onChange={e=>{setMethod(e.target.value);setPage(1);setSelected([]);}}><option value="all">همه روش‌های ارسال</option>{Object.entries(methods).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></div></div>
        {data.availability&&<div className="dispatch-availability"><span>منتشرشده در محدوده مجاز مقصد: <b>{fmt(data.availability.publishedInRegion)}</b></span><span>آماده سفارش، در انتظار تکمیل/انتشار بار: <b>{fmt(data.availability.pendingPublication)}</b></span><span>سازگار با خودرو و محدوده: <b>{fmt(data.availability.compatible)}</b></span></div>}
        {!requests.length?<div className="dispatch-empty"><Package size={28}/><strong>{data.requests.length?'نتیجه‌ای برای این فیلتر یا جستجو نیست':'فعلاً سفارش قابل پذیرش پیدا نشد'}</strong><small>{data.requests.length?'فیلتر ارسال یا کد جستجو را تغییر دهید.':data.availability?.pendingPublication>0?'سفارش‌های آماده در محدوده شما هنوز برای راننده منتشر نشده‌اند. تولیدکننده باید از جزئیات سفارش، اطلاعات حمل و ثبت بار را تکمیل کند.':data.availability?.publishedInRegion>0?'سفارش منتشرشده وجود دارد، اما ممکن است مبدأ، شهر، ظرفیت، کلاس بار یا زنجیره سرد با مجوز شما سازگار نباشد.':'در حال حاضر بار آماده و پرداخت‌شده‌ای برای محدوده مقصد مجاز شما پیدا نشد. سفارش حضوری در این فهرست قرار نمی‌گیرد.'}</small><button className="secondary small" onClick={load} disabled={loading||busy}><RefreshCw size={15}/> بررسی دوباره</button></div>:<div className="dispatch-orders">{currentPage.map(r=><article key={r.id} className={'dispatch-order '+(selected.includes(r.id)?'chosen':'')}>
          <div className="dispatch-order-top"><span className="dispatch-method">{methods[r.method]??r.method}</span><b dir="ltr">{r.orderCode}</b></div>
          <strong>{r.pickup.label}</strong><div className="dispatch-route"><span><MapPin size={15}/> {r.pickup.city||'مبدأ ثبت‌شده'}</span><span> ← </span><span>{r.delivery.city||'مقصد ثبت‌شده'}</span></div>
          <div className="dispatch-order-meta"><span>{fmt(r.weightKg)} کیلوگرم</span><span>{fmt(r.volumeM3)} مترمکعب</span><span>{r.distanceKm==null?'فاصله تا مبدأ نامشخص':fmt(r.distanceKm)+' کیلومتر تا مبدأ'}</span>{r.requiresRefrigeration&&<span>زنجیره سرد</span>}</div>
          <div className="dispatch-actions"><button className="secondary small" onClick={()=>setSelected([r.id])}>نمایش روی نقشه</button><button className="primary small" disabled={busy||tripActive} onClick={()=>accept([r.id])}>پذیرش حمل</button></div>
        </article>)}</div>}
        {requests.length>8&&<div className="dispatch-pagination"><button className="secondary small" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>قبلی</button><span>صفحه {fmt(page)} از {fmt(Math.ceil(requests.length/8))}</span><button className="secondary small" disabled={page*8>=requests.length} onClick={()=>setPage(p=>p+1)}>بعدی</button></div>}
      </>}
      {tab!=='trips'&&(data.requests.length>0||data.origin)&&<DispatchMap origin={data.origin} requests={tab==='market'?requests:data.requests} selected={selected} stops={proposal?.stops}/>}
      {tab==='suggestions'&&<><p className="dispatch-muted">پیشنهادها بر مبنای فاصله مستقیم، ظرفیت، محدوده، نوع ارسال و زنجیره سرد هستند. مبلغ تسویه راننده هنوز تعیین نشده است.</p>
        {!data.suggestions.length?<div className="dispatch-empty">{data.locationRequired?'برای پیشنهاد ترکیبی، موقعیت فعلی را ثبت کنید.':'پیشنهادی در حال حاضر وجود ندارد.'}</div>:<div className="dispatch-orders">{data.suggestions.map(p=><article className="dispatch-order" key={p.requestIds.join(':')}>
          <div className="dispatch-order-top"><span className="dispatch-method">{p.requestIds.length>1?'سفر ترکیبی':'سفر مستقل'}</span><Route size={20}/></div>
          <strong>{fmt(p.requestIds.length)} سفارش · {methods[data.requests.find(r=>r.id===p.requestIds[0])?.method]}</strong>
          <div className="dispatch-order-meta"><span>{fmt(p.distanceKm)} کیلومتر تخمینی</span><span>{fmt(p.weightKg)} کیلوگرم</span><span>{fmt(p.volumeM3)} مترمکعب</span></div>
          {p.savingsKm>0&&<span className="dispatch-savings">حدود {fmt(p.savingsKm)} کیلومتر کمتر از سفرهای مستقل</span>}
          <small dir="ltr">{p.requestIds.map(id=>data.requests.find(r=>r.id===id)?.orderCode).join(' · ')}</small>
          <div className="dispatch-actions"><button className="secondary small" onClick={()=>setSelected(p.requestIds)}>مشاهده مسیر</button><button className="primary small" disabled={busy||tripActive} onClick={()=>accept(p.requestIds)}>پذیرش سفر</button></div>
        </article>)}</div>}</>}
      {tab==='trips'&&<div className="dispatch-trip-list">{!data.trips.length?<div className="dispatch-empty"><Truck size={28}/> هنوز سفری نپذیرفته‌اید.</div>:data.trips.map(t=><article key={t._id} className="dispatch-trip">
        <div className="dispatch-list-head"><div><strong>{statuses[t.status]??t.status}</strong><p className="dispatch-muted">{t.settlementStatus==='pending'?'تسویه: در انتظار تعیین تعرفه':''}</p></div>{t.status==='delivered'&&<CheckCircle2 size={22}/>}</div>
        {active.includes(t.status)&&t.requests.length>0&&<DispatchMap origin={t.routePlan?.startsAtPickup?null:(t.routePlan?.start??data.origin)} requests={t.requests.map(r=>({...r,id:String(r._id)}))} stops={t.routePlan?.stops}/>}
        {t.requests.map(r=><div className="dispatch-trip-request" key={r._id}><strong dir="ltr">{r.orderCode}</strong><span>بارگیری: {r.pickup.label} · {r.pickup.address}</span>{r.sellerPhone&&<a href={'tel:'+r.sellerPhone}>تماس تولیدکننده: {r.sellerPhone}</a>}
          <span>مقصد: {r.delivery.address}</span>{r.recipientPhone&&<a href={'tel:'+r.recipientPhone}>تماس گیرنده: {r.recipientName} · {r.recipientPhone}</a>}
          {t.status==='in_transit'&&r.status!=='delivered'&&<form className="dispatch-code" onSubmit={e=>{e.preventDefault();mutate('/member/logistics/trips/'+t._id+'/deliveries/'+r.orderId,{code:codes[r.orderId]},'تحویل سفارش ثبت شد.');}}><input dir="ltr" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="کد شش رقمی مشتری" value={codes[r.orderId]??''} onChange={e=>setCodes(old=>({...old,[r.orderId]:e.target.value.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/\D/g,'')}))}/><button className="primary small" disabled={busy}>تأیید تحویل</button></form>}
          {r.status==='delivered'&&<span className="dispatch-savings">تحویل ثبت شد</span>}</div>)}
        <div className="dispatch-actions">{t.status==='planned'&&<button className="primary small" disabled={busy} onClick={()=>mutate('/member/logistics/trips/'+t._id+'/status',{status:'accepted'},'سفر پذیرفته شد.')}>پذیرش سفر تخصیص‌یافته</button>}{t.status==='accepted'&&<button className="primary small" disabled={busy} onClick={()=>mutate('/member/logistics/trips/'+t._id+'/status',{status:'loading'},'بارگیری آغاز شد.')}>شروع بارگیری پس از هماهنگی</button>}
          {t.status==='loading'&&<button className="primary small" disabled={busy} onClick={()=>mutate('/member/logistics/trips/'+t._id+'/status',{status:'in_transit'},'تحویل بار و شروع ارسال ثبت شد.')}>همه بارها دریافت شد؛ شروع ارسال</button>}
          {['planned','accepted','loading'].includes(t.status)&&<button className="secondary small" disabled={busy} onClick={()=>{if(window.confirm('سفر لغو شود و سفارش‌ها دوباره به فهرست حمل برگردند؟'))mutate('/member/logistics/trips/'+t._id+'/status',{status:'cancelled'},'سفر لغو شد.');}}><X size={15}/> لغو سفر</button>}</div>
      </article>)}</div>}
    </>}
  </section>;
}
