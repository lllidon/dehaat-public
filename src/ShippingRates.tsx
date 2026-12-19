import { useEffect, useState } from 'react';

const labels = {
  base:'مبلغ پایه برای هر فروشنده (ریال)', km:'هر کیلومتر (ریال)', kg:'هر کیلوگرم (ریال)',
  cubicMeter:'هر متر مکعب (ریال)', unit:'هر واحد پایه کالا (ریال)',
  roadPercent:'ضریب مسیر نسبت به فاصله مستقیم (درصد)', coldPercent:'افزایش برای بار یخچالی (درصد)',
  fragilePercent:'افزایش برای بار شکستنی (درصد)',
};
type Key = keyof typeof labels;
const keys = Object.keys(labels) as Key[];
const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const url = apiBase+'/panel/shipping-policy';
const logisticsRequestsUrl = apiBase+'/panel/logistics/requests';
type FreightRequest = { _id:string; orderCode:string; customerFreightMinor?:number; customerFreightKarsas?:number; currencyCode?:string; status:string; deliveryMethod?:string };

export default function ShippingRates({token}:{token:string}) {
  const [values,setValues] = useState<Record<Key,string>>();
  const [configured,setConfigured] = useState(false);
  const [message,setMessage] = useState('');
  const [requests,setRequests] = useState<FreightRequest[]>([]);
  const [requestsMessage,setRequestsMessage] = useState('');
  const [saving,setSaving] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
      .then(async response=>{
        if (!response.ok) throw new Error();
        const {rates,configured: isConfigured} = await response.json();
        if (!controller.signal.aborted) {
          setValues(Object.fromEntries(keys.map(k=>[k,String(rates[k])])) as Record<Key,string>);
          setConfigured(Boolean(isConfigured));
        }
      }).catch(()=>{if(!controller.signal.aborted)setMessage('دریافت تعرفه‌ها ناموفق بود.');});
    return ()=>controller.abort();
  },[token]);
  useEffect(()=>{
    const controller = new AbortController();
    fetch(logisticsRequestsUrl,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
      .then(async response=>{
        if (!response.ok) throw new Error();
        const rows = await response.json();
        if (!controller.signal.aborted) setRequests(Array.isArray(rows)?rows:[]);
      }).catch(()=>{if(!controller.signal.aborted)setRequestsMessage('دریافت درخواست‌های حمل ناموفق بود.');});
    return ()=>controller.abort();
  },[token]);
  return <section className="content" dir="rtl">
    <h2>تعرفه ارسال سفارش مشتری</h2>
    <p>کرایه فوری برای هر فروشنده برابر مجموع مبلغ پایه، مسافت و مشخصات بار است. درصدهای بار خاص به این مبلغ اضافه می‌شوند. ضریب مسیر ۱۰۰ یعنی فاصله مستقیم.</p>
    <p>برای حذف اثر هر عامل هزینه، نرخ آن را صفر وارد کنید. نرخ مثبت وزن یا حجم به اطلاعات کامل کالا نیاز دارد. کرایه اشتراکی یک‌سوم فوری و تحویل هفتگی و حضوری رایگان است.</p>
    <div role="status" style={{padding:14,borderRadius:10,margin:'16px 0',background:configured?'#edf7ef':'#fff4e5',color:configured?'#245b35':'#80520b',border:'1px solid '+(configured?'#c9e6d0':'#f0d7aa')}}>
      <strong>{configured?'تعرفه معتبر حمل فعال است':'تعرفه معتبر حمل تنظیم نشده است'}</strong>
      <div style={{marginTop:4,fontSize:13}}>{configured?'هسته از این تعرفه برای استعلام و ثبت سفارش‌های ارسال فوری و اشتراکی استفاده می‌کند.':'تا زمانی که نرخ معتبر ذخیره نشود، استعلام و ثبت سفارش ارسال پولی متوقف می‌ماند. مقادیر واقعی را وارد و ذخیره کنید.'}</div>
    </div>
    {values && <form onSubmit={async e=>{
      e.preventDefault();
      setSaving(true); setMessage('');
      if (![values.base,values.km,values.kg,values.cubicMeter,values.unit].some(value=>Number(value)>0)) {
        setMessage('حداقل یکی از نرخ‌های پایه، مسافت، وزن، حجم یا واحد کالا باید بیشتر از صفر باشد.');
        setSaving(false);
        return;
      }
      try {
        const response=await fetch(url,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
          body:JSON.stringify(Object.fromEntries(keys.map(k=>[k,Number(values[k])])))}); 
        const payload=await response.json().catch(()=>({}));
        if (!response.ok) throw new Error(Array.isArray(payload.message)?payload.message.join(' '):(payload.message||'ذخیره انجام نشد. مقادیر را بررسی کنید.'));
        setConfigured(Boolean(payload.configured));
        setMessage('تعرفه‌ها ذخیره و برای محاسبه سفارش‌های جدید فعال شدند.');
      } catch (error) {setMessage(error instanceof Error?error.message:'ارتباط با هسته برقرار نشد.');} finally {setSaving(false);}
    }}>
      <fieldset disabled={saving} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:16,padding:16,border:0}}>
        {keys.map(k=><label key={k} style={{display:'grid',gap:6}}>{labels[k]}
          <input required type="number" step={1} min={k==='roadPercent'?100:0} max={k.endsWith('Percent')?1000:1e10}
            style={{padding:10,width:'100%'}} value={values[k]} onChange={e=>{setMessage('');setValues({...values,[k]:e.target.value});}}/>
        </label>)}
      </fieldset>
      <button className="primary" type="submit" disabled={saving || ![values.base,values.km,values.kg,values.cubicMeter,values.unit].some(value=>Number(value)>0)}>{saving?'در حال ذخیره…':'ذخیره و فعال‌سازی تعرفه'}</button>
    </form>}
    <p role="status" aria-live="polite">{message}</p>
    <div style={{marginTop:28}}>
      <h3>کرایه ثبت‌شده در درخواست‌های لجستیک</h3>
      <p>این مقادیر از درخواست‌های واقعی حمل در هسته خوانده می‌شوند؛ سفارش‌های قدیمی ممکن است فاقد مبلغ ریالی ثبت‌شده باشند.</p>
      {requestsMessage && <p role="status">{requestsMessage}</p>}
      <div style={{overflowX:'auto'}}>
        <table style={{width:'100%',borderCollapse:'collapse',minWidth:520}}>
          <thead><tr>{['کد سفارش','روش ارسال','کرایه مشتری','وضعیت درخواست'].map(label=><th key={label} style={{textAlign:'right',padding:10,borderBottom:'1px solid #ddd'}}>{label}</th>)}</tr></thead>
          <tbody>
            {requests.length===0
              ? <tr><td colSpan={4} style={{padding:14,textAlign:'center',color:'#777'}}>درخواست حملی برای نمایش وجود ندارد.</td></tr>
              : requests.map(request=>{
                const hasRial=Number.isSafeInteger(request.customerFreightMinor);
                const fare=hasRial?Number(request.customerFreightMinor).toLocaleString('fa-IR')+' ریال'
                  :Number.isSafeInteger(request.customerFreightKarsas)?Number(request.customerFreightKarsas).toLocaleString('fa-IR')+' کارسا':'ثبت نشده';
                return <tr key={request._id}>
                  <td style={{padding:10,borderBottom:'1px solid #eee'}}>{request.orderCode}</td>
                  <td style={{padding:10,borderBottom:'1px solid #eee'}}>{request.deliveryMethod||'—'}</td>
                  <td style={{padding:10,borderBottom:'1px solid #eee',whiteSpace:'nowrap'}}>{fare}</td>
                  <td style={{padding:10,borderBottom:'1px solid #eee'}}>{request.status}</td>
                </tr>;
              })}
          </tbody>
        </table>
      </div>
    </div>
  </section>;
}
