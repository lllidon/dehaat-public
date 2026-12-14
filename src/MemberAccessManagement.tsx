import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, ClipboardCheck, FileText, KeyRound, Plus, RefreshCw, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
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
const qualificationFieldLabels: Record<string,string> = {
  vehicleType:'نوع خودرو', vehicleMake:'برند خودرو', vehicleModel:'مدل خودرو', manufactureYear:'سال ساخت',
  plateNumber:'شماره پلاک', chassisNumber:'شماره شاسی', engineNumber:'شماره موتور', capacityKg:'ظرفیت حمل (کیلوگرم)',
  cargoVolumeM3:'حجم بار (متر مکعب)', refrigerated:'یخچال‌دار', insulated:'عایق‌دار',
  minTemperatureC:'حداقل دما', maxTemperatureC:'حداکثر دما', driverLicenseNumber:'شماره گواهینامه',
  driverLicenseExpiresAt:'اعتبار گواهینامه', producerKind:'نوع تولیدکننده', productCategoryCodes:'دسته‌بندی محصولات',
  sites:'محل‌های تولید', annualCapacity:'ظرفیت سالانه', capacityUnitCode:'واحد ظرفیت', productionMethods:'روش تولید',
  harvestMonths:'ماه‌های برداشت', nationalId:'کد ملی / شناسه ملی', birthDate:'تاریخ تولد', educationLevel:'مقطع تحصیلی',
  fieldOfStudy:'رشته تحصیلی', experienceYears:'سابقه کاری (سال)', specialties:'حوزه صلاحیت',
  professionalLicenseNumber:'شماره پروانه', licenseIssuer:'مرجع صادرکننده', licenseExpiresAt:'اعتبار پروانه',
  serviceProvinceCodes:'استان‌های تحت پوشش', serviceCityCodes:'شهرهای تحت پوشش',
  serviceCategoryCodes:'حوزه‌های خدمات', resumeSummary:'خلاصه رزومه', yearsExperience:'سابقه تخصصی',
  skills:'مهارت‌ها', projects:'پروژه‌ها و سوابق', education:'تحصیلات و دوره‌ها', legalName:'نام رسمی مجموعه',
  organizationType:'نوع شخصیت', registrationNumber:'شماره ثبت', registrationDate:'تاریخ ثبت',
  economicCode:'شناسه اقتصادی', representativeName:'نماینده قانونی', representativeNationalId:'کد ملی نماینده',
  productCodes:'محصولات', annualSupplyCapacity:'ظرفیت تأمین سالانه', branchCount:'تعداد شعب', website:'وب‌سایت',
};
function FileEvidenceIcon() { return <FileText size={14}/>; }
const qualificationDocumentLabels: Record<string,string> = {
  vehicle_card_front:'روی اول کارت خودرو', vehicle_card_back:'روی دوم کارت خودرو',
  driver_license_front:'روی اول گواهینامه', driver_license_back:'روی دوم گواهینامه',
  vehicle_insurance:'بیمه‌نامه خودرو', vehicle_technical_inspection:'معاینه فنی', vehicle_ownership:'مدرک مالکیت خودرو',
  land_ownership:'سند مالکیت زمین', land_lease:'اجاره‌نامه زمین', farm_permit:'مجوز بهره‌برداری',
  site_photo:'تصویر محل تولید', production_certificate:'گواهی تولید',
  national_id_front:'روی اول کارت ملی', national_id_back:'روی دوم کارت ملی',
  education_certificate:'مدرک تحصیلی', professional_license:'پروانه صلاحیت',
  resume:'رزومه کاری', course_certificate:'گواهی دوره تخصصی', work_sample:'نمونه کار یا قرارداد',
  representative_identity:'مدرک هویتی نماینده', company_registration:'آگهی تأسیس یا ثبت',
  latest_gazette:'آخرین روزنامه رسمی', business_license:'مجوز فعالیت',
  tax_certificate:'گواهی مالیاتی', premises_evidence:'مدرک محل فعالیت',
  other_supporting_document:'مدرک پشتیبان',
};
function qualificationValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'بله' : 'خیر';
  if (Array.isArray(value)) return value.map(item => typeof item === 'object' ? JSON.stringify(item) : String(item)).join('، ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return value == null || value === '' ? '—' : String(value);
}

export default function MemberAccessManagement({ session, language }: { session: AuthSession; language: Language }) {
  const [tab, setTab] = useState<Tab>('members');
  const [members, setMembers] = useState<Row[]>([]);
  const [grants, setGrants] = useState<Row[]>([]);
  const [producers, setProducers] = useState<Row[]>([]);
  const [serviceProviders, setServiceProviders] = useState<Row[]>([]);
  const [accountUpgrades, setAccountUpgrades] = useState<Row[]>([]);
  const [businessCodeDrafts, setBusinessCodeDrafts] = useState<Record<string,string>>({});
  const [businessCodeChecks, setBusinessCodeChecks] = useState<Record<string,{available:boolean;code:string}>>({});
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
      if (tab === 'accountUpgrades') {
        const data = await request('/panel/account-upgrade-requests?status=submitted', session.accessToken);
        const rows = Array.isArray(data) ? data : [];
        setAccountUpgrades(rows);
        setBusinessCodeDrafts(previous => {
          const next = { ...previous };
          for (const row of rows) {
            if (row.assignedBusinessCode) next[row._id] = row.assignedBusinessCode;
            else if (!next[row._id]) next[row._id] = row.organization?.requestedBusinessCode || '';
          }
          return next;
        });
      }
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

  async function viewQualificationEvidence(id: string) {
    setError(''); setNotice('');
    const previewWindow = window.open('about:blank', '_blank');
    try {
      const response = await fetch(API_BASE + '/panel/account-upgrade-requests/documents/' + encodeURIComponent(id), {
        headers: { Authorization: 'Bearer ' + session.accessToken },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('دریافت مدرک ناموفق بود یا دسترسی کافی ندارید.');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      if (previewWindow) {
        previewWindow.opener = null;
        previewWindow.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url; link.download = 'dehaat-evidence'; link.click();
      }
      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'مشاهده مدرک ناموفق بود.');
    }
  }

  async function checkBusinessCodeAvailability(id: string) {
    const row = accountUpgrades.find(item => item._id === id);
    const code = String(businessCodeDrafts[id] || '').trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) {
      setError('کد کسب‌وکار باید دقیقاً چهار حرف انگلیسی باشد.');
      return;
    }
    setError(''); setNotice('');
    try {
      const query = new URLSearchParams({ code, ...(row?.organizationId ? { organizationId: String(row.organizationId) } : {}) });
      const result = await request('/panel/account-upgrade-requests/business-code-availability?' + query.toString(), session.accessToken);
      setBusinessCodeChecks(previous => ({ ...previous, [id]: { available: result.available === true, code } }));
      setNotice(result.available === true ? 'کد ' + code + ' آزاد است و می‌تواند به این کسب‌وکار اختصاص یابد.' : 'کد ' + code + ' قبلاً به کسب‌وکار دیگری اختصاص یافته است.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'بررسی یکتایی کد ناموفق بود.');
    }
  }

  async function reviewAccountUpgrade(id: string, decision: 'approved' | 'rejected' | 'changes_requested') {
    const row = accountUpgrades.find(item => item._id === id);
    const reviewNote = decision === 'approved' ? '' : window.prompt(decision === 'changes_requested' ? 'موارد لازم برای اصلاح پرونده را وارد کنید:' : 'دلیل رد درخواست را وارد کنید:');
    if (decision !== 'approved' && !reviewNote?.trim()) return;
    setSaving(true); setError(''); setNotice('');
    try {
      let businessCode: string | undefined;
      if (decision === 'approved' && row?.requestedRoles?.includes('business_owner') && (!row.isAmendment || row.organizationStatus === 'draft')) {
        businessCode = String(row.assignedBusinessCode || businessCodeDrafts[id] || '').trim().toUpperCase();
        if (!/^[A-Z]{4}$/.test(businessCode)) throw new Error('برای تأیید کسب‌وکار، یک کد چهارحرفی انگلیسی وارد کنید.');
        const query = new URLSearchParams({ code: businessCode, ...(row.organizationId ? { organizationId: String(row.organizationId) } : {}) });
        const availability = await request('/panel/account-upgrade-requests/business-code-availability?' + query.toString(), session.accessToken);
        setBusinessCodeChecks(previous => ({ ...previous, [id]: { available: availability.available === true, code: businessCode! } }));
        if (availability.available !== true) throw new Error('کد ' + businessCode + ' قبلاً به کسب‌وکار دیگری اختصاص یافته است. کد دیگری انتخاب کنید.');
      }
      await request('/panel/account-upgrade-requests/' + id + '/review', session.accessToken, {
        method: 'POST',
        body: JSON.stringify({ decision, ...(businessCode ? { businessCode } : {}), ...(reviewNote ? { reviewNote: reviewNote.trim() } : {}) }),
      });
      setNotice(decision === 'approved'
        ? (businessCode ? 'کسب‌وکار با کد ' + businessCode + ' تأیید و دیتابیس اختصاصی آن آماده شد.' : 'درخواست مجوز خدمت تأیید شد؛ دسترسی مربوط فعال شد.')
        : decision === 'changes_requested' ? 'پرونده برای اصلاح به متقاضی بازگردانده شد.' : 'درخواست مجوز رد شد.');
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
    {tab==='accountUpgrades' && <section className="member-card"><header><div><b>پرونده‌های احراز صلاحیت خدمات</b><small>{accountUpgrades.length} پرونده در صف بررسی</small></div><ClipboardCheck size={19}/></header>
      <div className="producer-review-list">{accountUpgrades.map(row=>{
        const role = row.requestedRoles?.[0] || '';
        const details = row.details || {};
        const previousDetails = row.previousVersion?.details || {};
        const detailEntries = Object.entries(details).filter(([key]) => !['siteName','siteProvinceCode','siteCityCode','siteAddress','latitude','longitude','areaHectares'].includes(key));
        const changedKeys = [...new Set([...Object.keys(previousDetails), ...Object.keys(details)])].filter(key => JSON.stringify(previousDetails[key]) !== JSON.stringify(details[key]));
        const sites = Array.isArray(details.sites) ? details.sites : [];
        return <article className="qualification-review-card" key={row._id}>
          <div className="qualification-review-main">
            <div className="qualification-review-heading">
              <b>{row.applicant?.name || 'متقاضی'} · {row.organization?.name || 'پرونده صلاحیت'}</b>
              <span className={'member-status '+row.status}>{row.status === 'submitted' ? 'در انتظار بررسی' : row.status === 'under_review' ? 'در حال بررسی' : row.status === 'approved' ? 'تأیید شده' : row.status === 'changes_requested' ? 'نیازمند اصلاح' : 'رد شده'}</span>
            </div>
            <small>{row.applicant?.phone || 'بدون شماره تماس'} · {row.applicant?.email || 'بدون ایمیل'}</small>
            <small>شناسه عضو: {String(row.memberId)} · خدمت: {role === 'driver' ? 'حمل‌ونقل و ناوگان' : role === 'producer' ? 'تولیدکننده' : role === 'inspector' ? 'نظارت و بازرسی' : role === 'service_provider' ? 'خدمات تخصصی' : 'کسب‌وکار'}</small>
            <small>نسخه {row.version || 1}{row.isAmendment ? ' · درخواست ویرایش' : ' · درخواست اولیه'} · ثبت: {dateLabel(row.submittedAt)}</small>
            <div className="qualification-review-details">
              {detailEntries.map(([key,value])=><div key={key}><small>{qualificationFieldLabels[key] || key}</small><b>{qualificationValue(value)}</b></div>)}
              {sites.map((site:any,index:number)=><div key={'site-'+index}><small>محل تولید {index+1}</small><b>{[site.name,site.provinceCode,site.cityCode,site.areaHectares ? site.areaHectares+' هکتار' : '',site.latitude && site.longitude ? site.latitude+', '+site.longitude : ''].filter(Boolean).join(' · ')}</b></div>)}
            </div>
            {role === 'business_owner' && (!row.isAmendment || row.organizationStatus === 'draft') && <div className="qualification-business-code-admin">
              <label>
                <span>اختصار نهایی کسب‌وکار (۴ حرف انگلیسی)</span>
                <input value={businessCodeDrafts[row._id] ?? row.organization?.requestedBusinessCode ?? ''} maxLength={4} disabled={Boolean(row.assignedBusinessCode)} placeholder="مثلاً EAGL" onChange={event => {
                  const value = event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0,4);
                  setBusinessCodeDrafts(previous => ({ ...previous, [row._id]: value }));
                  setBusinessCodeChecks(previous => { const next = { ...previous }; delete next[row._id]; return next; });
                }}/>
              </label>
              <button type="button" disabled={saving || Boolean(row.assignedBusinessCode)} onClick={() => void checkBusinessCodeAvailability(row._id)}>بررسی یکتایی کد</button>
              {row.assignedBusinessCode && <small className="code-reserved">کد {row.assignedBusinessCode} رزرو شده است · {row.tenantStatus === 'active' ? 'دیتابیس ' + (row.databaseName || ('dehaat_' + row.assignedBusinessCode.toLowerCase())) + ' آماده است.' : row.tenantStatus === 'provisioning' ? 'دیتابیس رزرو شده اما آماده‌سازی آن کامل نشده است؛ پس از رفع خطا، تأیید را مجدداً اجرا کنید.' : 'آماده‌سازی دیتابیس هنوز آغاز نشده است.'}</small>}
              {!row.assignedBusinessCode && row.organization?.requestedBusinessCode && <small>کد پیشنهادی مشتری: {row.organization.requestedBusinessCode}</small>}
              {businessCodeChecks[row._id] && <small className={businessCodeChecks[row._id].available ? 'code-available' : 'code-unavailable'}>{businessCodeChecks[row._id].code}: {businessCodeChecks[row._id].available ? 'آزاد و قابل تخصیص' : 'قبلاً استفاده شده'}</small>}
            </div>}
            {role === 'business_owner' && row.isAmendment && row.organizationStatus !== 'draft' && <div className="qualification-business-code-admin"><span>کد ثابت کسب‌وکار</span>{row.assignedBusinessCode ? <bdi>{row.assignedBusinessCode}</bdi> : <small>این کسب‌وکار از نسخه قدیمی است و شناسه قبلی آن حفظ می‌شود.</small>}<small>کد در ویرایش پرونده تغییر نمی‌کند.</small></div>}
            {row.isAmendment && <div className="qualification-version-diff">
              <b>مقایسه با نسخه قبلی</b>
              {changedKeys.length ? changedKeys.map(key=><div key={key}><small>{qualificationFieldLabels[key] || key}</small><span>{qualificationValue(previousDetails[key])}</span><em>←</em><strong>{qualificationValue(details[key])}</strong></div>) : <small>فیلد ساختاریافته‌ای تغییر نکرده است؛ مدارک یا توضیحات پرونده را بررسی کنید.</small>}
            </div>}
            <p>{row.activityDescription || 'بدون شرح فعالیت'}</p>
            {row.applicantNote && <small>توضیح متقاضی: {row.applicantNote}</small>}
            {row.reviewNote && <small className="qualification-review-note">نظر قبلی مدیریت: {row.reviewNote}</small>}
            <div className="qualification-review-documents">
              <b>مدارک بارگذاری‌شده ({(row.documents||[]).length})</b>
              {(row.documents||[]).map((doc:any)=><button type="button" key={String(doc.fileId)} onClick={()=>void viewQualificationEvidence(String(doc.fileId))} disabled={saving}>
                <FileEvidenceIcon/> <span>{qualificationDocumentLabels[doc.documentType] || doc.documentType} · {doc.fileName}</span><small>{doc.verificationStatus === 'verified' ? 'تأییدشده' : 'در انتظار بررسی'} · {(Number(doc.size||0)/1024).toFixed(0)} KB · SHA-256: {String(doc.sha256||'').slice(0,16)}…</small>
              </button>)}
              {!(row.documents||[]).length&&<small>مدرکی بارگذاری نشده است.</small>}
            </div>
          </div>
          <div className="producer-actions qualification-review-actions">
            <button className="small-success" disabled={saving || row.status!=='submitted'} onClick={()=>reviewAccountUpgrade(row._id,'approved')}><Check size={14}/> تأیید و فعال‌سازی</button>
            <button className="small-warning" disabled={saving || row.status!=='submitted'} onClick={()=>reviewAccountUpgrade(row._id,'changes_requested')}><ClipboardCheck size={14}/> درخواست اصلاح</button>
            <button className="small-danger" disabled={saving || row.status!=='submitted'} onClick={()=>reviewAccountUpgrade(row._id,'rejected')}><X size={14}/> رد پرونده</button>
          </div>
        </article>;
      })}{!accountUpgrades.length&&<p className="member-empty">پرونده جدیدی در انتظار بررسی نیست.</p>}</div>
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
