import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Building2, Check, ChevronLeft, ChevronRight, Eye, FileText, MapPin, RefreshCw, Search, ShieldAlert, X } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type Row = Record<string, any>;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\\/+$/, '');
async function request(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(API_BASE + path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...init.headers } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(Array.isArray(payload?.message) ? payload.message.join('، ') : String(payload?.message || payload?.error || 'HTTP ' + response.status));
  return payload;
}
const statusLabels: Record<string,string> = { draft:'پیش‌نویس', pending_review:'در انتظار بررسی', approved:'تأییدشده', rejected:'ردشده', suspended:'تعلیق‌شده', archived:'بایگانی‌شده' };
const typeLabels: Record<string,string> = { company:'شرکت', sole_proprietor:'کسب‌وکار حقیقی', cooperative:'تعاونی', producer:'تولیدکننده', logistics_provider:'ارائه‌دهنده لجستیک', trade_partner:'شریک تجاری', platform:'سازمان پلتفرم' };
const documentLabels: Record<string,string> = { national_id:'شناسه ملی', registration_notice:'آگهی ثبت', business_license:'مجوز کسب‌وکار', tax_certificate:'گواهی مالیاتی', identity_document:'مدرک هویتی', other:'سایر مدارک' };
const addressLabels: Record<string,string> = { registered:'نشانی ثبتی', headquarters:'دفتر مرکزی', warehouse:'انبار', branch:'شعبه', other:'سایر' };
const date = (value?: string) => value ? new Date(value).toLocaleDateString('fa-IR') : '—';
const statusTone = (value:string) => value === 'approved' ? 'good' : value === 'rejected' || value === 'suspended' ? 'bad' : value === 'pending_review' ? 'warn' : 'neutral';
const locationLabel = (row:Row) => {
  const address = (row.addresses || []).find((item:Row) => item.isPrimary) || (row.addresses || [])[0];
  return address ? [address.city, address.province].filter(Boolean).join('، ') || address.address || '—' : '—';
};

export default function OrganizationManagement({ session, language }: { session: AuthSession; language: Language }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Row | null>(null);
  const [decision, setDecision] = useState<'approved'|'rejected'|'changes_requested'|null>(null);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const tx = (fa:string,en:string) => language === 'fa' ? fa : en;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const suffix = status === 'all' ? '' : '?status=' + encodeURIComponent(status);
      const data = await request('/panel/organizations' + suffix, session.accessToken);
      setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('دریافت سازمان‌ها ناموفق بود.','Could not load organizations.'));
    } finally { setLoading(false); }
  }, [session.accessToken, status, language]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => rows.filter(row => {
    const matchesType = type === 'all' || row.type === type;
    const haystack = [row.name,row.legalName,row.code,row.slug,row.nationalId,row.registrationNumber,row.contact?.contactName,row.contact?.phone,row.contact?.email,locationLabel(row)].join(' ').toLocaleLowerCase();
    return matchesType && haystack.includes(query.trim().toLocaleLowerCase());
  }), [rows,type,query]);
  const pageSize = 10;
  const totalPages = Math.max(1,Math.ceil(filtered.length/pageSize));
  const visible = filtered.slice((page-1)*pageSize,page*pageSize);

  async function review() {
    if (!selected || !decision) return;
    if (decision !== 'approved' && !reason.trim()) { setError(tx('برای رد یا درخواست اصلاح، درج دلیل الزامی است.','A reason is required for rejection or requested changes.')); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const updated = await request('/panel/organizations/' + encodeURIComponent(selected._id) + '/review', session.accessToken, {
        method:'POST', body:JSON.stringify({ decision, ...(reason.trim() ? { reason:reason.trim() } : {}) }),
      });
      setNotice(decision === 'approved' ? tx('سازمان با موفقیت تأیید شد.','Organization approved.') : decision === 'changes_requested' ? tx('پرونده برای اصلاح بازگردانده شد.','Organization returned for changes.') : tx('درخواست سازمان رد شد.','Organization application rejected.'));
      setSelected(updated); setDecision(null); setReason('');
      await load();
      setSelected(null);
    } catch (e) { setError(e instanceof Error ? e.message : tx('ثبت نتیجه بررسی ناموفق بود.','Could not save the review decision.')); }
    finally { setBusy(false); }
  }

  return <div className="content list-page organization-management-page">
    <div className="crumb">{tx('خانه ‹ مدیریت پلتفرم ‹ ','Home ‹ Platform management ‹ ')}<b>{tx('سازمان‌ها و کسب‌وکارها','Organizations & businesses')}</b></div>
    <div className="page-title"><div><small>{tx('مدیریت هویت سازمانی','Organization identity management')}</small><h1>{tx('سازمان‌ها و کسب‌وکارها','Organizations & businesses')}</h1><p>{tx('مشاهده اطلاعات ثبت‌شده، بررسی مدارک و مدیریت وضعیت سازمان‌ها در هسته دهات.','View registered information, review documents and manage organization status in Dehaat Core.')}</p></div><button className="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/>{tx('بروزرسانی','Refresh')}</button></div>
    {error && <div className="iam-alert error">{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}
    {notice && <div className="iam-alert success">{notice}<button onClick={()=>setNotice('')}><X size={14}/></button></div>}
    <section className="card table-card organization-table-card">
      <div className="toolbar organization-toolbar">
        <div className="search"><Search size={17}/><input value={query} onChange={event=>{setQuery(event.target.value);setPage(1);}} placeholder={tx('جستجوی نام، کد، شناسه ملی یا تماس','Search name, code, national ID or contact')}/></div>
        <div className="actions">
          <label className="organization-filter"><span>{tx('وضعیت','Status')}</span><select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option value="all">{tx('همه وضعیت‌ها','All statuses')}</option><option value="pending_review">{tx('در انتظار بررسی','Pending review')}</option><option value="approved">{tx('تأییدشده','Approved')}</option><option value="draft">{tx('پیش‌نویس','Draft')}</option><option value="rejected">{tx('ردشده','Rejected')}</option><option value="suspended">{tx('تعلیق‌شده','Suspended')}</option></select></label>
          <label className="organization-filter"><span>{tx('نوع سازمان','Organization type')}</span><select value={type} onChange={event=>{setType(event.target.value);setPage(1);}}><option value="all">{tx('همه انواع','All types')}</option>{Object.entries(typeLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        </div>
      </div>
      <div className="organization-summary-row"><span>{tx('تعداد سازمان‌ها','Organizations')}: <b>{filtered.length.toLocaleString('fa-IR')}</b></span><span>{tx('دریافت‌شده از هسته مرکزی','Loaded from Core API')}</span></div>
      <div className="table-scroll">
        <table className="organization-table"><thead><tr><th>{tx('سازمان','Organization')}</th><th>{tx('نوع فعالیت','Organization type')}</th><th>{tx('شهر / استان','City / province')}</th><th>{tx('راه ارتباطی','Contact')}</th><th>{tx('تاریخ ثبت','Created')}</th><th>{tx('وضعیت','Status')}</th><th>{tx('عملیات','Actions')}</th></tr></thead>
          <tbody>{visible.map(row=><tr key={row._id}>
            <td><div className="organization-person"><i><Building2 size={17}/></i><div><b>{row.name}</b><small>{row.code || row.slug || String(row._id).slice(-8)}</small></div></div></td>
            <td>{typeLabels[row.type] || row.type || '—'}</td>
            <td>{locationLabel(row)}</td>
            <td>{row.contact?.contactName || '—'}<small className="organization-contact-sub">{row.contact?.phone || row.contact?.email || '—'}</small></td>
            <td>{date(row.createdAt)}</td>
            <td><span className={'badge '+statusTone(row.status)}>{statusLabels[row.status] || row.status}</span></td>
            <td><button className="organization-view-button" onClick={()=>{setSelected(row);setDecision(null);setReason('');}}><Eye size={15}/>{tx('مشاهده','View')}</button></td>
          </tr>)}
          {!loading && !visible.length && <tr><td colSpan={7}><div className="empty">{tx('سازمانی با این مشخصات پیدا نشد.','No organizations match these filters.')}</div></td></tr>}
          {loading && <tr><td colSpan={7}><div className="empty">{tx('در حال دریافت اطلاعات واقعی سازمان‌ها...','Loading organization records...')}</div></td></tr>}
        </tbody></table>
      </div>
      <footer className="table-footer"><span>{tx('نمایش','Showing')} {filtered.length ? ((page-1)*pageSize+1).toLocaleString('fa-IR') : '۰'} {tx('تا','to')} {Math.min(page*pageSize,filtered.length).toLocaleString('fa-IR')} {tx('از','of')} {filtered.length.toLocaleString('fa-IR')} {tx('سازمان','organizations')}</span><div><button disabled={page<=1} onClick={()=>setPage(value=>Math.max(1,value-1))}><ChevronRight size={15}/></button><b>{page.toLocaleString('fa-IR')}</b><button disabled={page>=totalPages} onClick={()=>setPage(value=>Math.min(totalPages,value+1))}><ChevronLeft size={15}/></button></div></footer>
    </section>
    <div className="footnote"><BadgeCheck size={14}/>{tx('این فهرست مستقیماً از API سازمان‌های هسته دریافت می‌شود؛ داده نمایشی در آن استفاده نشده است.','This list is loaded directly from the Core organizations API; no demo records are used.')}</div>

    {selected && <div className="order-modal-backdrop organization-modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget){setSelected(null);setDecision(null);}}}>
      <section className="order-detail-modal organization-detail-modal">
        <header className="order-modal-header"><div><small>{tx('پرونده سازمان','Organization record')}</small><h2>{selected.name}</h2><p>{typeLabels[selected.type] || selected.type} · {statusLabels[selected.status] || selected.status}</p></div><button className="iam-icon-button" onClick={()=>{setSelected(null);setDecision(null);}}><X size={18}/></button></header>
        <div className="order-detail-scroll">
          <section className="organization-detail-section"><h3><Building2 size={17}/>{tx('اطلاعات ثبتی','Registration details')}</h3><dl>
            <dt>{tx('نام رسمی','Legal name')}</dt><dd>{selected.legalName || '—'}</dd>
            <dt>{tx('کد سازمانی','Organization code')}</dt><dd dir="ltr">{selected.code || '—'}</dd>
            <dt>{tx('نامک','Slug')}</dt><dd dir="ltr">{selected.slug || '—'}</dd>
            <dt>{tx('شناسه ملی','National ID')}</dt><dd dir="ltr">{selected.nationalId || '—'}</dd>
            <dt>{tx('شماره ثبت','Registration number')}</dt><dd dir="ltr">{selected.registrationNumber || '—'}</dd>
            <dt>{tx('شناسه اقتصادی','Economic code')}</dt><dd dir="ltr">{selected.economicCode || '—'}</dd>
            <dt>{tx('شناسه مالک','Owner identity')}</dt><dd dir="ltr">{String(selected.ownerUserId || '—')}</dd>
            <dt>{tx('تاریخ ارسال','Submitted')}</dt><dd>{date(selected.submittedAt)}</dd>
            <dt>{tx('تاریخ تأیید','Approved')}</dt><dd>{date(selected.approvedAt)}</dd>
          </dl>{selected.description && <p className="organization-description">{selected.description}</p>}{selected.rejectionReason && <p className="organization-rejection-note">{selected.rejectionReason}</p>}</section>
          <section className="organization-detail-section"><h3><FileText size={17}/>{tx('اطلاعات تماس','Contact information')}</h3><dl><dt>{tx('مسئول تماس','Contact person')}</dt><dd>{selected.contact?.contactName || '—'}</dd><dt>{tx('تلفن','Phone')}</dt><dd dir="ltr">{selected.contact?.phone || '—'}</dd><dt>{tx('ایمیل','Email')}</dt><dd dir="ltr">{selected.contact?.email || '—'}</dd><dt>{tx('وب‌سایت','Website')}</dt><dd dir="ltr">{selected.contact?.website || '—'}</dd></dl></section>
          <section className="organization-detail-section"><h3><MapPin size={17}/>{tx('نشانی‌ها و شعب','Addresses and branches')}</h3>{(selected.addresses || []).length ? selected.addresses.map((address:Row,index:number)=><article className="organization-address-item" key={index}><b>{addressLabels[address.type] || address.type} {address.isPrimary ? '· اصلی' : ''}</b><p>{[address.province,address.city,address.address].filter(Boolean).join('، ') || '—'}</p><small>{address.postalCode ? tx('کد پستی: ','Postal code: ')+address.postalCode+' · ' : ''}{address.latitude != null && address.longitude != null ? Number(address.latitude).toFixed(6)+', '+Number(address.longitude).toFixed(6) : tx('مختصات ثبت نشده','No coordinates')}</small></article>) : <p>نشانی ثبت نشده است.</p>}</section>
          <section className="organization-detail-section"><h3><FileText size={17}/>{tx('مدارک بارگذاری‌شده','Uploaded documents')} ({(selected.documents || []).length})</h3>{(selected.documents || []).length ? (selected.documents || []).map((document:Row,index:number)=><article className="organization-document-item" key={index}><FileText size={16}/><div><b>{documentLabels[document.type] || document.type}</b><small>{document.fileName} · {document.mimeType}</small><small>{document.expiresAt ? tx('اعتبار تا: ','Expires: ')+date(document.expiresAt) : tx('بدون تاریخ انقضا','No expiry date')}</small></div></article>) : <p>{tx('مدرکی بارگذاری نشده است.','No documents uploaded.')}</p>}</section>
          {selected.status === 'pending_review' && <section className="organization-detail-section"><h3><ShieldAlert size={17}/>{tx('بررسی و تصمیم مدیریت','Review decision')}</h3><textarea className="organization-review-reason" value={reason} onChange={event=>setReason(event.target.value)} rows={3} placeholder={tx('دلیل رد یا موارد موردنیاز برای اصلاح (برای تأیید اختیاری)','Reason for rejection or requested changes (optional for approval)')}/><div className="organization-review-actions"><button className="danger" disabled={busy} onClick={()=>setDecision('rejected')}>{tx('رد درخواست','Reject')}</button><button className="outline" disabled={busy} onClick={()=>setDecision('changes_requested')}>{tx('درخواست اصلاح','Request changes')}</button><button className="primary" disabled={busy} onClick={()=>setDecision('approved')}>{tx('تأیید سازمان','Approve')}</button></div>{decision && <div className="organization-review-confirm"><p>{decision==='approved'?tx('سازمان تأیید شود؟','Approve this organization?'):decision==='rejected'?tx('درخواست سازمان رد شود؟','Reject this application?'):tx('پرونده برای اصلاح به متقاضی بازگردانده شود؟','Return this application for changes?')}</p><button className="outline" onClick={()=>setDecision(null)}>{tx('بازگشت','Back')}</button><button className="primary" disabled={busy} onClick={()=>void review()}>{busy?tx('در حال ثبت...','Saving...'):tx('ثبت تصمیم','Confirm decision')}</button></div>}</section>}
        </div>
      </section>
    </div>}
  </div>;
}
