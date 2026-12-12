import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Download, Eye, Pencil, Plus, RefreshCw, Search, Trash2, Users, X } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type Customer = {
  id: string; firstName: string; lastName: string; mobile: string; email?: string | null;
  organization?: string; province?: string; city?: string; address?: string; postalCode?: string;
  notes?: string; status: 'active' | 'inactive' | 'archived'; createdAt: string; updatedAt: string;
};
type Page = { items: Customer[]; page: number; limit: number; total: number; totalPages: number };
type Editor = { mode: 'create' | 'edit' | 'view' | 'archive'; customer?: Customer } | null;
type Draft = Omit<Partial<Customer>, 'status'> & { status: 'active' | 'inactive' };
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const emptyDraft: Draft = { firstName: '', lastName: '', mobile: '', email: '', organization: '', province: '', city: '', address: '', postalCode: '', notes: '', status: 'active' };
const faStatus: Record<string,string> = { active: 'فعال', inactive: 'غیرفعال', archived: 'بایگانی‌شده' };
const date = (value?: string) => value ? new Date(value).toLocaleDateString('fa-IR') : '—';
const tr = (language: Language, fa: string, en: string) => language === 'fa' ? fa : en;

async function request(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(API_BASE + path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...init.headers } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('، ') : payload?.message || payload?.error || ('HTTP ' + response.status);
    throw new Error(String(message));
  }
  return payload;
}

export default function CustomerManagement({ session, language }: { session: AuthSession; language: Language }) {
  const [page, PageState] = useState<Page>({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 });
  const [query, Query] = useState('');
  const [status, Status] = useState('');
  const [pageNo, PageNo] = useState(1);
  const [reload, Reload] = useState(0);
  const [loading, Loading] = useState(false);
  const [saving, Saving] = useState(false);
  const [error, ErrorText] = useState('');
  const [notice, Notice] = useState('');
  const [editor, Editor] = useState<Editor>(null);
  const [draft, Draft] = useState<Draft>(emptyDraft);
  const isAllowed = session.user.roles?.some(role => ['platform_admin', 'customer_manager'].includes(role)) === true;
  const tx = (fa: string, en: string) => tr(language, fa, en);

  const load = useCallback(async () => {
    if (!isAllowed) return;
    Loading(true); ErrorText('');
    try {
      const params = new URLSearchParams({ page: String(pageNo), limit: '20' });
      if (query.trim()) params.set('search', query.trim());
      if (status) params.set('status', status);
      const result = await request('/panel/customer?' + params.toString(), session.accessToken);
      PageState({ items: Array.isArray(result?.items) ? result.items : [], page: Number(result?.page || pageNo), limit: Number(result?.limit || 20), total: Number(result?.total || 0), totalPages: Number(result?.totalPages || 0) });
    } catch (e) { ErrorText(e instanceof Error ? e.message : tx('دریافت مشتریان ناموفق بود.','Could not load customers.')); }
    finally { Loading(false); }
  }, [isAllowed, pageNo, query, status, session.accessToken, reload]);
  useEffect(() => { void load(); }, [load]);

  const open = (mode: NonNullable<Editor>['mode'], customer?: Customer) => {
    Editor({ mode, customer });
    Draft(customer ? { ...customer, status: customer.status === 'inactive' ? 'inactive' : 'active' } : { ...emptyDraft });
    ErrorText(''); Notice('');
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (!editor) return;
    Saving(true); ErrorText('');
    const body = Object.fromEntries(Object.entries(draft).filter(([, value]) => value !== '' && value !== undefined));
    try {
      if (editor.mode === 'create') await request('/panel/customer', session.accessToken, { method: 'POST', body: JSON.stringify(body) });
      else if (editor.mode === 'edit' && editor.customer) await request('/panel/customer/' + editor.customer.id, session.accessToken, { method: 'PATCH', body: JSON.stringify(body) });
      else if (editor.mode === 'archive' && editor.customer) await request('/panel/customer/' + editor.customer.id, session.accessToken, { method: 'DELETE' });
      Editor(null); Notice(tx(editor.mode === 'archive' ? 'مشتری بایگانی شد.' : 'اطلاعات مشتری ذخیره شد.', editor.mode === 'archive' ? 'Customer archived.' : 'Customer saved.'));
      Reload(x => x + 1);
    } catch (e) { ErrorText(e instanceof Error ? e.message : tx('عملیات انجام نشد.','Operation failed.')); }
    finally { Saving(false); }
  };
  const rows = page.items;
  const exportCsv = () => {
    const columns = ['firstName','lastName','mobile','email','organization','province','city','status','createdAt'];
    const csv = [columns.join(','), ...rows.map(customer => columns.map(key => JSON.stringify(String((customer as any)[key] ?? ''))).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'dehaat-customers.csv'; anchor.click(); URL.revokeObjectURL(url);
  };
  const stats = useMemo(() => ({ active: rows.filter(x => x.status === 'active').length, inactive: rows.filter(x => x.status === 'inactive').length }), [rows]);

  if (!isAllowed) return <div className="content"><section className="card iam-denied"><AlertCircle size={30}/><h2>{tx('دسترسی مجاز نیست','Access denied')}</h2><p>{tx('برای مشاهده اطلاعات مشتریان، نقش مدیر کل یا مدیر مشتریان لازم است.','Platform administrator or customer manager role is required.')}</p></section></div>;

  return <div className="content list-page">
    <div className="crumb">{tx('خانه','Home')} ‹ {tx('مدیریت پلتفرم','Platform management')} ‹ <b>{tx('مشتریان','Customers')}</b></div>
    <div className="page-title"><div><small>{tx('مدیریت و پایش','Management')}</small><h1>{tx('مدیریت مشتریان','Customer management')}</h1><p>{tx('ایجاد، جستجو، ویرایش و بایگانی پروفایل مشتریان بر اساس اطلاعات هسته مرکزی.','Create, search, update and archive customer profiles using Core records.')}</p></div><span className="iam-admin-chip"><Users size={15}/>{tx('اتصال زنده به هسته','Connected to Core')}</span></div>
    <div className="metrics customer-metrics">
      <article className="metric"><div className="metric-head"><span className="metric-icon blue"><Users size={19}/></span><b>{tx('کل مشتریان در این صفحه','Customers on this page')}</b></div><div className="metric-foot"><div><strong>{page.total.toLocaleString('fa-IR')}</strong><small>{tx('نتیجه مطابق فیلترها','Matching records')}</small></div></div></article>
      <article className="metric"><div className="metric-head"><span className="metric-icon green"><Users size={19}/></span><b>{tx('مشتریان فعال این صفحه','Active on this page')}</b></div><div className="metric-foot"><div><strong>{stats.active.toLocaleString('fa-IR')}</strong><small>{tx('وضعیت فعال','Active status')}</small></div></div></article>
      <article className="metric"><div className="metric-head"><span className="metric-icon orange"><Users size={19}/></span><b>{tx('مشتریان غیرفعال این صفحه','Inactive on this page')}</b></div><div className="metric-foot"><div><strong>{stats.inactive.toLocaleString('fa-IR')}</strong><small>{tx('وضعیت غیرفعال','Inactive status')}</small></div></div></article>
    </div>
    <section className="card iam-panel customer-panel">
      <div className="iam-toolbar"><div><b>{tx('فهرست مشتریان','Customer directory')}</b><small>{tx('اطلاعات مستقیماً از API مدیریت مشتریان دریافت می‌شود.','Data is loaded directly from the customer management API.')}</small></div><div className="iam-toolbar-actions">
        <label className="iam-search"><Search size={16}/><input value={query} onChange={e=>{Query(e.target.value);PageNo(1)}} placeholder={tx('نام، موبایل، ایمیل یا شهر','Name, mobile, email or city')}/></label>
        <select className="customer-status-filter" value={status} onChange={e=>{Status(e.target.value);PageNo(1)}}><option value="">{tx('همه وضعیت‌ها','All statuses')}</option><option value="active">{tx('فعال','Active')}</option><option value="inactive">{tx('غیرفعال','Inactive')}</option></select>
        <button className="iam-icon-button" onClick={exportCsv} title={tx('خروجی CSV صفحه جاری','Export current page')}><Download size={17}/></button>
        <button className="iam-icon-button" onClick={()=>Reload(x=>x+1)} title={tx('بازخوانی','Refresh')}><RefreshCw size={17}/></button>
        <button className="primary" onClick={()=>open('create')}><Plus size={16}/>{tx('افزودن مشتری','Add customer')}</button>
      </div></div>
      {error && !editor && <div className="iam-alert error"><AlertCircle size={16}/><span>{error}</span><button onClick={()=>Reload(x=>x+1)}><RefreshCw size={14}/>{tx('تلاش مجدد','Retry')}</button></div>}
      {notice && <div className="iam-alert success">{notice}</div>}
      <div className="iam-table-wrap"><table className="iam-table"><thead><tr><th>{tx('مشتری','Customer')}</th><th>{tx('شماره همراه','Mobile')}</th><th>{tx('ایمیل','Email')}</th><th>{tx('سازمان','Organization')}</th><th>{tx('شهر / استان','City / Province')}</th><th>{tx('عضویت','Joined')}</th><th>{tx('وضعیت','Status')}</th><th>{tx('عملیات','Actions')}</th></tr></thead><tbody>
        {rows.map(customer=><tr key={customer.id}><td><div className="iam-person"><i>{customer.firstName?.slice(0,1)||'؟'}</i><div><b>{customer.firstName} {customer.lastName}</b><small className="ltr">{customer.id}</small></div></div></td><td className="ltr">{customer.mobile}</td><td>{customer.email||'—'}</td><td>{customer.organization||'—'}</td><td>{[customer.city,customer.province].filter(Boolean).join('، ')||'—'}</td><td>{date(customer.createdAt)}</td><td><span className={'iam-state '+(customer.status==='active'?'good':customer.status==='inactive'?'warn':'bad')}>{tx(faStatus[customer.status]||customer.status,customer.status)}</span></td><td><div className="iam-row-actions"><button onClick={()=>open('view',customer)} title={tx('مشاهده','View')}><Eye size={16}/></button><button onClick={()=>open('edit',customer)} title={tx('ویرایش','Edit')}><Pencil size={16}/></button><button className="reject" onClick={()=>open('archive',customer)} title={tx('بایگانی','Archive')}><Trash2 size={16}/></button></div></td></tr>)}
        {!loading && !rows.length && <tr><td colSpan={8}><div className="iam-empty">{tx('مشتری‌ای با این مشخصات یافت نشد.','No customers found.')}</div></td></tr>}
      </tbody></table>{loading&&<div className="iam-loading"><RefreshCw size={17}/>{tx('در حال دریافت اطلاعات...','Loading customers...')}</div>}</div>
      <footer className="table-footer"><span>{tx('نمایش','Showing')} {rows.length ? ((pageNo-1)*20+1).toLocaleString('fa-IR') : '۰'} {tx('تا','to')} {Math.min(pageNo*20,page.total).toLocaleString('fa-IR')} {tx('از','of')} {page.total.toLocaleString('fa-IR')}</span><div><button disabled={pageNo<=1||loading} onClick={()=>PageNo(x=>x-1)}>›</button><b>{pageNo.toLocaleString('fa-IR')} / {Math.max(page.totalPages,1).toLocaleString('fa-IR')}</b><button disabled={pageNo>=page.totalPages||loading} onClick={()=>PageNo(x=>x+1)}>‹</button></div></footer>
    </section>
    <div className="footnote"><ShieldCheckIcon/>{tx('حذف فیزیکی انجام نمی‌شود؛ عملیات حذف از طریق API به‌صورت بایگانی امن ثبت می‌شود.','No hard deletion is performed; the API archives customer records.')}</div>
    {editor&&<div className="iam-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)Editor(null)}}><form className="iam-editor" onSubmit={submit}><header><div><small>{tx('پروفایل مشتری','Customer profile')}</small><h2>{editor.mode==='create'?tx('افزودن مشتری','Add customer'):editor.mode==='edit'?tx('ویرایش مشتری','Edit customer'):editor.mode==='archive'?tx('بایگانی مشتری','Archive customer'):tx('مشاهده اطلاعات مشتری','Customer details')}</h2></div><button type="button" onClick={()=>Editor(null)}><X size={18}/></button></header>
      {editor.mode==='archive'?<p className="iam-help">{tx('پروفایل این مشتری بایگانی می‌شود و از فهرست فعال خارج خواهد شد. اطلاعات به‌صورت فیزیکی حذف نمی‌شود.','This customer profile will be archived and removed from the active list. No data will be physically deleted.')}</p>:<div className="iam-form-grid">
        <label>{tx('نام','First name')}<input required minLength={2} maxLength={80} disabled={editor.mode==='view'} value={draft.firstName||''} onChange={e=>Draft(d=>({...d,firstName:e.target.value}))}/></label>
        <label>{tx('نام خانوادگی','Last name')}<input required minLength={2} maxLength={80} disabled={editor.mode==='view'} value={draft.lastName||''} onChange={e=>Draft(d=>({...d,lastName:e.target.value}))}/></label>
        <label>{tx('شماره همراه','Mobile')}<input required maxLength={20} disabled={editor.mode==='view'} value={draft.mobile||''} onChange={e=>Draft(d=>({...d,mobile:e.target.value}))}/></label>
        <label>{tx('ایمیل','Email')}<input type="email" maxLength={254} disabled={editor.mode==='view'} value={draft.email||''} onChange={e=>Draft(d=>({...d,email:e.target.value}))}/></label>
        <label>{tx('سازمان / مجموعه','Organization')}<input maxLength={160} disabled={editor.mode==='view'} value={draft.organization||''} onChange={e=>Draft(d=>({...d,organization:e.target.value}))}/></label>
        <label>{tx('استان','Province')}<input maxLength={100} disabled={editor.mode==='view'} value={draft.province||''} onChange={e=>Draft(d=>({...d,province:e.target.value}))}/></label>
        <label>{tx('شهر','City')}<input maxLength={100} disabled={editor.mode==='view'} value={draft.city||''} onChange={e=>Draft(d=>({...d,city:e.target.value}))}/></label>
        <label>{tx('کد پستی','Postal code')}<input maxLength={20} disabled={editor.mode==='view'} value={draft.postalCode||''} onChange={e=>Draft(d=>({...d,postalCode:e.target.value}))}/></label>
        <label className="span-two">{tx('نشانی','Address')}<input maxLength={500} disabled={editor.mode==='view'} value={draft.address||''} onChange={e=>Draft(d=>({...d,address:e.target.value}))}/></label>
        <label>{tx('وضعیت حساب','Account status')}<select disabled={editor.mode==='view'} value={draft.status} onChange={e=>Draft(d=>({...d,status:e.target.value as Draft['status']}))}><option value="active">{tx('فعال','Active')}</option><option value="inactive">{tx('غیرفعال','Inactive')}</option></select></label>
        <label className="span-two">{tx('یادداشت داخلی','Internal notes')}<textarea maxLength={1000} disabled={editor.mode==='view'} value={draft.notes||''} onChange={e=>Draft(d=>({...d,notes:e.target.value}))}/></label>
        {editor.customer&&<div className="iam-readonly span-two"><b>{tx('شناسه مشتری','Customer ID')}</b><span className="ltr">{editor.customer.id}</span><small>{tx('ایجاد:','Created:')} {date(editor.customer.createdAt)} · {tx('آخرین بروزرسانی:','Updated:')} {date(editor.customer.updatedAt)}</small></div>}
      </div>}
      {error&&<div className="iam-alert error"><AlertCircle size={15}/><span>{error}</span></div>}
      <footer>{editor.mode==='view'?<button type="button" className="primary" onClick={()=>Editor(null)}>{tx('بستن','Close')}</button>:<><button type="button" className="iam-secondary" onClick={()=>Editor(null)}>{tx('انصراف','Cancel')}</button><button className={editor.mode==='archive'?'iam-revoke':'primary'} disabled={saving}>{saving?tx('در حال ثبت...','Saving...'):editor.mode==='archive'?tx('تأیید بایگانی','Confirm archive'):tx('ذخیره اطلاعات','Save customer')}</button></>}</footer>
    </form></div>}
  </div>;
}

function ShieldCheckIcon(){return <AlertCircle size={14}/>;}
