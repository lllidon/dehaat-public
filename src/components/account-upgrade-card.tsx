'use client';

import { useState, type FormEvent } from 'react';
import {
  BadgeCheck, Building2, CheckCircle2, ClipboardList, FileCheck2, LoaderCircle,
  ShieldCheck, Truck, Wheat, XCircle,
} from 'lucide-react';
import { coreRequest, type AccountUpgradeSnapshot, type UpgradeRoleCode } from '@/lib/core-api';

const roleOptions: Array<{ code: UpgradeRoleCode; title: string; description: string; icon: typeof Building2 }> = [
  { code: 'producer', title: 'تولیدکننده', description: 'کشاورز، باغدار، دامدار یا واحد تولیدی', icon: Wheat },
  { code: 'business_owner', title: 'مالک کسب‌وکار', description: 'فروشگاه، شرکت یا واحد تجاری', icon: Building2 },
  { code: 'service_provider', title: 'ارائه‌دهنده خدمات', description: 'خدمات تخصصی و پشتیبانی زنجیره تأمین', icon: ShieldCheck },
  { code: 'driver', title: 'راننده و حمل‌ونقل', description: 'حمل کالا و خدمات لجستیکی', icon: Truck },
  { code: 'inspector', title: 'ناظر و بازرس', description: 'نظارت، ارزیابی و کنترل کیفیت', icon: FileCheck2 },
];

const roleLabels: Record<string, string> = {
  producer: 'تولیدکننده',
  business_owner: 'مالک کسب‌وکار',
  service_provider: 'ارائه‌دهنده خدمات',
  driver: 'راننده',
  inspector: 'ناظر و بازرس',
};

const statusLabels: Record<string, string> = {
  submitted: 'ثبت‌شده و در انتظار بررسی',
  under_review: 'در حال بررسی مدیریت',
  approved: 'تأییدشده',
  rejected: 'ردشده',
};

export default function AccountUpgradeCard({
  snapshot,
  onUpdated,
}: {
  snapshot: AccountUpgradeSnapshot | null;
  onUpdated: () => Promise<void>;
}) {
  const [roles, setRoles] = useState<UpgradeRoleCode[]>([]);
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState('sole_proprietor');
  const [nationalId, setNationalId] = useState('');
  const [provinceCode, setProvinceCode] = useState('');
  const [cityCode, setCityCode] = useState('');
  const [address, setAddress] = useState('');
  const [activityDescription, setActivityDescription] = useState('');
  const [applicantNote, setApplicantNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const latest = snapshot?.latestRequest ?? null;
  const isPending = latest?.status === 'submitted' || latest?.status === 'under_review';

  function toggleRole(code: UpgradeRoleCode) {
    if (snapshot?.activeRoles.includes(code)) return;
    setRoles(current => current.includes(code) ? current.filter(item => item !== code) : [...current, code]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!roles.length) {
      setError('حداقل یک زمینه همکاری را انتخاب کنید.');
      return;
    }
    setBusy(true);
    try {
      await coreRequest('/customer/account-upgrade', {
        method: 'POST',
        body: JSON.stringify({
          requestedRoles: roles,
          organizationName: organizationName.trim(),
          ...(!roles.includes('producer') ? { organizationType } : {}),
          ...(nationalId.trim() ? { nationalId: nationalId.trim() } : {}),
          ...(provinceCode.trim() ? { provinceCode: provinceCode.trim() } : {}),
          ...(cityCode.trim() ? { cityCode: cityCode.trim() } : {}),
          ...(address.trim() ? { address: address.trim() } : {}),
          activityDescription: activityDescription.trim(),
          ...(applicantNote.trim() ? { applicantNote: applicantNote.trim() } : {}),
        }),
      });
      setNotice('درخواست ارتقای حساب با موفقیت ثبت شد و برای بررسی مدیریت کل ارسال گردید.');
      setRoles([]);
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
          <small>همکاری حرفه‌ای با دهات</small>
          <h2>ارتقای حساب کاربری</h2>
          <p>با یک درخواست، زمینه همکاری خود را مشخص کنید. فعال‌سازی دسترسی‌ها فقط پس از تأیید مدیریت کل انجام می‌شود.</p>
        </div>
      </header>

      {latest && (
        <div className="upgrade-current-request">
          <div className="upgrade-request-heading">
            <div>
              <small>آخرین درخواست شما</small>
              <strong>{latest.organization?.name || 'درخواست ارتقای حساب'}</strong>
            </div>
            <span className={'upgrade-status ' + latest.status}>
              {latest.status === 'approved' ? <CheckCircle2 size={14}/> : latest.status === 'rejected' ? <XCircle size={14}/> : <ClipboardList size={14}/>}
              {statusLabels[latest.status] || latest.status}
            </span>
          </div>
          <div className="upgrade-role-tags">
            {latest.requestedRoles.map(role => <span key={role}>{roleLabels[role] || role}</span>)}
          </div>
          {latest.reviewNote && <p className="upgrade-review-note">توضیح مدیریت: {latest.reviewNote}</p>}
          {latest.status === 'approved' && (
            <p className="upgrade-approved-note"><CheckCircle2 size={15}/> دسترسی فضای کاری دهات برای حساب شما فعال شده است.</p>
          )}
        </div>
      )}

      {isPending ? (
        <div className="upgrade-pending-message">
          <LoaderCircle size={18}/>
          درخواست شما در صف بررسی مدیریت کل است. پس از تأیید، گزینه ورود به پنل دهات در همین حساب نمایش داده می‌شود.
        </div>
      ) : (
        <form className="upgrade-form" onSubmit={submit}>
          <div className="upgrade-section-title">
            <b>زمینه همکاری موردنظر</b>
            <small>امکان انتخاب چند مورد وجود دارد.</small>
          </div>
          <div className="upgrade-role-grid">
            {roleOptions.map(({ code, title, description, icon: Icon }) => {
              const active = snapshot?.activeRoles.includes(code) ?? false;
              return <label className={'upgrade-role-option ' + (roles.includes(code) || active ? 'selected' : '')} key={code}>
                <input type="checkbox" checked={roles.includes(code) || active} disabled={active} onChange={() => toggleRole(code)}/>
                <span className="upgrade-role-check"><Icon size={20}/></span>
                <span className="upgrade-role-copy"><b>{title}</b><small>{active ? 'این دسترسی قبلاً تأیید و فعال شده است.' : description}</small></span>
              </label>;
            })}
          </div>

          <div className="upgrade-section-title"><b>اطلاعات مجموعه یا فعالیت</b></div>
          <div className="upgrade-form-grid">
            <label className="wide">
              <span>نام مجموعه یا عنوان فعالیت</span>
              <input value={organizationName} onChange={event => setOrganizationName(event.target.value)} minLength={2} maxLength={160} required placeholder="نام کسب‌وکار، مزرعه یا فعالیت شما"/>
            </label>
            {!roles.includes('producer') && (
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

          {error && <div className="upgrade-alert error"><XCircle size={16}/>{error}</div>}
          {notice && <div className="upgrade-alert success"><CheckCircle2 size={16}/>{notice}</div>}
          <div className="upgrade-form-footer">
            <p><ShieldCheck size={15}/> ثبت درخواست به‌تنهایی دسترسی حرفه‌ای ایجاد نمی‌کند؛ همه دسترسی‌ها پس از بررسی مدیریت فعال می‌شوند.</p>
            <button type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="spin" size={17}/> : <FileCheck2 size={17}/>}
              {busy ? 'در حال ثبت...' : 'ثبت درخواست ارتقای حساب'}
            </button>
          </div>
        </form>
      )}
      {!isPending && !error && !notice && latest?.status === 'rejected' && (
        <p className="upgrade-retry-hint">می‌توانید اطلاعات را اصلاح و درخواست جدید ثبت کنید.</p>
      )}
    </section>
  );
}
