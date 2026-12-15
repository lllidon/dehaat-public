import {useCallback,useEffect,useState} from 'react';
import {CalendarDays,Clock3,MapPin,RefreshCw,Search,Users,PackageCheck,PauseCircle} from 'lucide-react';
import type {AuthSession} from './auth';
import type {Language} from './i18n';
type Zone={_id:string;name:string;code?:string};
type Customer={id:string;firstName:string;lastName:string;mobile:string;city?:string;province?:string;zoneId?:string};
type Subscription={id:string;status:string;customer:Customer|null;schedule:{frequency:string;weekdays:number[];deliveryTime:string};delivery:{addressTitle?:string;address?:string;method:string;slot:string};nextDeliveryAt?:string|null;itemCount:number;updatedAt:string};
type Result={items:Subscription[];total:number;page:number;limit:number;totalPages:number;counts:{active:number;paused:number;cancelled:number}};
const API=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/+$/,'');
const tr=(language:Language,fa:string,en:string)=>language==='fa'?fa:en;
const days:Record<number,string>={1:'دوشنبه',2:'سه‌شنبه',3:'چهارشنبه',4:'پنجشنبه',5:'جمعه',6:'شنبه',7:'یکشنبه'};
const frequencyLabel=(value:string)=>value==='daily'?'هر روز':value==='twice_weekly'?'هفته‌ای دو بار':'هفته‌ای یک‌بار';
const dateLabel=(value?:string|null)=>value?new Date(value).toLocaleString('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'}):'—';
const statusLabel=(value:string)=>value==='active'?'فعال':value==='paused'?'متوقف':value==='cancelled'?'لغوشده':value;
async function request(path:string,token:string){
 const response=await fetch(API+path,{headers:{Accept:'application/json',Authorization:'Bearer '+token}});
 const payload=await response.json().catch(()=>null);
 if(!response.ok){const message=Array.isArray(payload?.message)?payload.message.join('، '):payload?.message||payload?.error||('HTTP '+response.status);throw new Error(String(message))}
 return payload;
}
export default function WeeklyBasketManagement({session,language}:{session:AuthSession;language:Language}){
 const [result,Result]=useState<Result>({items:[],total:0,page:1,limit:20,totalPages:0,counts:{active:0,paused:0,cancelled:0}});
 const [zones,Zones]=useState<Zone[]>([]);const [zoneId,ZoneId]=useState('');const [status,Status]=useState('active');const [search,SearchText]=useState('');
 const [page,Page]=useState(1);const [loading,Loading]=useState(false);const [error,ErrorText]=useState('');const [reload,Reload]=useState(0);
 const roles=session.user.roles||[];const allowed=roles.some(role=>['platform_admin','customer_manager','zone_manager','branch_manager','branch_staff'].includes(role));
 const tx=(fa:string,en:string)=>tr(language,fa,en);
 useEffect(()=>{let alive=true;request('/panel/structure/zones',session.accessToken).then(data=>{if(alive)Zones(Array.isArray(data)?data:[])}).catch(e=>{if(alive)ErrorText(e instanceof Error?e.message:tx('دریافت زون‌ها ناموفق بود.','Could not load zones.'))});return()=>{alive=false}},[session.accessToken,language]);
 const load=useCallback(async()=>{if(!allowed)return;Loading(true);ErrorText('');try{
  const params=new URLSearchParams({page:String(page),limit:'20',status});if(search.trim())params.set('search',search.trim());if(zoneId)params.set('zoneId',zoneId);
  const data=await request('/panel/weekly-baskets/subscriptions?'+params.toString(),session.accessToken);
  Result({items:Array.isArray(data?.items)?data.items:[],total:Number(data?.total||0),page:Number(data?.page||page),limit:Number(data?.limit||20),totalPages:Number(data?.totalPages||0),counts:data?.counts||{active:0,paused:0,cancelled:0}});
 }catch(e){ErrorText(e instanceof Error?e.message:tx('دریافت فهرست سبدهای هفتگی ناموفق بود.','Could not load weekly baskets.'))}finally{Loading(false)}},[allowed,page,status,search,zoneId,session.accessToken,reload,language]);
 useEffect(()=>{void load()},[load]);
 if(!allowed)return <div className="content"><section className="card weekly-admin-empty">{tx('دسترسی مشاهده سبدهای هفتگی برای حساب شما فعال نیست.','You do not have permission to view weekly baskets.')}</section></div>;
 return <div className="content list-page weekly-admin-page">
  <div className="crumb">{tx('خانه','Home')} ‹ {tx('مشتریان','Customers')} ‹ <b>{tx('سبدهای هفتگی','Weekly baskets')}</b></div>
  <div className="page-title"><div><small>{tx('مدیریت ارتباط با مشتریان','Customer engagement')}</small><h1>{tx('سبدهای هفتگی مشتریان','Customer weekly baskets')}</h1><p>{tx('فهرست اشتراک‌های فعال، برنامه تحویل و تعداد اقلام سبد هر مشتری.','Active subscriptions, delivery schedules and each customer basket size.')}</p></div><button className="outline" type="button" onClick={()=>Reload(v=>v+1)} disabled={loading}><RefreshCw size={16}/>{tx('بروزرسانی','Refresh')}</button></div>
  <div className="metric-grid weekly-admin-metrics">
   <article className="metric"><div className="metric-head"><span className="metric-icon green"><Users size={18}/></span><b>{tx('اشتراک فعال','Active subscriptions')}</b></div><div className="metric-foot"><div><strong>{result.counts.active.toLocaleString('fa-IR')}</strong><small>{tx('مشتری دارای برنامه تحویل','Customers with a delivery plan')}</small></div></div></article>
   <article className="metric"><div className="metric-head"><span className="metric-icon orange"><PauseCircle size={18}/></span><b>{tx('متوقف‌شده','Paused')}</b></div><div className="metric-foot"><div><strong>{result.counts.paused.toLocaleString('fa-IR')}</strong><small>{tx('اشتراک‌های موقتاً متوقف','Temporarily paused subscriptions')}</small></div></div></article>
   <article className="metric"><div className="metric-head"><span className="metric-icon blue"><CalendarDays size={18}/></span><b>{tx('لغوشده','Cancelled')}</b></div><div className="metric-foot"><div><strong>{result.counts.cancelled.toLocaleString('fa-IR')}</strong><small>{tx('سوابق لغو اشتراک','Cancelled subscription records')}</small></div></div></article>
  </div>
  <section className="card weekly-admin-card">
   <div className="iam-toolbar"><div><b>{tx('فهرست مشترکان سبد هفتگی','Weekly subscription directory')}</b><small>{tx('اطلاعات از هسته مرکزی دهات دریافت می‌شود.','Live data from Dehaat Core.')}</small></div>
    <div className="iam-toolbar-actions"><label className="iam-search"><Search size={16}/><input value={search} onChange={e=>{SearchText(e.target.value);Page(1)}} placeholder={tx('نام یا شماره موبایل مشتری','Customer name or mobile')}/></label>
     <select value={status} onChange={e=>{Status(e.target.value);Page(1)}}><option value="active">{tx('فعال','Active')}</option><option value="paused">{tx('متوقف','Paused')}</option><option value="cancelled">{tx('لغوشده','Cancelled')}</option><option value="">{tx('همه وضعیت‌ها','All statuses')}</option></select>
     <select value={zoneId} onChange={e=>{ZoneId(e.target.value);Page(1)}}><option value="">{tx('همه زون‌های مجاز','All assigned zones')}</option>{zones.map(zone=><option key={zone._id} value={zone._id}>{zone.name}</option>)}</select>
    </div>
   </div>
   {error&&<div className="alert error">{error}</div>}
   <div className="weekly-admin-table-wrap"><table className="weekly-admin-table"><thead><tr><th>{tx('مشتری','Customer')}</th><th>{tx('برنامه تحویل','Schedule')}</th><th>{tx('نشانی و بازه','Delivery')}</th><th>{tx('سبد','Basket')}</th><th>{tx('تحویل بعدی','Next delivery')}</th><th>{tx('وضعیت','Status')}</th></tr></thead>
    <tbody>{result.items.map(item=><tr key={item.id}><td><b>{item.customer?item.customer.firstName+' '+item.customer.lastName:'مشتری نامشخص'}</b><small dir="ltr">{item.customer?.mobile||'—'}</small><small>{[item.customer?.city,item.customer?.province].filter(Boolean).join('، ')||'—'}</small></td>
     <td><b>{frequencyLabel(item.schedule?.frequency||'weekly')}</b><small>{item.schedule?.frequency==='daily'?'همه روزها':(item.schedule?.weekdays||[]).map(day=>days[day]).join('، ')}</small><small><Clock3 size={12}/>{item.schedule?.deliveryTime||'—'}</small></td>
     <td><b>{item.delivery?.addressTitle||'نشانی ثبت‌شده'}</b><small>{item.delivery?.address||'—'}</small><small>{item.delivery?.slot==='morning'?'۹ تا ۱۲':item.delivery?.slot==='afternoon'?'۱۲ تا ۱۵':'۱۵ تا ۱۸'} · {item.delivery?.method||'standard'}</small></td>
     <td><span className="weekly-admin-item-count"><PackageCheck size={15}/>{Number(item.itemCount||0).toLocaleString('fa-IR')} قلم</span></td>
     <td>{dateLabel(item.nextDeliveryAt)}</td><td><span className={'weekly-admin-status '+item.status}>{statusLabel(item.status)}</span></td>
    </tr>)}
    {!loading&&!result.items.length&&<tr><td colSpan={6} className="weekly-admin-no-results">{tx('موردی برای نمایش پیدا نشد.','No weekly subscriptions found.')}</td></tr>}
    {loading&&<tr><td colSpan={6} className="weekly-admin-no-results">{tx('در حال دریافت اطلاعات...','Loading...')}</td></tr>}
    </tbody></table></div>
   <div className="weekly-admin-pagination"><span>{tx('تعداد کل','Total')}: {result.total.toLocaleString('fa-IR')}</span><div><button className="outline" disabled={page<=1||loading} onClick={()=>Page(v=>Math.max(1,v-1))}>{tx('قبلی','Previous')}</button><small>{tx('صفحه','Page')} {page.toLocaleString('fa-IR')} {tx('از','of')} {Math.max(result.totalPages,1).toLocaleString('fa-IR')}</small><button className="outline" disabled={page>=result.totalPages||loading} onClick={()=>Page(v=>Math.min(result.totalPages,v+1))}>{tx('بعدی','Next')}</button></div></div>
  </section>
 </div>
}
