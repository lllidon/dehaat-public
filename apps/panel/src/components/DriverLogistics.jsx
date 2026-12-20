import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock3, LocateFixed, MapPin, Package, RefreshCw, Route, Truck, X, Search, ShieldCheck, Weight, ClipboardList, Layers3, Navigation, Info, ChevronLeft } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './driver-logistics.css';
import DispatchDiagnostic from './DispatchDiagnostic';
import { coreApi } from '../lib/api';

const fmt = n => new Intl.NumberFormat('fa-IR', {maximumFractionDigits:2}).format(n ?? 0);
const customerFreightLabel = request => typeof request.customerFreightMinor === 'number' && Number.isFinite(request.customerFreightMinor) && request.customerFreightMinor >= 0 && request.currencyCode ? fmt(request.customerFreightMinor) + ' ' + (request.currencyCode === 'IRR' ? 'ریال' : request.currencyCode) : 'نامشخص';
const methods = {platform_express:'فوری',platform_shared:'اشتراکی (۳ تا ۵ روز)',platform_weekly:'هفتگی',platform_logistics:'حمل عادی'};
const statuses = {planned:'برنامه‌ریزی‌شده',accepted:'پذیرفته‌شده',loading:'در حال بارگیری',in_transit:'در مسیر',delivered:'تحویل‌شده',cancelled:'لغوشده'};
const types={motorcycle:'موتورسیکلت',car:'سواری',sedan:'سواری',pickup:'وانت',van:'ون',refrigerated_van:'ون یخچال‌دار',light_truck:'کامیونت',truck:'کامیون',semi_trailer:'تریلی',tractor_trailer:'تریلی',refrigerated_truck:'کامیون یخچال‌دار','refrigerated-truck':'کامیون یخچال‌دار'};
const active = ['planned','accepted','loading','in_transit'];
const xy = point => [point[1],point[0]];
const tooltip = text => {const node=document.createElement('span');node.textContent=text;return node;};

const routeColors = ['#19764b', '#a94337', '#7950a1', '#a46306', '#187989', '#af4779', '#525cb0', '#6f742a'];
const validPoint = point => Array.isArray(point) && point.length === 2 && point.every(value => typeof value === 'number' && Number.isFinite(value)) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
const routeColor = index => routeColors[index % routeColors.length];
const navigationUrl = request => {
  const from = request.pickup?.coordinates, to = request.delivery?.coordinates;
  if (!validPoint(from) || !validPoint(to)) return null;
  const params = new URLSearchParams({ api: '1', origin: from[1] + ',' + from[0], destination: to[1] + ',' + to[0], travelmode: 'driving' });
  return 'https://www.google.com/maps/dir/?' + params.toString();
};

function DispatchMap({origin,requests,selected,stops,onSelect}) {
  const ref=useRef(null), mapRef=useRef(null), layerRef=useRef(null);
  const [tileError,setTileError]=useState(false);
  useEffect(()=>{
    const map=L.map(ref.current,{scrollWheelZoom:false}).setView([32,54],5);
    let hasTiles=false;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'})
      .on('tileerror',()=>{if(!hasTiles)setTileError(true);}).on('tileload',()=>{hasTiles=true;setTileError(false);}).addTo(map);
    layerRef.current=L.layerGroup().addTo(map); mapRef.current=map;
    const observer=new ResizeObserver(()=>map.invalidateSize());observer.observe(ref.current);
    return ()=>{observer.disconnect();map.remove();mapRef.current=null;};
  },[]);
  useEffect(()=>{
    const map=mapRef.current,layer=layerRef.current;if(!map||!layer)return;
    layer.clearLayers();
    const points=[];
    if(validPoint(origin)) {
      points.push(xy(origin));
      L.circleMarker(xy(origin),{radius:9,color:'#fff',weight:2,fillColor:'#2563eb',fillOpacity:1}).bindTooltip(tooltip('موقعیت راننده')).addTo(layer);
    }
    requests.forEach((request,index)=>{
      if(selected?.length && !selected.includes(request.id)) return;
      const from=request.pickup?.coordinates, to=request.delivery?.coordinates;
      const color=routeColor(index), number=fmt(index+1);
      if(validPoint(from)&&validPoint(to)) L.polyline([xy(from),xy(to)],{color,weight:4,opacity:.85,dashArray:'8 7'}).bindTooltip(tooltip('سفارش '+request.orderCode)).addTo(layer);
      [[from,'مبدأ','م'],[to,'مقصد','د']].forEach(([point,label,letter])=>{
        if(!validPoint(point))return;
        points.push(xy(point));
        const icon=L.divIcon({className:'dispatch-route-marker',html:'<span style="background:'+color+'">'+number+' '+letter+'</span>',iconSize:[40,28],iconAnchor:[20,14]});
        L.marker(xy(point),{icon,keyboard:true,title:label+' سفارش '+request.orderCode}).bindTooltip(tooltip(label+' سفارش '+request.orderCode)).addTo(layer);
      });
    });
    if(stops?.length){
      const path=[...(validPoint(origin)?[xy(origin)]:[]),...stops.filter(s=>validPoint(s.point)).map(s=>xy(s.point))];
      if(path.length>1)L.polyline(path,{color:'#334155',weight:3,dashArray:'3 8',opacity:.8}).addTo(layer);
    }
    if(points.length)map.fitBounds(L.latLngBounds(points),{padding:[40,40],maxZoom:13});
  },[origin,requests,selected,stops]);
  return <div className="dispatch-map-wrap">
    <div ref={ref} className="dispatch-map" aria-label="نقشه مبدأ و مقصد سفارش‌های حمل"/>
    {tileError&&<div className="dispatch-map-warning" role="status"><Info size={15}/> نقشه پایه در دسترس نیست؛ فهرست بار و نقاط ثبت‌شده قابل استفاده‌اند.</div>}
    <div className="dispatch-legend"><span><i style={{background:'#2563eb'}}/> راننده</span><span>م: مبدأ · د: مقصد</span><small>خطوط نقطه‌چین ارتباط مبدأ و مقصد را نشان می‌دهند و مسیر خیابانی نیستند.</small></div>
    {requests.length>0&&<div className="dispatch-route-key" aria-label="راهنمای سفارش‌های نقشه">
      <div className="dispatch-route-key-heading"><strong>راهنمای مسیرها</strong>{onSelect&&selected?.length>0&&<button type="button" className="secondary small" onClick={()=>onSelect([])}>نمایش همه</button>}</div>
      {requests.map((request,index)=>{
        const url=navigationUrl(request), isSelected=selected?.includes(request.id);
        return <div className={'dispatch-route-key-row'+(isSelected?' selected':'')} key={request.id ?? request.orderCode}>
          {onSelect?<button type="button" className="dispatch-route-key-order" onClick={()=>onSelect([request.id])} aria-pressed={Boolean(isSelected)}><span className="dispatch-route-key-number" style={{background:routeColor(index)}}>{fmt(index+1)}</span><b dir="ltr">{request.orderCode}</b></button>:<span className="dispatch-route-key-order"><span className="dispatch-route-key-number" style={{background:routeColor(index)}}>{fmt(index+1)}</span><b dir="ltr">{request.orderCode}</b></span>}
          {url?<a href={url} target="_blank" rel="noopener noreferrer" aria-label={'مسیریابی خیابانی سفارش '+request.orderCode}>مسیریابی خیابانی ↗</a>:<small>موقعیت کامل نیست</small>}
        </div>;
      })}
    </div>}
  </div>;
}

export default function DriverLogistics({token,onOpenProfile}) {
  const [diagnostic,setDiagnostic]=useState(false);
  const [data,setData]=useState(null), [loading,setLoading]=useState(true), [error,setError]=useState('');
  const [busy,setBusy]=useState(false), [tab,setTab]=useState('market'), [method,setMethod]=useState('all');
  const [location,setLocation]=useState(null), [selected,setSelected]=useState([]),[codes,setCodes]=useState({});
  const [updatedAt,setUpdatedAt]=useState(null);
  const [notice,setNotice]=useState(''),[page,setPage]=useState(1),[search,setSearch]=useState('');
  const load=useCallback(async()=>{setLoading(true);setError('');try{
    const query=location?'?lng='+encodeURIComponent(location[0])+'&lat='+encodeURIComponent(location[1]):'';
    const result=await coreApi('/member/logistics/board'+query,token);
    setData(result);setUpdatedAt(new Date());setSelected([]);setPage(1);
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
  const availability=data?.availability;
  const blocked=Object.entries(availability?.blocked??{}).filter(([,n])=>n>0);
  const reasonNames={pickup:'مبدأ خارج از محدوده',city:'شهر خارج از محدوده',capacity:'ظرفیت ناکافی',vehicle:'نوع بار ناسازگار',cold:'نیاز به زنجیره سرد'};
  const counts=[['market','سفارش‌های حمل',Package,data?.requests.length],['suggestions','مسیرهای پیشنهادی',Route,data?.suggestions.length],['trips','سفرهای من',Truck,data?.trips.length]];
  return <section className="panel dispatch-board driver-board">
    <header className="dispatch-hero"><div className="dispatch-hero-title"><div className="dispatch-hero-icon"><Truck size={30}/></div><div><h2>مرکز لجستیک دهات</h2><p>مدیریت حمل، بارگیری و سفرهای شما</p></div></div><div className="dispatch-hero-tools"><div className="dispatch-actions"><button className="secondary small" aria-pressed={diagnostic} onClick={()=>setDiagnostic(v=>!v)}><ClipboardList size={17}/> {diagnostic?'بازگشت به مرکز لجستیک':'نمای آزمایشی بدون فیلتر'}</button>{!diagnostic&&<button className="secondary small" onClick={locate}><LocateFixed size={17}/> موقعیت فعلی</button>}{!diagnostic&&<button className="secondary small" onClick={load} disabled={loading||busy}><RefreshCw className={loading?'dispatch-spin':''} size={17}/> تازه‌سازی</button>}</div>{!diagnostic&&updatedAt&&<small>آخرین دریافت: {updatedAt.toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'})}</small>}</div></header>
    {diagnostic&&<DispatchDiagnostic token={token} normalCodes={data?.requests.map(r=>r.orderCode)}/>}
    {!diagnostic&&error&&<div className="dispatch-alert error" role="alert"><span>{error}{error.includes('ایندکس‌های یکتای تخصیص حمل') && ' این خطا مربوط به تنظیم پایگاه داده است و نیازی به تأیید سفارش در پنل مدیریت ندارد.'}</span>{error.includes('ایندکس‌های یکتای تخصیص حمل') ? <button className="secondary small" type="button" onClick={load} disabled={loading||busy}>بررسی دوباره</button> : <><a className="secondary small" href="/account">بررسی و ویرایش مجوز راننده</a><button className="secondary small" onClick={onOpenProfile}>پرونده خدمات</button></>}</div>}
    {!diagnostic&&notice&&<div className="dispatch-alert" role="status">{notice}</div>}
    {!diagnostic&&loading&&!data&&<div className="dispatch-empty"><RefreshCw size={24}/> در حال دریافت سفارش‌های لجستیک…</div>}
    {!diagnostic&&data&&<>
      {data.locationRequired&&<div className="dispatch-alert"><MapPin size={18}/><span>نقطه راننده در پرونده قدیمی ثبت نشده است؛ سفارش‌های سازگار قابل پذیرش هستند. برای محاسبه فاصله تا مبدأ و پیشنهاد ترکیبی، موقعیت فعلی را فعال کنید.</span><button className="secondary small" onClick={locate}>ثبت موقعیت فعلی</button></div>}
      <div className="dispatch-metrics">
        <div><i className="dispatch-stat-icon"><Truck size={21}/></i><small>خودروی تأییدشده</small><strong>{types[data.vehicle.type]??data.vehicle.type}</strong><span className="dispatch-plate" dir="ltr">{data.vehicle.plate}</span></div>
        <div><i className="dispatch-stat-icon"><Weight size={21}/></i><small>ظرفیت حمل</small><strong>{fmt(data.vehicle.capacityKg)} <small>کیلوگرم</small></strong><span>{fmt(data.vehicle.capacityM3)} مترمکعب</span></div>
        <div className="dispatch-stat-highlight"><i className="dispatch-stat-icon"><Package size={21}/></i><small>بار قابل پذیرش</small><strong className="dispatch-stat-number">{fmt(data.requests.length)}</strong><span>مطابق مجوز شما</span></div>
        <div><i className="dispatch-stat-icon"><Route size={21}/></i><small>سفر فعال</small><strong className="dispatch-stat-number">{fmt(data.trips.filter(t=>active.includes(t.status)).length)}</strong><span>{tripActive?'در حال انجام':'آماده پذیرش سفر'}</span></div>
      </div>
      <div className="dispatch-coverage"><ShieldCheck size={19}/><strong>محدوده مجاز حمل</strong><div>{(data.coverage??(data.vehicle.provinces??[]).map(code=>({code,name:code}))).map(p=><span key={p.code}>{p.name}</span>)}</div><a href="/account">بررسی مجوز <ChevronLeft size={14}/></a></div>
      <nav className="dispatch-tabs" aria-label="بخش‌های لجستیک">{counts.map(([key,title,Icon,n])=><button key={key} aria-pressed={tab===key} className={tab===key?'active':''} onClick={()=>{setTab(key);setSelected([]);}}><Icon size={18}/>{title}<b>{fmt(n)}</b></button>)}</nav>
      {tripActive&&tab!=='trips'&&<div className="dispatch-alert" role="status"><Truck size={18}/><span>{fmt(data.trips.filter(t=>active.includes(t.status)).length)} سفر فعال نیاز به پیگیری دارد.</span><button type="button" className="primary small" onClick={()=>{setTab('trips');setSelected([]);}}>مشاهده سفرهای فعال</button></div>}
      {tripActive&&tab!=='trips'&&<div className="dispatch-alert"><Clock3 size={16}/> تا پایان یا لغو سفر جاری، پذیرش سفر جدید ممکن نیست.</div>}
      {tab!=='trips'&&<small className="dispatch-muted">در درخواست‌های جدید، تمام هزینه حمل پرداختی مشتری پس از تأیید تحویل به کیف پول حساب راننده واریز می‌شود.</small>}
      {data.backlog&&<p className="dispatch-muted">بخشی از صف بررسی شد؛ برای دریافت سفارش‌های بیشتر تازه‌سازی کنید.</p>}
      {tab==='market'&&<>
        {availability&&<section className="dispatch-funnel"><div className="dispatch-funnel-heading"><div><ClipboardList size={20}/><strong>وضعیت بار در محدوده مجاز مقصد</strong></div><small>آمار مراحل مستقل است</small></div><div className="dispatch-funnel-grid">
          {[['آماده‌سازی تولیدکننده',availability.preparing,Clock3],['در انتظار آمادگی حمل',availability.shipmentNotReady,ClipboardList],['در انتظار ثبت / انتشار',availability.pendingPublication,Layers3],['منتشرشده',availability.publishedInRegion,Package],['سازگار با خودرو',availability.compatible,CheckCircle2]].map(([label,n,Icon],i)=><div key={label} className={i===4?'funnel-final':''}><Icon size={18}/><strong>{n==null?'—':fmt(n)}</strong><span>{label}</span></div>)}
        </div>{blocked.length>0&&<div className="dispatch-blocks"><Info size={16}/><span>موانع احتمالی (ممکن است هم‌پوشانی داشته باشند):</span>{blocked.map(([key,n])=><span className="dispatch-block-chip" key={key}>{reasonNames[key]??key}: {fmt(n)}</span>)}</div>}</section>}
        <div className="dispatch-list-head"><div><h3>بازار بار <span>{fmt(requests.length)}</span></h3><small>فقط سفارش‌های آماده و سازگار قابل پذیرش‌اند.</small></div><div className="dispatch-market-controls"><label className="dispatch-search"><Search size={17}/><input aria-label="جستجوی سفارش حمل" placeholder="کد سفارش، مبدأ یا مقصد" value={search} onChange={e=>{setSearch(e.target.value.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))));setPage(1);setSelected([]);}}/></label><select aria-label="نوع ارسال" value={method} onChange={e=>{setMethod(e.target.value);setPage(1);setSelected([]);}}><option value="all">همه روش‌های ارسال</option>{Object.entries(methods).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></div></div>
        <div className="dispatch-market-layout"><div className="dispatch-market-list">
        {!requests.length?<div className="dispatch-empty"><Package size={28}/><strong>{data.requests.length?'نتیجه‌ای برای این فیلتر یا جستجو نیست':'فعلاً سفارش قابل پذیرش پیدا نشد'}</strong><small>{data.requests.length?'فیلتر ارسال یا کد جستجو را تغییر دهید.':availability?.pendingPublication>0?'تولیدکننده باید در جزئیات سفارش، اطلاعات حمل و ثبت بار را تکمیل کند.':availability?.shipmentNotReady>0?'تولیدکننده باید آمادگی تحویل به راننده را ثبت یا تکمیل کند.':availability?.preparing>0?'سفارش تأیید شده است اما هنوز در مرحله آماده‌سازی تولیدکننده قرار دارد.':availability?.publishedInRegion>0?'بار منتشر شده ولی با شرایط خودرو یا محدوده شما سازگار نیست؛ موانع بالا را بررسی کنید.':'بار آماده‌ای برای مقصدهای مجاز شما پیدا نشد. محدوده مجوز و روش تحویل سفارش را بررسی کنید.'}</small><div className="dispatch-actions"><button className="primary small" onClick={load} disabled={loading||busy}><RefreshCw size={15}/> بررسی دوباره</button>{!data.requests.length&&<a className="secondary small" href="/account">محدوده مجوز من</a>}</div></div>:<div className="dispatch-orders">{currentPage.map(r=><article key={r.id} className={'dispatch-order '+(selected.includes(r.id)?'chosen':'')}>
          <div className="dispatch-order-top"><span className="dispatch-method">{methods[r.method]??r.method}</span><span className="dispatch-order-map-code"><span className="dispatch-route-key-number" style={{background:routeColor(requests.indexOf(r))}} aria-label={"شماره روی نقشه " + fmt(requests.indexOf(r)+1)}>{fmt(requests.indexOf(r)+1)}</span><b dir="ltr">{r.orderCode}</b></span></div>
          <strong>{r.pickup.label}</strong><div className="dispatch-route"><span><MapPin size={15}/> {r.pickup.city||'مبدأ ثبت‌شده'}</span><span> ← </span><span>{r.delivery.city||'مقصد ثبت‌شده'}</span></div>
          <div className="dispatch-order-meta"><span>{fmt(r.weightKg)} کیلوگرم</span><span>{fmt(r.volumeM3)} مترمکعب</span><span>{r.distanceKm==null?'فاصله تا مبدأ نامشخص':fmt(r.distanceKm)+' کیلومتر تا مبدأ'}</span>{r.requiresRefrigeration&&<span>زنجیره سرد</span>}</div>
          <div className="dispatch-fare"><div><small>هزینه حمل پرداختی مشتری</small><strong>{customerFreightLabel(r)}</strong></div><div><small>دستمزد راننده</small><strong>{r.driverSettlementStatus==='pending'?customerFreightLabel(r):'برای این درخواست مشخص نشده'}</strong></div></div>
          <div className="dispatch-actions"><button className="secondary small" onClick={()=>setSelected([r.id])}><MapPin size={15}/> نمایش روی نقشه</button><button className="primary small" disabled={busy||tripActive} onClick={()=>accept([r.id])}>پذیرش حمل <ChevronLeft size={15}/></button></div>
        </article>)}</div>}
        {requests.length>8&&<div className="dispatch-pagination"><button className="secondary small" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>قبلی</button><span>صفحه {fmt(page)} از {fmt(Math.ceil(requests.length/8))}</span><button className="secondary small" disabled={page*8>=requests.length} onClick={()=>setPage(p=>p+1)}>بعدی</button></div>}
        </div><aside className="dispatch-market-map"><div className="dispatch-map-title"><div><Navigation size={19}/><strong>نقشه بارهای قابل حمل</strong></div><span>{fmt(requests.length)} بار</span></div><DispatchMap origin={data.origin} requests={requests} selected={selected} onSelect={setSelected}/></aside></div>
      </>}
      {tab==='suggestions'&&<DispatchMap origin={data.origin} requests={data.requests} selected={selected} stops={proposal?.stops}/>}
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
        <div className="dispatch-list-head"><div><strong>{statuses[t.status]??t.status}</strong><p className="dispatch-muted">وضعیت تسویه هر سفارش در ادامه نمایش داده می‌شود.</p></div>{t.status==='delivered'&&<CheckCircle2 size={22}/>}</div>
        {active.includes(t.status)&&t.requests.length>0&&<DispatchMap origin={t.routePlan?.startsAtPickup?null:(t.routePlan?.start??data.origin)} requests={t.requests.map(r=>({...r,id:String(r._id)}))} stops={t.routePlan?.stops}/>}
        {t.requests.map(r=><div className="dispatch-trip-request" key={r._id}><strong dir="ltr">{r.orderCode}</strong><span>تسویه کرایه: {r.driverSettlementStatus==='posted'?'واریز به کیف پول':r.driverSettlementStatus==='zero'?'کرایه صفر':r.driverSettlementStatus==='pending'?'در انتظار تأیید تحویل و تسویه':'برای این درخواست فعال نیست'}{r.driverSettlementStatus && r.driverSettlementStatus!=='zero'?' · '+customerFreightLabel(r):''}</span><span>بارگیری: {r.pickup.label} · {r.pickup.address}</span>{r.sellerPhone&&<a href={'tel:'+r.sellerPhone}>تماس تولیدکننده: {r.sellerPhone}</a>}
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


