'use client';

import { useState, type FormEvent } from 'react';
import {
  BadgeCheck, Building2, CheckCircle2, ClipboardList, FileCheck2, LoaderCircle,
  RefreshCw, ShieldCheck, Truck, Wheat, XCircle,
} from 'lucide-react';
import { coreRequest, type AccountUpgradeSnapshot, type UpgradeRoleCode } from '@/lib/core-api';

const roleOptions: Array<{ code: UpgradeRoleCode; title: string; description: string; icon: typeof Building2 }> = [
  { code: 'producer', title: 'تولید و عرضه محصولات', description: 'کشاورز، باغدار، دامدار یا واحد تولیدی', icon: Wheat },
  { code: 'business_owner', title: 'مدیریت کسب‌وکار', description: 'فروشگاه، شرکت یا واحد تجاری؛ مدیریت کالا و سفارش‌ها', icon: Building2 },
  { code: 'service_provider', title: 'ارائه خدمات تخصصی', description: 'خدمات فنی، پشتیبانی و خدمات زنجیره تأمین', icon: ShieldCheck },
  { code: 'driver', title: 'حمل‌ونقل و رانندگی', description: 'فعالیت به‌عنوان راننده یا ناوگان حمل کالا', icon: Truck },
  { code: 'inspector', title: 'نظارت و بازرسی', description: 'بازرسی کیفیت و نظارت بر زنجیره تأمین', icon: FileCheck2 },
];

const roleLabels: Record<string, string> = {
  producer: 'تولید و عرضه محصولات',
  business_owner: 'مدیریت کسب‌وکار',
  service_provider: 'ارائه خدمات تخصصی',
  driver: 'حمل‌ونقل و رانندگی',
  inspector: 'نظارت و بازرسی',
};

const statusLabels: Record<string, string> = {
  submitted: 'ارسال‌شده؛ در انتظار بررسی',
  under_review: 'در حال بررسی مدیریت',
  approved: 'تأییدشده',
  rejected: 'ردشده',
};

type RoleRequestState = 'active' | 'pending' | 'approved_scope_pending' | 'rejected' | 'available';

export default function AccountUpgradeCard({
  snapshot,
  onUpdated,
}: {
  snapshot: AccountUpgradeSnapshot | null;
  onUpdated: () => Promise<void>;
}) {
  const [selectedRole, setSelectedRole] = useState<UpgradeRoleCode | null>(null);
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState('sole_proprietor');
  const [nationalId, setNationalId] = useState('');
  const [provinceCode, setProvinceCode] = useState('');
  const [cityCode, setCityCode] = useState('');
  const [address, setAddress] = useState('');
  const [activityDescription, setActivityDescription] = useState('');
  const [applicantNote, setApplicantNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refreshStatus() {
    setRefreshing(true);
    setError('');
    try {
      await onUpdated();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'بروزرسانی وضعیت مجوزها ناموفق بود.');
    } finally {
      setRefreshing(false);
    }
  }

  function getRoleState(code: UpgradeRoleCode): RoleRequestState {
    if (snapshot?.activeRoles.includes(code)) return 'active';
    const latestRequest = snapshot?.requests.find(request => request.requestedRoles.includes(code));
    if (!latestRequest) return 'available';
    if (latestRequest.status === 'submitted' || latestRequest.status === 'under_review') return 'pending';
    if (latestRequest.status === 'approved') return 'approved_scope_pending';
    return 'rejected';
  }

  function stateLabel(state: RoleRequestState) {
    switch (state) {
      case 'active': return 'مجوز فعال';
      case 'pending': return 'در انتظار بررسی';
      case 'approved_scope_pending': return 'تأیید شده؛ در انتظار تکمیل محدوده';
      case 'rejected': return 'رد شده؛ امکان درخواست مجدد';
      default: return 'بدون درخواست';
    }
  }

  function canRequest(state: RoleRequestState) {
    return state === 'available' || state === 'rejected';
  }

  function chooseRole(code: UpgradeRoleCode) {
    const state = getRoleState(code);
    if (!canRequest(state)) return;
    setSelectedRole(current => current === code ? null : code);
    setError('');
    setNotice('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!selectedRole) {
      setError('ابتدا خدمت موردنظر را انتخاب کنید.');
      return;
    }
    setBusy(true);
    try {
      await coreRequest('/customer/account-upgrade', {
        method: 'POST',
        body: JSON.stringify({
          requestedRoles: [selectedRole],
          organizationName: organizationName.trim(),
          ...(selectedRole !== 'producer' ? { organizationType } : {}),
          ...(nationalId.trim() ? { nationalId: nationalId.trim() } : {}),
          ...(provinceCode.trim() ? { provinceCode: provinceCode.trim() } : {}),
          ...(cityCode.trim() ? { cityCode: cityCode.trim() } : {}),
          ...(address.trim() ? { address: address.trim() } : {}),
          activityDescription: activityDescription.trim(),
          ...(applicantNote.trim() ? { applicantNote: applicantNote.trim() } : {}),
        }),
      });
      setNotice('درخواست «' + roleLabels[selectedRole] + '» با موفقیت ثبت شد و برای بررسی مدیریت کل ارسال گردید.');
      setSelectedRole(null);
      setOrganizationName('');
      setNationalId('');
      setProvinceCode('');
      setCityCode('');
      setAddress('');
      setActivityDescription('');
      setApplicantNote('');
      await onUpdated();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت درخواست ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="upgrade-card">
      <header className="upgrade-card-header">
        <span className="upgrade-card-icon"><BadgeCheck size={23}/></span>
        <div>
          <small>خدمات و مجوزهای دهات</small>
          <h2>دریافت دسترسی به خدمات</h2>
          <p>خدمت موردنظر را انتخاب و درخواست مستقل ثبت کنید. هر درخواست جداگانه توسط مدیریت بررسی می‌شود و پس از تأیید، لینک همان بخش در حساب شما فعال خواهد شد.</p>
        </div>
        <button type="button" className="upgrade-refresh-button" onClick={refreshStatus} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'spin' : ''}/>
          {refreshing ? 'در حال بررسی' : 'بروزرسانی وضعیت'}
        </button>
      </header>

      <div className="upgrade-section-title upgrade-services-title">
        <b>انتخاب خدمت</b>
        <small>وضعیت هر مجوز به‌صورت مستقل نمایش داده می‌شود.</small>
      </div>
      <div className="upgrade-role-grid">
        {roleOptions.map(({ code, title, description, icon: Icon }) => {
          const state = getRoleState(code);
          const selected = selectedRole === code;
          const disabled = !canRequest(state);
          return (
            <article className={'upgrade-role-option upgrade-service-option ' + (selected ? 'selected' : '') + (disabled ? ' disabled' : '')} key={code}>
              <span className="upgrade-role-check"><Icon size={20}/></span>
              <span className="upgrade-role-copy">
                <b>{title}</b>
                <small>{description}</small>
                <span className={'upgrade-service-state ' + state}>{stateLabel(state)}</span>
              </span>
              <button type="button" className="upgrade-service-select" disabled={disabled} onClick={() => chooseRole(code)}>
                {selected ? 'انتخاب شد' : state === 'rejected' ? 'درخواست مجدد' : state === 'active' ? 'فعال' : state === 'pending' || state === 'approved_scope_pending' ? 'در حال بررسی' : 'درخواست مجوز'}
              </button>
            </article>
          );
        })}
      </div>

      {selectedRole && (
        <form className="upgrade-form" onSubmit={submit}>
          <div className="upgrade-section-title">
            <b>ثبت درخواست: {roleLabels[selectedRole]}</b>
            <small>اطلاعات فعالیت برای بررسی مدیریت</small>
          </div>
          <div className="upgrade-form-grid">
            <label className="wide">
              <span>نام مجموعه یا عنوان فعالیت</span>
              <input value={organizationName} onChange={event => setOrganizationName(event.target.value)} minLength={2} maxLength={160} required placeholder="نام کسب‌وکار، مزرعه یا فعالیت شما"/>
            </label>
            {selectedRole !== 'producer' && (
              <label>
                <span>نوع شخصیت حقوقی</span>
                <select value={organizationType} onChange={event => setOrganizationType(event.target.value)}>
                  <option value="sole_proprietor">شخص حقیقی / کسب‌وکار انفرادی</option>
                  <option value="company">شرکت</option>
                  <option value="cooperative">تعاونی</option>
                </select>
              </label>
            )}
            <label>
              <span>شناسه ملی (اختیاری)</span>
              <input value={nationalId} onChange={event => setNationalId(event.target.value)} maxLength={32} placeholder="شناسه ملی یا کد مرتبط"/>
            </label>
            <label>
              <span>کد استان (اختیاری)</span>
              <input value={provinceCode} onChange={event => setProvinceCode(event.target.value)} maxLength={10}/>
            </label>
            <label>
              <span>کد شهر (اختیاری)</span>
              <input value={cityCode} onChange={event => setCityCode(event.target.value)} maxLength={10}/>
            </label>
            <label className="wide">
              <span>نشانی محل فعالیت (اختیاری)</span>
              <input value={address} onChange={event => setAddress(event.target.value)} maxLength={500}/>
            </label>
            <label className="wide">
              <span>شرح فعالیت و زمینه همکاری</span>
              <textarea value={activityDescription} onChange={event => setActivityDescription(event.target.value)} minLength={10} maxLength={4000} required rows={4} placeholder="نوع فعالیت، ظرفیت، خدمات یا محصولات قابل ارائه را توضیح دهید."/>
            </label>
            <label className="wide">
              <span>توضیحات تکمیلی (اختیاری)</span>
              <textarea value={applicantNote} onChange={event => setApplicantNote(event.target.value)} maxLength={2000} rows={2}/>
            </label>
          </div>
          <div className="upgrade-form-footer">
            <p><ShieldCheck size={15}/> ثبت درخواست به‌تنهایی دسترسی ایجاد نمی‌کند. لینک خدمت پس از تأیید و فعال‌شدن مجوز نمایش داده می‌شود.</p>
            <button type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="spin" size={17}/> : <FileCheck2 size={17}/>}
              {busy ? 'در حال ثبت...' : 'ارسال درخواست'}
            </button>
          </div>
        </form>
      )}

      {error && <div className="upgrade-alert error"><XCircle size={16}/>{error}</div>}
      {notice && <div className="upgrade-alert success"><CheckCircle2 size={16}/>{notice}</div>}

      {!!snapshot?.requests.length && (
        <div className="upgrade-request-history">
          <div className="upgrade-section-title"><b>سوابق درخواست‌ها</b><small>{snapshot.requests.length} درخواست اخیر</small></div>
          {snapshot.requests.map(request => (
            <article className="upgrade-history-row" key={request._id}>
              <div>
                <b>{request.organization?.name || 'درخواست مجوز'}</b>
                <small>{request.requestedRoles.map(role => roleLabels[role] || role).join('، ')}</small>
                {request.reviewNote && <small className="upgrade-review-note">توضیح مدیریت: {request.reviewNote}</small>}
              </div>
              <span className={'upgrade-status ' + request.status}>
                {request.status === 'approved' ? <CheckCircle2 size={14}/> : request.status === 'rejected' ? <XCircle size={14}/> : <ClipboardList size={14}/>}
                {statusLabels[request.status] || request.status}
              </span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
