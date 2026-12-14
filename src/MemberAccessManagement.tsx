import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, ClipboardCheck, KeyRound, Plus, RefreshCw, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type Tab = 'members' | 'grants' | 'producers' | 'serviceProviders' | 'accountUpgrades';
type Row = Record<string, any>;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3124/api').replace(/\/+$/, '');
async function request(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(API_BASE + path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...init.headers } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const message = payload?.message ?? 'عملیات ناموفق بود.'; throw new Error(Array.isArray(message) ? message.join('، ') : String(message)); }
  return payload;
}
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString('fa-IR') : '—';

export default function MemberAccessManagement({ session, language }: { session: AuthSession; language: Language }) {
  const [tab, setTab] = useState<Tab>('members');
  const [members, setMembers] = useState<Row[]>([]);
  const [grants, setGrants] = useState<Row[]>([]);
  const [producers, setProducers] = useState<Row[]>([]);
  const [serviceProviders, setServiceProviders] = useState<Row[]>([]);
  const [accountUpgrades, setAccountUpgrades] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [member, setMember] = useState({ name: '', email: '', phone: '', username: '', password: '', status: 'pending' });
  const [grant, setGrant] = useState({ subjectId: '', organizationId: '', capability: 'catalog.product.create', scopeType: 'organization', scopeId: '', reason: '', validUntil: '' });

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (tab === 'members') { const data = await request('/panel/members', session.accessToken); setMembers(Array.isArray(data) ? data : []); }
      if (tab === 'grants') { const data = await request('/panel/capability-grants', session.accessToken); setGrants(Array.isArray(data) ? data : []); }
      if (tab === 'producers') { const data = await request('/panel/producers?status=pending_review', session.accessToken); setProducers(Array.isArray(data) ? data : []); }
      if (tab === 'serviceProviders') { const data = await request('/panel/service-providers?status=pending_review', session.accessToken); setServiceProviders(Array.isArray(data) ? data : []); }
      if (tab === 'accountUpgrades') { const data = await request('/panel/account-upgrade-requests?status=submitted', session.accessToken); setAccountUpgrades(Array.isArray(data) ? data : []); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'دریافت اطلاعات ناموفق بود.'); }
    finally { setLoading(false); }
  }, [tab, session.accessToken]);
  useEffect(() => { void load(); }, [load]);

  async function createMember(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await request('/panel/members', session.accessToken, { method: 'POST', body: JSON.stringify({ ...member, ...(member.email ? {} : { email: undefined }), ...(member.phone ? {} : { phone: undefined }), ...(member.username ? {} : { username: undefined }) }) });
      setMember({ name: '', email: '', phone: '', username: '', password: '', status: 'pending' });
      setNotice('حساب عضو ایجاد شد. برای ورود، پس از احراز هویت وضعیت آن را فعال کنید.'); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ایجاد حساب ناموفق بود.'); }
    finally { setSaving(false); }
  }
  async function changeMemberStatus(id: string, status: string) {
    setSaving(true); setError(''); setNotice('');
    try { await request('/panel/members/' + id, session.accessToken, { method: 'PATCH', body: JSON.stringify({ status }) }); setNotice('وضعیت حساب و اعتبار نشست‌های قبلی به‌روزرسانی شد.'); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تغییر وضعیت ناموفق بود.'); }
    finally { setSaving(false); }
  }
  async function revokeSessions(id: string) {
    setSaving(true); setError(''); setNotice('');
    try { await request('/panel/members/' + id + '/revoke-sessions', session.accessToken, { method: 'POST', body: '{}' }); setNotice('تمام نشست‌های قبلی عضو باطل شد؛ وضعیت حساب حفظ شد.'); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'ابطال نشست‌ها ناموفق بود.'); }
    finally { setSaving(false); }
  }
  async function createGrant(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await request('/panel/capability-grants', session.accessToken, { method: 'POST', body: JSON.stringify({
        subjectId: grant.subjectId.trim(), ...(grant.organizationId.trim() ? { organizationId: grant.organizationId.trim() } : {}),
        capability: grant.capability.trim(), scopeType: grant.scopeType, ...(grant.scopeId.trim() ? { scopeId: grant.scopeId.trim() } : {}),
        ...(grant.reason.trim() ? { reason: grant.reason.trim() } : {}), ...(grant.validUntil ? { validUntil: new Date(grant.validUntil).toISOString() } : {}),
      }) });
      setNotice('مجوز جدید ثبت شد. کنترل نهایی آن در API سرویس مالک انجام می‌شود.'); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ثبت مجوز ناموفق بود.'); }
    finally { setSaving(false); }
  }
  async function revokeGrant(id: string) {
    setSaving(true); setError(''); setNotice('');
    try { await request('/panel/capability-grants/' + id + '/revoke', session.accessToken, { method: 'POST', body: '{}' }); setNotice('مجوز لغو شد.'); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'لغو مجوز ناموفق بود.'); }
    finally { setSaving(false); }
  }
  async function reviewServiceProvider(id: string, decision: 'approved' | 'rejected') {
    const note = decision === 'rejected' ? window.prompt('دلیل رد یا اصلاح موردنیاز را وارد کنید:') : '';
    if (decision === 'rejected' && !note?.trim()) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await request('/panel/service-providers/' + id + '/review', session.accessToken, { method: 'POST', body: JSON.stringify({ decision, ...(note ? { note } : {}) }) });
      setNotice(decision === 'approved' ? 'صلاحیت ارائه‌دهنده خدمت تأیید شد.' : 'پرونده ارائه‌دهنده خدمت برای اصلاح رد شد.'); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'بررسی ارائه‌دهنده خدمت ناموفق بود.'); }
    finally { setSaving(false); }
  }
  async function reviewProducer(id: string, decision: 'approved' | 'rejected') {
    const note = decision === 'rejected' ? window.prompt('دلیل رد یا اصلاح موردنیاز را وارد کنید:') : '';
    if (decision === 'rejected' && !note?.trim()) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await request('/panel/producers/' + id + '/review', session.accessToken, { method: 'POST', body: JSON.stringify({ decision, ...(note ? { note } : {}) }) });
      setNotice(decision === 'approved' ? 'پروفایل تولیدکننده تأیید شد.' : 'پروفایل برای اصلاح رد شد.'); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'بررسی پروفایل ناموفق بود.'); }
    finally { setSaving(false); }
  }

  async function reviewAccountUpgrade(id: string, decision: 'approved' | 'rejected') {
    const reviewNote = decision === 'rejected' ? window.prompt('دلیل رد درخواست را وارد کنید:') : '';
    if (decision === 'rejected' && !reviewNote?.trim()) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await request('/panel/account-upgrade-requests/' + id + '/review', session.accessToken, {
        method: 'POST',
        body: JSON.stringify({ decision, ...(reviewNote ? { reviewNote: reviewNote.trim() } : {}) }),
      });
      setNotice(decision === 'approved'
        ? 'درخواست مجوز خدمت تأیید شد؛ دسترسی مربوط فعال و لینک همان بخش در حساب مشتری نمایش داده می‌شود.'
        : 'درخواست ارتقای حساب رد شد.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'بررسی درخواست ارتقا ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: Tab; label: string; Icon: any }[] = [
    { id: 'members', label: 'حساب اعضا', Icon: Users },
    { id: 'grants', label: 'مجوزهای پلتفرمی', Icon: KeyRound },
    { id: 'producers', label: 'بررسی تولیدکنندگان', Icon: ShieldCheck },
    { id: 'serviceProviders', label: 'بررسی سرویس‌دهندگان', Icon: ShieldCheck },
    { id: 'accountUpgrades', label: 'درخواست مجوز خدمات', Icon: ClipboardCheck },
  ];
  return <div className="content member-access-page">
    <div className="page-title"><div><small>مدیریت هویت و صلاحیت</small><h1>اعضای اکوسیستم و مجوزها</h1><p>حساب مرکزی، عضویت سازمانی و قابلیت‌های مستقل هر عضو را مدیریت کنید.</p></div><button className="outline" onClick={load} disabled={loading}><RefreshCw size={16}/> بروزرسانی</button></div>
    <div className="member-tabs">{tabs.map(item=><button key={item.id} className={tab===item.id?'active':''} onClick={()=>setTab(item.id)}><item.Icon size={17}/>{item.label}</button>)}</div>
    {error && <div className="member-alert error">{error}</div>}{notice && <div className="member-alert success">{notice}</div>}
    {tab==='members' && <>
      <section className="member-card"><header><div><b>ایجاد حساب مرکزی عضو</b><small>حساب‌های اعضا مستقل از کاربران مدیر پنل هستند.</small></div><UserPlus size={19}/></header>
        <form className="member-form" onSubmit={createMember}>
          <label>نام و نام خانوادگی<input required minLength={2} value={member.name} onChange={e=>setMember({...member,name:e.target.value})}/></label>
          <label>ایمیل<input type="email" value={member.email} onChange={e=>setMember({...member,email:e.target.value})}/></label>
          <label>شماره همراه<input value={member.phone} onChange={e=>setMember({...member,phone:e.target.value})}/></label>
          <label>نام کاربری<input value={member.username} onChange={e=>setMember({...member,username:e.target.value})}/></label>
          <label>رمز اولیه<input type="password" minLength={12} required value={member.password} onChange={e=>setMember({...member,password:e.target.value})}/></label>
          <label>وضعیت اولیه<select value={member.status} onChange={e=>setMember({...member,status:e.target.value})}><option value="pending">در انتظار احراز هویت</option><option value="active">فعال (پس از احراز هویت)</option></select></label>
          <button className="primary" disabled={saving}><Plus size={16}/> ایجاد حساب</button>
        </form>
      </section>
      <section className="member-card"><header><div><b>حساب‌های اعضا</b><small>{members.length} حساب</small></div></header>
        <div className="member-table-wrap"><table className="member-table"><thead><tr><th>عضو</th><th>راه ارتباطی</th><th>وضعیت</th><th>آخرین ورود</th><th>عملیات</th></tr></thead><tbody>
          {members.map(row=><tr key={row._id}><td><b>{row.name}</b><small>{row.username || row._id}</small></td><td>{row.email || '—'}<small>{row.phone || ''}</small></td><td><span className={'member-status '+row.status}>{row.status}</span></td><td>{dateLabel(row.lastLoginAt)}</td><td className="member-actions">{row.status==='active'?<button className="small-danger" disabled={saving} onClick={()=>changeMemberStatus(row._id,'suspended')}>تعلیق</button>:<button className="small-success" disabled={saving} onClick={()=>changeMemberStatus(row._id,'active')}>فعال‌سازی</button>}<button className="small-neutral" disabled={saving} onClick={()=>revokeSessions(row._id)}>ابطال نشست‌ها</button></td></tr>)}
          {!members.length && <tr><td colSpan={5}>حسابی ثبت نشده است.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
    {tab==='grants' && <>
      <section className="member-card"><header><div><b>اعطای قابلیت</b><small>مجوزها باید به عضو و در صورت لزوم به سازمان مشخص متصل شوند.</small></div><KeyRound size={19}/></header>
        <form className="member-form" onSubmit={createGrant}>
          <label>شناسه عضو<input required value={grant.subjectId} onChange={e=>setGrant({...grant,subjectId:e.target.value})} placeholder="شناسه ۲۴ کاراکتری"/></label>
          <label>شناسه سازمان (برای مجوز سازمانی)<input value={grant.organizationId} onChange={e=>setGrant({...grant,organizationId:e.target.value})}/></label>
          <label>Capability<input required value={grant.capability} onChange={e=>setGrant({...grant,capability:e.target.value})}/></label>
          <label>دامنه مجوز<select value={grant.scopeType} onChange={e=>setGrant({...grant,scopeType:e.target.value})}><option value="organization">سازمانی</option><option value="global">سراسری</option><option value="resource">منبع مشخص</option></select></label>
          <label>شناسه منبع<input value={grant.scopeId} onChange={e=>setGrant({...grant,scopeId:e.target.value})}/></label>
          <label>اعتبار تا<input type="date" value={grant.validUntil} onChange={e=>setGrant({...grant,validUntil:e.target.value})}/></label>
          <label className="wide">دلیل اعطای مجوز<input value={grant.reason} onChange={e=>setGrant({...grant,reason:e.target.value})}/></label>
          <button className="primary" disabled={saving}><Plus size={16}/> ثبت مجوز</button>
        </form>
      </section>
      <section className="member-card"><header><div><b>مجوزهای ثبت‌شده</b><small>{grants.length} مجوز</small></div></header>
        <div className="member-table-wrap"><table className="member-table"><thead><tr><th>عضو / سازمان</th><th>قابلیت</th><th>دامنه</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>
          {grants.map(row=><tr key={row._id}><td>{String(row.subjectId)}<small>{String(row.organizationId || 'سراسری')}</small></td><td><b>{row.capability}</b></td><td>{row.scopeType}{row.scopeId ? ' · '+row.scopeId : ''}</td><td><span className={'member-status '+row.status}>{row.status}</span></td><td>{row.status==='active'&&<button className="small-danger" disabled={saving} onClick={()=>revokeGrant(row._id)}>لغو مجوز</button>}</td></tr>)}
          {!grants.length && <tr><td colSpan={5}>مجوزی ثبت نشده است.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
    {tab==='accountUpgrades' && <section className="member-card"><header><div><b>درخواست‌های مجوز خدمات</b><small>{accountUpgrades.length} درخواست در انتظار بررسی</small></div><ClipboardCheck size={19}/></header>
      <div className="producer-review-list">{accountUpgrades.map(row=><article key={row._id}>
        <div>
          <b>{row.applicant?.name || 'متقاضی'} · {row.organization?.name || 'سازمان جدید'}</b>
          <small>{row.applicant?.phone || 'بدون شماره تماس'} · {row.applicant?.email || 'بدون ایمیل'}</small>
          <small>شناسه عضو: {String(row.memberId)} · نوع سازمان: {row.organization?.type || '—'}</small>
          <p>نقش‌های درخواستی: {(row.requestedRoles || []).map((code: string) => code === 'producer' ? 'تولیدکننده' : code === 'business_owner' ? 'مالک کسب‌وکار' : code === 'service_provider' ? 'ارائه‌دهنده خدمات' : code === 'driver' ? 'راننده' : code === 'inspector' ? 'ناظر و بازرس' : code).join('، ')}</p>
          <small>{row.activityDescription || 'بدون شرح فعالیت'}</small>
          {row.applicantNote && <small>توضیح متقاضی: {row.applicantNote}</small>}
          {row.organization?.provinceCode && <small>محدوده: {row.organization.provinceCode}{row.organization.cityCode ? ' / ' + row.organization.cityCode : ''}</small>}
        </div>
        <div className="producer-actions">
          <button className="small-success" disabled={saving} onClick={()=>reviewAccountUpgrade(row._id,'approved')}><Check size={14}/> تأیید و فعال‌سازی</button>
          <button className="small-danger" disabled={saving} onClick={()=>reviewAccountUpgrade(row._id,'rejected')}><X size={14}/> رد درخواست</button>
        </div>
      </article>)}{!accountUpgrades.length&&<p className="member-empty">درخواست جدیدی در انتظار بررسی نیست.</p>}</div>
    </section>}
    {tab==='serviceProviders' && <section className="member-card"><header><div><b>صف بررسی ارائه‌دهندگان خدمات</b><small>{serviceProviders.length} پرونده در انتظار بررسی</small></div></header>
      <div className="producer-review-list">{serviceProviders.map(row=><article key={row._id}><div><b>{row.displayName} · {row.providerKind==='person'?'شخص':'سازمان'}</b><small>عضو مرکزی: {row.subjectId}{row.organizationId ? ' · سازمان: '+row.organizationId : ''}</small><p>خدمات: {(row.serviceTypes||[]).join('، ')}</p><small>مهارت‌ها: {(row.skills||[]).join('، ') || 'ثبت نشده'}</small></div><div className="producer-actions"><button className="small-success" disabled={saving} onClick={()=>reviewServiceProvider(row._id,'approved')}><Check size={14}/> تأیید</button><button className="small-danger" disabled={saving} onClick={()=>reviewServiceProvider(row._id,'rejected')}><X size={14}/> رد / اصلاح</button></div></article>)}{!serviceProviders.length&&<p className="member-empty">پرونده‌ای در انتظار بررسی نیست.</p>}</div>
    </section>}
    {tab==='producers' && <section className="member-card"><header><div><b>صف بررسی تولیدکنندگان</b><small>{producers.length} پرونده در انتظار بررسی</small></div></header>
      <div className="producer-review-list">{producers.map(row=><article key={row._id}><div><b>{row.producerKind}</b><small>سازمان: {String(row.organizationId)}</small><p>{(row.productCategoryCodes||[]).join('، ') || 'دسته محصول ثبت نشده'}</p><small>{row.description || 'بدون توضیحات'}</small></div><div className="producer-actions"><button className="small-success" disabled={saving} onClick={()=>reviewProducer(row._id,'approved')}><Check size={14}/> تأیید</button><button className="small-danger" disabled={saving} onClick={()=>reviewProducer(row._id,'rejected')}><X size={14}/> رد / اصلاح</button></div></article>)}{!producers.length&&<p className="member-empty">پرونده‌ای در انتظار بررسی نیست.</p>}</div>
    </section>}
    {loading && <div className="member-loading">در حال دریافت اطلاعات...</div>}
    <div className="member-footnote">تصمیم‌های مجوزی در API سرویس مالک نیز بررسی می‌شوند؛ مخفی‌کردن عملیات در رابط کاربری جایگزین کنترل سمت سرور نیست.</div>
  </div>;
}
