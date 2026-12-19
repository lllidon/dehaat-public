import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Truck } from 'lucide-react';
import { coreApi } from '../lib/api';
import './driver-logistics.css';

export default function ProducerDispatch({token,orderCode,organizationId,onRetryReady}) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [weight,setWeight]=useState(''),[volume,setVolume]=useState(''),[pickup,setPickup]=useState('0'),[cold,setCold]=useState(false);
  const path='/member/logistics/seller-orders/'+encodeURIComponent(orderCode);
  const query='?organizationId='+encodeURIComponent(organizationId);
  const load=useCallback(async()=>{setBusy(true);setError('');try{setData(await coreApi(path+query,token));}catch(e){setError(e.message);}finally{setBusy(false);}},[path,query,token]);
  useEffect(()=>{void load();},[load]);
  async function publish(e){e.preventDefault();setBusy(true);setError('');try{
    const result=await coreApi(path+'/load'+query,token,{method:'POST',body:{weightKg:Number(weight),volumeM3:Number(volume),pickupIndex:Number(pickup),requiresRefrigeration:cold}});
    setData(result);
  }catch(e){setError(e.message);}finally{setBusy(false);}}
  const status={ready:'آماده پذیرش راننده',assigned:'راننده تخصیص یافته',in_transit:'در مسیر تحویل',delivered:'تحویل‌شده',cancelled:'لغوشده'};
  return <section className="dispatch-board"><div className="dispatch-list-head"><h3><Truck size={17}/> لجستیک دهات</h3><button className="secondary small" disabled={busy} onClick={load}><RefreshCw size={14}/> به‌روزرسانی</button></div>
    {error&&<div className="dispatch-alert error" role="alert">{error}</div>}
    {busy&&!data&&<p>در حال بررسی اطلاعات حمل…</p>}
    {data?.request&&<div className="dispatch-trip"><strong>{status[data.request.status]||data.request.status}</strong><span>بارگیری در {data.request.pickup?.address} · {data.request.weightKg} کیلوگرم · {data.request.volumeM3} مترمکعب</span>
      {data.request.status==='ready'&&<div className="dispatch-alert">منتشر شده برای رانندگان سازگار با مبدأ، مقصد، وزن و نوع بار. <span>مبدأ: {data.request.pickup?.province||data.request.pickup?.provinceCode} | مقصد: {data.request.delivery?.province||data.request.delivery?.provinceCode}</span></div>}
      {data.trip?.driver&&<><span>راننده: {data.trip.driver.displayName}</span><span>خودرو: {data.trip.vehicle?.plateNumber}</span>{data.trip.driver.mobile&&<a href={'tel:'+data.trip.driver.mobile}>تماس و هماهنگی بارگیری: {data.trip.driver.mobile}</a>}</>}
    </div>}
    {data&&!data.request&&<><div className="dispatch-alert">{data.reason}</div>
      {data.shipmentNotReady&&onRetryReady&&<button className="primary" disabled={busy} onClick={onRetryReady}>تکمیل ثبت آمادگی تحویل به راننده</button>}
      {data.pickupOptions?.length>0&&<form className="dispatch-load-form" onSubmit={publish}>
        <label className="full">محل بارگیری کامل سفارش<select value={pickup} onChange={e=>setPickup(e.target.value)}>{data.pickupOptions.map((p,i)=><option value={i} key={i}>{p.address} · {p.provinceCode}/{p.cityCode}</option>)}</select></label>
        <label>وزن واقعی بسته‌بندی (کیلوگرم)<input required type="number" step="any" min=".01" max="100000" value={weight} onChange={e=>setWeight(e.target.value)}/></label>
        <label>حجم واقعی بسته‌بندی (مترمکعب)<input required type="number" step="any" min=".001" max="10000" value={volume} onChange={e=>setVolume(e.target.value)}/></label>
        <label className="full"><span><input type="checkbox" checked={cold} onChange={e=>setCold(e.target.checked)}/> نیاز به خودرو یخچال‌دار</span></label>
        <button className="primary full" disabled={busy}>ثبت بار و انتشار برای رانندگان</button>
      </form>}
    </>}
  </section>;
}
