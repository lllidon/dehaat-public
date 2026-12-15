import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Building2, Check, ChevronLeft, ChevronRight, Clock3, Eye, FileText, MapPin, RefreshCw, Search, ShieldAlert, Truck, User, X } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type Row = Record<string, any>;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\\/+$/, '');
async function request(path:string,token:string,init:RequestInit={}) {
  const response = await fetch(API_BASE + path, { ...init, headers:{ Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers } });
  const payload = await response.json().catch(()=>null);
  if (!response.ok) throw new Error(Array.isArray(payload?.message) ? payload.message.join('، ') : String(payload?.message || payload?.error || 'HTTP '+response.status));
  return payload;
}
const categoryLabels:Record<string,string> = {
  transport:'حمل‌ونقل و راننده',
  producer:'تولیدکننده و باغدار',
  inspector:'بازرس و ناظر',
  specialist:'خدمات تخصصی',
  warehouse:'انبارداری و سردخانه',
  general:'سایر خدمات',
};
const statusLabels:Record<string,string> = { draft:'پیش‌نویس',pending_review:'در انتظار بررسی',approved:'تأییدشده',rejected:'ردشده',suspended:'تعلیق‌شده' };
const qualificationLabels:Record<string,string> = {
  vehicleType:'نوع وسیله نقلیه',manufactureYear:'سال ساخت',capacityKg:'ظرفیت حمل (کیلوگرم)',refrigerated:'یخچال‌دار',
  vehicleCardStorageKey:'مدرک کارت خودرو',drivingLicenseStorageKey:'مدرک گواهینامه',
  products:'محصولات قابل عرضه',farmAreaHectares:'مساحت باغ یا مزرعه (هکتار)',
  nationalId:'کد ملی',specialty:'حوزه تخصص',storageType:'نوع فضای نگهداری',capacityTons:'ظرفیت انبار (تن)',
};
const date = (value?:string) => value ? new Date(value).toLocaleDateString('fa-IR') : '—';
const statusTone = (value:string) => value==='approved'?'good':value==='rejected'||value==='suspended'?'bad':value==='pending_review'?'warn':'neutral';
const valueLabel = (value:unknown) => {
  if (typeof value === 'boolean') return value ? 'بله' : 'خیر';
  if (Array.isArray(value)) return value.map(item => typeof item === 'object' ? JSON.stringify(item) : String(item)).join('، ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return value == null || value === '' ? '—' : String(value);
};

export default function ServiceProvidersManagement({session,language}:{session:AuthSession;language:Language}) {
  const [rows,Rows] = useState<Row[]>([]);
  const [status,Status] = useState('all');
  const [category,Category] = useState('all');
  const [providerKind,ProviderKind] = useState('all');
  const [query,Query] = useState('');
  const [page,Page] = useState(1);
  const [selected,Selected] = useState<Row|null>(null);
  const [decision,Decision] = useState<'approved'|'rejected'|null>(null);
  const [note,Note] = useState('');
  const [loading,Loading] = useState(true);
  const [busy,Busy] = useState(false);
  const [error,ErrorText] = useState('');
  const [notice,Notice] = useState('');
  const tx=(fa:string,en:string)=>language==='fa'?fa:en;

  const load=useCallback(async()=>{
    Loading(true);ErrorText('');
    try {
      const statuses = status === 'all' ? ['pending_review','approved','rejected','suspended','draft'] : [status];
      const results = await Promise.all(statuses.map(async value => {
        const data = await request('/panel/service-providers?status='+encodeURIComponent(value),session.accessToken);
        return Array.isArray(data) ? data : [];
      }));
      const unique = new Map<string,Row>();
      results.flat().forEach(row => unique.set(String(row._id),row));
      const list = [...unique.values()].sort((a,b)=>new Date(b.submittedAt || b.createdAt || 0).getTime()-new Date(a.submittedAt || a.createdAt || 0).getTime());
      Rows(list);
    } catch(e) {
      ErrorText(e instanceof Error ? e.message : tx('دریافت فهرست سرویس‌دهندگان ناموفق بود.','Could not load service providers.'));
      Rows([]);
    } finally { Loading(false); }
  },[session.accessToken,status,language]);
  useEffect(()=>{void load();},[load]);

  const filtered=useMemo(()=>rows.filter(row=>{
    const matchesCategory=category==='all'||row.providerCategory===category;
    const matchesKind=providerKind==='all'||row.providerKind===providerKind;
    const haystack=[row.displayName,row.subjectId,row.organizationId,row.serviceTypes?.join(' '),row.skills?.join(' '),row.providerCategory,row.qualificationData?.vehicleType,row.qualificationData?.specialty].join(' ').toLocaleLowerCase();
    return matchesCategory&&matchesKind&&haystack.includes(query.trim().toLocaleLowerCase());
  }),[rows,category,providerKind,query]);
  const pageSize=10;
  const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize));
  const visible=filtered.slice((page-1)*pageSize,page*pageSize);

  async function review(){
    if(!selected||!decision)return;
    if(decision==='rejected'&&!note.trim()){ErrorText(tx('برای رد پرونده درج توضیح الزامی است.','A note is required to reject a profile.'));return;}
    Busy(true);ErrorText('');Notice('');
    try{
      await request('/panel/service-providers/'+encodeURIComponent(selected._id)+'/review',session.accessToken,{method:'POST',body:JSON.stringify({decision,...(note.trim()?{note:note.trim()}:{})})});
      Notice(decision==='approved'?tx('صلاحیت سرویس‌دهنده تأیید شد.','Provider qualification approved.'):tx('پرونده سرویس‌دهنده رد شد.','Provider profile rejected.'));
      Selected(null);Decision(null);Note('');await load();
    }catch(e){ErrorText(e instanceof Error?e.message:tx('ثبت نتیجه بررسی ناموفق بود.','Review decision failed.'));}
    finally{Busy(false);}
  }

  return <div className="content list-page provider-review-page">
    <div className="crumb">{tx('خانه ‹ مدیریت پلتفرم ‹ ','Home ‹ Platform management ‹ ')}<b>{tx('سرویس‌دهندگان','Service providers')}</b></div>
    <div className="page-title"><div><small>{tx('فهرست و احراز صلاحیت','Directory and qualification')}</small><h1>{tx('مدیریت سرویس‌دهندگان','Service providers')}</h1><p>{tx('مشاهده همه ارائه‌دهندگان، تفکیک حوزه فعالیت و بررسی مدارک تخصصی.','Browse all providers, filter by service category and review credentials.')}</p></div><button className="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/>{tx('بروزرسانی','Refresh')}</button></div>
    {error&&<div className="iam-alert error">{error}<button onClick={()=>ErrorText('')}><X size={14}/></button></div>}
    {notice&&<div className="iam-alert success">{notice}<button onClick={()=>Notice('')}><X size={14}/></button></div>}
    <section className="card table-card provider-directory-card">
      <div className="toolbar provider-directory-toolbar">
        <div className="search"><Search size={17}/><input value={query} onChange={event=>{Query(event.target.value);Page(1);}} placeholder={tx('جستجوی نام، شناسه، مهارت یا خدمت','Search name, ID, skill or service')}/></div>
        <div className="actions">
          <label className="provider-filter"><span>{tx('حوزه فعالیت','Category')}</span><select value={category} onChange={event=>{Category(event.target.value);Page(1);}}><option value="all">{tx('همه حوزه‌ها','All categories')}</option>{Object.entries(categoryLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          <label className="provider-filter"><span>{tx('نوع پروفایل','Profile')}</span><select value={providerKind} onChange={event=>{ProviderKind(event.target.value);Page(1);}}><option value="all">{tx('شخص و سازمان','Person & organization')}</option><option value="person">{tx('شخص حقیقی','Individual')}</option><option value="organization">{tx('سازمان','Organization')}</option></select></label>
          <label className="provider-filter"><span>{tx('وضعیت','Status')}</span><select value={status} onChange={event=>{Status(event.target.value);Page(1);}}><option value="all">{tx('همه وضعیت‌ها','All statuses')}</option><option value="pending_review">{tx('در انتظار بررسی','Pending review')}</option><option value="approved">{tx('تأییدشده','Approved')}</option><option value="rejected">{tx('ردشده','Rejected')}</option><option value="suspended">{tx('تعلیق‌شده','Suspended')}</option><option value="draft">{tx('پیش‌نویس','Draft')}</option></select></label>
        </div>
      </div>
      <div className="provider-directory-summary"><span>{tx('تعداد سرویس‌دهندگان','Providers')}: <b>{filtered.length.toLocaleString('fa-IR')}</b></span><span>{tx('فهرست زنده از سامانه سرویس‌دهندگان','Live directory from Service API')}</span></div>
      <div className="table-scroll">
        <table className="provider-directory-table"><thead><tr><th>{tx('سرویس‌دهنده','Provider')}</th><th>{tx('حوزه و نوع خدمت','Category & services')}</th><th>{tx('محدوده فعالیت','Service area')}</th><th>{tx('ظرفیت','Capacity')}</th><th>{tx('تاریخ ثبت','Submitted')}</th><th>{tx('وضعیت','Status')}</th><th>{tx('عملیات','Actions')}</th></tr></thead>
          <tbody>{visible.map(row=><tr key={row._id}>
            <td><div className="provider-directory-person"><i>{row.providerKind==='organization'?<Building2 size={17}/>:<User size={17}/>}</i><div><b>{row.displayName || '—'}</b><small>{row.providerKind==='organization'?tx('سازمانی','Organization'):tx('شخصی','Individual')} · {String(row.subjectId || '').slice(-8)}</small></div></div></td>
            <td><b className="provider-category-name">{categoryLabels[row.providerCategory]||row.providerCategory||'—'}</b><small className="provider-service-types">{(row.serviceTypes||[]).slice(0,3).join('، ')||'بدون خدمت ثبت‌شده'}{(row.serviceTypes||[]).length>3?' …':''}</small></td>
            <td>{(row.serviceAreas||[]).map((area:Row)=>[area.provinceCode,area.cityCode].filter(Boolean).join(' / ')||area.zoneCode).filter(Boolean).join('، ')||'—'}</td>
            <td>{Number(row.capacity||1).toLocaleString('fa-IR')}</td>
            <td>{date(row.submittedAt||row.createdAt)}</td>
            <td><span className={'badge '+statusTone(row.status)}>{statusLabels[row.status]||row.status}</span></td>
            <td><button className="provider-directory-view" onClick={()=>{Selected(row);Decision(null);Note('');}}><Eye size={15}/>{tx('جزئیات','Details')}</button></td>
          </tr>)}
          {!loading&&!visible.length&&<tr><td colSpan={7}><div className="empty">{tx('سرویس‌دهنده‌ای با این فیلترها پیدا نشد.','No providers match these filters.')}</div></td></tr>}
          {loading&&<tr><td colSpan={7}><div className="empty">{tx('در حال دریافت فهرست سرویس‌دهندگان...','Loading service providers...')}</div></td></tr>}
        </tbody></table>
      </div>
      <footer className="table-footer"><span>{tx('نمایش','Showing')} {filtered.length?((page-1)*pageSize+1).toLocaleString('fa-IR'):'۰'} {tx('تا','to')} {Math.min(page*pageSize,filtered.length).toLocaleString('fa-IR')} {tx('از','of')} {filtered.length.toLocaleString('fa-IR')} {tx('سرویس‌دهنده','providers')}</span><div><button disabled={page<=1} onClick={()=>Page(value=>Math.max(1,value-1))}><ChevronRight size={15}/></button><b>{page.toLocaleString('fa-IR')}</b><button disabled={page>=totalPages} onClick={()=>Page(value=>Math.min(totalPages,value+1))}><ChevronLeft size={15}/></button></div></footer>
    </section>
    <div className="footnote"><BadgeCheck size={14}/>{tx('فهرست از API واقعی سرویس‌دهندگان دریافت می‌شود؛ فیلترها روی دسته‌بندی و نوع پروفایل ذخیره‌شده اعمال می‌شوند.','The directory uses the live Service Providers API; filters are applied to persisted provider category and profile type.')}</div>

    {selected&&<div className="order-modal-backdrop provider-directory-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget){Selected(null);Decision(null);}}}>
      <section className="order-detail-modal provider-directory-modal">
        <header className="order-modal-header"><div><small>{tx('پرونده صلاحیت سرویس‌دهنده','Provider qualification record')}</small><h2>{selected.displayName}</h2><p>{categoryLabels[selected.providerCategory]||selected.providerCategory} · {statusLabels[selected.status]||selected.status}</p></div><button className="iam-icon-button" onClick={()=>{Selected(null);Decision(null);}}><X size={18}/></button></header>
        <div className="order-detail-scroll">
          <section className="provider-detail-section"><h3><BadgeCheck size={17}/>{tx('اطلاعات عمومی و تخصصی','Profile and qualification')}</h3><dl>
            <dt>{tx('نوع پروفایل','Profile type')}</dt><dd>{selected.providerKind==='organization'?tx('سازمان','Organization'):tx('شخص حقیقی','Individual')}</dd>
            <dt>{tx('شناسه عضو','Member ID')}</dt><dd dir="ltr">{selected.subjectId||'—'}</dd>
            <dt>{tx('شناسه سازمان','Organization ID')}</dt><dd dir="ltr">{selected.organizationId||'—'}</dd>
            <dt>{tx('حوزه فعالیت','Category')}</dt><dd>{categoryLabels[selected.providerCategory]||selected.providerCategory}</dd>
            <dt>{tx('نوع خدمات','Service types')}</dt><dd>{(selected.serviceTypes||[]).join('، ')||'—'}</dd>
            <dt>{tx('مهارت‌ها','Skills')}</dt><dd>{(selected.skills||[]).join('، ')||'—'}</dd>
            <dt>{tx('ظرفیت هم‌زمان','Concurrent capacity')}</dt><dd>{Number(selected.capacity||1).toLocaleString('fa-IR')}</dd>
            <dt>{tx('تاریخ ارسال','Submitted')}</dt><dd>{date(selected.submittedAt)}</dd>
          </dl>{selected.biography&&<p>{selected.biography}</p>}</section>
          <section className="provider-detail-section"><h3><FileText size={17}/>{tx('اطلاعات اختصاصی صلاحیت','Category-specific qualification')}</h3><div className="provider-qualification-grid">{Object.entries(selected.qualificationData||{}).map(([key,value])=><div key={key}><small>{qualificationLabels[key]||key}</small><b>{key.toLowerCase().includes('storagekey')?(value?'مدرک بارگذاری شده':'—'):valueLabel(value)}</b></div>)}{!Object.keys(selected.qualificationData||{}).length&&<p>{tx('اطلاعات اختصاصی ثبت نشده است.','No additional qualification data.')}</p>}</div></section>
          <section className="provider-detail-section"><h3><MapPin size={17}/>{tx('محدوده‌های ارائه خدمت','Service areas')}</h3>{(selected.serviceAreas||[]).length?(selected.serviceAreas||[]).map((area:Row,index:number)=><article className="provider-area-item" key={index}><b>{tx('محدوده','Area')} {index+1}</b><span>{[area.provinceCode&&tx('استان ','Province ')+area.provinceCode,area.cityCode&&tx('شهرستان ','City ')+area.cityCode,area.zoneCode&&tx('زون ','Zone ')+area.zoneCode].filter(Boolean).join(' · ')||'—'}</span><small>{area.radiusKm!=null?tx('شعاع پوشش: ','Coverage radius: ')+Number(area.radiusKm).toLocaleString('fa-IR')+' km':''}{area.latitude!=null&&area.longitude!=null?' · '+Number(area.latitude).toFixed(5)+', '+Number(area.longitude).toFixed(5):''}</small></article>):<p>محدوده‌ای ثبت نشده است.</p>}</section>
          <section className="provider-detail-section"><h3><FileText size={17}/>{tx('مدارک و گواهینامه‌ها','Credentials')}</h3>{(selected.credentials||[]).length?(selected.credentials||[]).map((credential:Row,index:number)=><article className="provider-credential" key={index}><div><strong>{credential.title}</strong><small>{credential.issuer||'—'} · {credential.credentialNumber||'—'}</small><small>{credential.expiresAt?tx('انقضا: ','Expires: ')+date(credential.expiresAt):tx('بدون تاریخ انقضا','No expiry date')}</small></div><span>{credential.storageKey?tx('فایل ثبت شده','File stored'):tx('فایل ثبت نشده','No file')}</span></article>):<p>{tx('مدرکی برای این پرونده ثبت نشده است.','No credentials attached.')}</p>}</section>
          {selected.reviewNote&&<section className="provider-detail-section"><h3><ShieldAlert size={17}/>{tx('یادداشت بررسی قبلی','Previous review note')}</h3><p>{selected.reviewNote}</p></section>}
          {selected.status==='pending_review'&&<section className="provider-detail-section"><h3>{tx('نتیجه بررسی','Review decision')}</h3><textarea value={note} onChange={event=>Note(event.target.value)} rows={3} placeholder={tx('برای رد پرونده درج توضیح الزامی است.','A note is required when rejecting this profile.')}/><div className="provider-review-actions"><button className="danger" disabled={busy} onClick={()=>Decision('rejected')}>{tx('رد پرونده','Reject')}</button><button className="primary" disabled={busy} onClick={()=>Decision('approved')}>{tx('تأیید صلاحیت','Approve')}</button></div>{decision&&<div className="provider-review-confirm"><p>{decision==='approved'?tx('آیا تأیید صلاحیت این سرویس‌دهنده را ثبت می‌کنید؟','Approve this provider?'):tx('آیا رد این پرونده را ثبت می‌کنید؟','Reject this profile?')}</p><button className="outline" onClick={()=>Decision(null)}>{tx('بازگشت','Back')}</button><button className="primary" disabled={busy} onClick={()=>void review()}>{busy?tx('در حال ثبت...','Saving...'):tx('تأیید نهایی','Confirm decision')}</button></div>}</section>}
        </div>
      </section>
    </div>}
  </div>;
}
