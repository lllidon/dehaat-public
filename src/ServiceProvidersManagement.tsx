import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Building2, Clock3, FileText, MapPin, RefreshCw, Search, ShieldAlert, User, X } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

const API_BASE=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/+$/,'');
async function request(path:string,token:string,init:RequestInit={}){
  const response=await fetch(API_BASE+path,{...init,headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers}});
  const payload=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(Array.isArray(payload?.message)?payload.message.join('، '):String(payload?.message||payload?.error||'HTTP '+response.status));
  return payload;
}
const categoryLabels:Record<string,string>={transport:'حمل‌ونقل',producer:'تولیدکننده',inspector:'بازرس و ناظر',specialist:'خدمات تخصصی',warehouse:'انبارداری و سردخانه',general:'عمومی'};
const statusLabels:Record<string,string>={draft:'پیش‌نویس',pending_review:'در انتظار بررسی',approved:'تأییدشده',rejected:'ردشده',suspended:'تعلیق‌شده'};
const date=(value?:string)=>value?new Date(value).toLocaleString('fa-IR'):'—';

export default function ServiceProvidersManagement({session,language}:{session:AuthSession;language:Language}){
  const [rows,Rows]=useState<any[]>([]);
  const [status,Status]=useState('pending_review');
  const [query,Query]=useState('');
  const [selected,Selected]=useState<any|null>(null);
  const [decision,Decision]=useState<'approved'|'rejected'|null>(null);
  const [note,Note]=useState('');
  const [loading,Loading]=useState(true);
  const [busy,Busy]=useState(false);
  const [error,ErrorText]=useState('');
  const [notice,Notice]=useState('');
  const tx=(fa:string,en:string)=>language==='fa'?fa:en;
  const load=useCallback(async()=>{
    Loading(true);ErrorText('');
    try{const data=await request('/panel/service-providers?status='+encodeURIComponent(status),session.accessToken);Rows(Array.isArray(data)?data:[]);}
    catch(e){ErrorText(e instanceof Error?e.message:tx('دریافت پرونده‌ها ناموفق بود.','Could not load provider profiles.'));}
    finally{Loading(false);}
  },[session.accessToken,status,language]);
  useEffect(()=>{void load();},[load]);
  const filtered=useMemo(()=>rows.filter(row=>[row.displayName,row.subjectId,row.organizationId,row.serviceTypes?.join(' '),row.providerCategory].join(' ').toLowerCase().includes(query.toLowerCase())),[rows,query]);
  async function review(){
    if(!selected||!decision)return;
    if(decision==='rejected'&&!note.trim()){ErrorText(tx('برای رد پرونده درج توضیح الزامی است.','A note is required to reject a profile.'));return;}
    Busy(true);ErrorText('');Notice('');
    try{
      await request('/panel/service-providers/'+encodeURIComponent(selected._id)+'/review',session.accessToken,{method:'POST',body:JSON.stringify({decision,...(note.trim()?{note:note.trim()}:{})})});
      Notice(decision==='approved'?tx('پرونده سرویس‌دهنده تأیید شد.','Provider profile approved.'):tx('پرونده سرویس‌دهنده رد شد.','Provider profile rejected.'));
      Selected(null);Decision(null);Note('');await load();
    }catch(e){ErrorText(e instanceof Error?e.message:tx('ثبت نتیجه بررسی ناموفق بود.','Review decision failed.'));}
    finally{Busy(false);}
  }
  return <div className="content list-page provider-review-page">
    <div className="crumb">خانه ‹ مدیریت پلتفرم ‹ <b>{tx('سرویس‌دهندگان','Service providers')}</b></div>
    <div className="page-title"><div><small>{tx('احراز صلاحیت و مجوزها','Qualification and credentials')}</small><h1>{tx('مدیریت سرویس‌دهندگان','Service provider review')}</h1><p>{tx('بررسی پروفایل، اطلاعات تخصصی و مدارک ارائه‌دهندگان خدمات دهات.','Review provider profiles, qualifications and supporting documents.')}</p></div><button className="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> {tx('بروزرسانی','Refresh')}</button></div>
    {error&&<div className="iam-alert error">{error}<button onClick={()=>ErrorText('')}><X size={14}/></button></div>}
    {notice&&<div className="iam-alert success">{notice}<button onClick={()=>Notice('')}><X size={14}/></button></div>}
    <section className="card table-card">
      <div className="toolbar">
        <div className="search"><Search size={17}/><input value={query} onChange={e=>Query(e.target.value)} placeholder={tx('جستجوی نام، شناسه یا نوع خدمت','Search name, ID or service type')}/></div>
        <div className="actions"><select value={status} onChange={e=>Status(e.target.value)}><option value="pending_review">در انتظار بررسی</option><option value="approved">تأییدشده</option><option value="rejected">ردشده</option><option value="suspended">تعلیق‌شده</option><option value="draft">پیش‌نویس</option></select></div>
      </div>
      <div className="provider-review-list">
        {loading?<div className="branch-empty">در حال دریافت پرونده‌ها...</div>:!filtered.length?<div className="branch-empty">{tx('پرونده‌ای در این وضعیت پیدا نشد.','No provider profiles found for this status.')}</div>:filtered.map(row=><article className="provider-review-row" key={row._id}>
          <div className="provider-review-avatar">{row.providerKind==='organization'?<Building2 size={21}/>:<User size={21}/>}</div>
          <div className="provider-review-main"><div className="provider-review-title"><strong>{row.displayName}</strong><span className={'badge '+(row.status==='approved'?'good':row.status==='rejected'?'bad':'warn')}>{statusLabels[row.status]||row.status}</span></div>
            <p>{categoryLabels[row.providerCategory]||row.providerCategory||'عمومی'} · {(row.serviceTypes||[]).join('، ')||'بدون نوع خدمت'}</p>
            <small>{row.organizationId?tx('سازمان','Organization')+': '+row.organizationId:tx('پروفایل شخصی','Individual profile')} · {tx('ثبت','Created')}: {date(row.createdAt)} · {tx('ارسال','Submitted')}: {date(row.submittedAt)}</small>
          </div>
          <div className="provider-review-meta"><span><MapPin size={14}/>{row.serviceAreas?.map((a:any)=>[a.provinceCode,a.cityCode].filter(Boolean).join(' / ')||a.zoneCode).filter(Boolean).join('، ')||'—'}</span><span><Clock3 size={14}/>{tx('ظرفیت','Capacity')}: {Number(row.capacity||1).toLocaleString('fa-IR')}</span></div>
          <button className="outline" onClick={()=>Selected(row)}><FileText size={15}/>{tx('بررسی پرونده','Review')}</button>
        </article>)}
      </div>
    </section>
    {selected&&<div className="order-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget){Selected(null);Decision(null);}}}>
      <section className="order-detail-modal provider-review-modal">
        <header className="order-modal-header"><div><small>{tx('پرونده صلاحیت','Qualification file')}</small><h2>{selected.displayName}</h2><p>{categoryLabels[selected.providerCategory]||selected.providerCategory} · {statusLabels[selected.status]||selected.status}</p></div><button className="iam-icon-button" onClick={()=>{Selected(null);Decision(null);}}><X size={18}/></button></header>
        <div className="order-detail-scroll">
          <section className="provider-detail-section"><h3><BadgeCheck size={17}/>{tx('اطلاعات عمومی و تخصصی','Profile and qualification')}</h3><dl><dt>شناسه عضو</dt><dd dir="ltr">{selected.subjectId}</dd><dt>سازمان</dt><dd dir="ltr">{selected.organizationId||'—'}</dd><dt>نوع خدمات</dt><dd>{(selected.serviceTypes||[]).join('، ')||'—'}</dd><dt>مهارت‌ها</dt><dd>{(selected.skills||[]).join('، ')||'—'}</dd><dt>ظرفیت هم‌زمان</dt><dd>{Number(selected.capacity||1).toLocaleString('fa-IR')}</dd><dt>معرفی</dt><dd>{selected.biography||'—'}</dd></dl><pre>{JSON.stringify(selected.qualificationData||{},null,2)}</pre></section>
          <section className="provider-detail-section"><h3><FileText size={17}/>{tx('مدارک و گواهینامه‌ها','Credentials')}</h3>{(selected.credentials||[]).length?(selected.credentials||[]).map((credential:any,index:number)=><article className="provider-credential" key={index}><div><strong>{credential.title}</strong><small>{credential.issuer||'—'} · {credential.credentialNumber||'—'}</small><small>{credential.expiresAt?tx('انقضا: ','Expires: ')+date(credential.expiresAt):tx('بدون تاریخ انقضا','No expiry date')}</small></div><span>{credential.storageKey?'ذخیره‌شده':'فایل ثبت نشده'}</span></article>):<p>{tx('مدرکی برای این پرونده ثبت نشده است.','No credentials attached.')}</p>}</section>
          {selected.reviewNote&&<section className="provider-detail-section"><h3><ShieldAlert size={17}/>{tx('یادداشت بررسی قبلی','Previous review note')}</h3><p>{selected.reviewNote}</p></section>}
          {selected.status==='pending_review'&&<section className="provider-detail-section"><h3>{tx('نتیجه بررسی','Review decision')}</h3><textarea value={note} onChange={e=>Note(e.target.value)} rows={3} placeholder={tx('توضیح برای رد یا یادداشت بررسی (اختیاری برای تأیید)','Review note (required for rejection)')}/><div className="provider-review-actions"><button className="danger" disabled={busy} onClick={()=>Decision('rejected')}>{tx('رد پرونده','Reject')}</button><button className="primary" disabled={busy} onClick={()=>Decision('approved')}>{tx('تأیید صلاحیت','Approve')}</button></div>{decision&&<div className="provider-review-confirm"><p>{decision==='approved'?tx('آیا تأیید صلاحیت این ارائه‌دهنده را ثبت می‌کنید؟','Approve this provider?'):tx('آیا رد این پرونده را ثبت می‌کنید؟','Reject this profile?')}</p><button className="outline" onClick={()=>Decision(null)}>{tx('بازگشت','Back')}</button><button className="primary" disabled={busy} onClick={()=>void review()}>{busy?tx('در حال ثبت...','Saving...'):tx('تأیید نهایی','Confirm decision')}</button></div>}</section>}
        </div>
      </section>
    </div>}
  </div>;
}
