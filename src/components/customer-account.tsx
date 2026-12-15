'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Building2, CalendarDays, CheckCircle2, CircleUserRound, ClipboardCheck,
  LoaderCircle, LogOut, Mail, Phone, ShieldCheck, Truck, UserRound,
} from 'lucide-react';
import AccountUpgradeCard from './account-upgrade-card';
import CustomerProfileManager from './customer-profile-manager';
import { coreRequest, type AccountUpgradeSnapshot } from '@/lib/core-api';
import { useStoreCart } from '@/components/store-cart-provider';
import { useWeeklyBasket } from '@/components/weekly-basket-provider';

type CustomerSession = {
  member: { id: string; name: string; email?: string | null; phone?: string };
  customer: {
    id: string; firstName: string; lastName: string; mobile: string;
    email?: string | null; status: string; createdAt?: string;
  };
};

export default function CustomerAccount() {
  const router = useRouter();
  const { resetSessionCart } = useStoreCart();
  const { resetSession: resetWeeklySession } = useWeeklyBasket();
  const [session, setSession] = useState<CustomerSession | null>(null);
  const [upgrade, setUpgrade] = useState<AccountUpgradeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');

  const loadUpgrade = useCallback(async () => {
    const data = await coreRequest<AccountUpgradeSnapshot>('/customer/account-upgrade');
    setUpgrade(data);
  }, []);

  useEffect(() => {
    let alive = true;
    async function loadAccount() {
      try {
        // Refresh the broader customer cookie path before requesting the upgrade endpoint.
        const profile = await coreRequest<CustomerSession>('/customer/auth/me');
        const upgradeData = await coreRequest<AccountUpgradeSnapshot>('/customer/account-upgrade');
        if (!alive) return;
        setSession(profile);
        setUpgrade(upgradeData);
      } catch (reason) {
        if (alive) {
          setError(reason instanceof Error ? reason.message : 'دریافت اطلاعات حساب انجام نشد.');
          router.replace('/login');
        }
      } finally {
        if (alive) setLoading(false);
      }
    }
    void loadAccount();
    return () => { alive = false; };
  }, [router]);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await coreRequest('/customer/auth/logout', { method: 'POST', body: '{}' });
    } finally {
      resetSessionCart();
      resetWeeklySession();
      router.replace('/login');
    }
  };

  if (loading) {
    return <main className="customer-account-page"><div className="account-loading"><LoaderCircle className="spin" size={28}/> در حال دریافت اطلاعات حساب...</div></main>;
  }
  if (!session) {
    return <main className="customer-account-page"><div className="account-loading">{error || 'در حال انتقال به صفحه ورود...'}</div></main>;
  }

  const customer = session.customer;
  const fullName = customer.firstName + ' ' + customer.lastName;
  const joined = customer.createdAt ? new Date(customer.createdAt).toLocaleDateString('fa-IR') : '—';
  const activeRoles = upgrade?.activeRoles ?? [];
  const approvedOrganizations = upgrade?.organizations.filter(item => item.status === 'approved') ?? [];
  const hasBusinessAccess = (activeRoles.includes('producer') || activeRoles.includes('business_owner')) && approvedOrganizations.length > 0;
  const hasServiceAccess = activeRoles.includes('service_provider') || activeRoles.includes('driver');
  const inspectorApproved = upgrade?.requests.some(request =>
    request.status === 'approved' && request.requestedRoles.includes('inspector')
  ) ?? false;
  const inspectorAccessActive = activeRoles.includes('inspector');

  return (
    <main className="customer-account-page">
      <header className="account-topbar">
        <Link href="/" className="auth-brand">
          <Image src="/images/dehaat-logo.png" alt="دهات" width={48} height={48}/>
          <span><b>دهات</b><small>حساب کاربری من</small></span>
        </Link>
        <div className="account-top-actions">
          <Link href="/" className="account-home-link">بازگشت به وب‌سایت <ArrowLeft size={15}/></Link>
          <button type="button" className="account-logout" onClick={logout} disabled={loggingOut}>
            {loggingOut ? <LoaderCircle className="spin" size={16}/> : <LogOut size={16}/>} خروج
          </button>
        </div>
      </header>

      <section className="account-container">
        <div className="account-welcome">
          <span className="account-welcome-icon"><CircleUserRound size={30}/></span>
          <div><small>حساب مرکزی دهات</small><h1>سلام، {customer.firstName} عزیز</h1><p>حساب مشتری و دسترسی‌های حرفه‌ای شما از همین بخش مدیریت می‌شود.</p></div>
          <span className="account-status"><CheckCircle2 size={14}/> حساب فعال</span>
        </div>

        <div className="account-summary-grid">
          <article className="account-info-card"><span className="account-card-icon"><UserRound size={20}/></span><div><small>نام و نام خانوادگی</small><b>{fullName}</b></div></article>
          <article className="account-info-card"><span className="account-card-icon"><Phone size={20}/></span><div><small>شماره موبایل تأییدشده</small><b dir="ltr">{customer.mobile}</b></div></article>
          <article className="account-info-card"><span className="account-card-icon"><Mail size={20}/></span><div><small>ایمیل</small><b>{customer.email || 'ثبت نشده'}</b></div></article>
          <article className="account-info-card"><span className="account-card-icon"><CalendarDays size={20}/></span><div><small>تاریخ عضویت</small><b>{joined}</b></div></article>
        </div>

        <CustomerProfileManager onProfileUpdated={updated => setSession(current => current ? ({
          ...current,
          member: { ...current.member, name: updated.firstName + ' ' + updated.lastName, email: updated.email },
          customer: { ...current.customer, ...updated },
        }) : current)}/>

        {(hasBusinessAccess || hasServiceAccess || inspectorApproved) && (
          <section className="account-services">
            <header>
              <div><small>دسترسی‌های تأییدشده</small><h2>خدمات فعال حساب شما</h2><p>برای ورود، بخش موردنظر را مستقیماً انتخاب کنید.</p></div>
              <ShieldCheck size={22}/>
            </header>
            <div className="account-service-grid">
              {hasBusinessAccess && approvedOrganizations.map(organization => (
                <Link className="account-service-link" key={organization.id} href={'/workspace/business?organizationCode=' + encodeURIComponent(organization.code)}>
                  <span><Building2 size={21}/></span>
                  <div><small>مدیریت کسب‌وکار و تولید</small><b>{organization.name}</b><em>ورود به کالا، سفارش‌ها و انبار</em></div>
                  <ArrowLeft size={17}/>
                </Link>
              ))}
              {hasServiceAccess && (
                <Link className="account-service-link" href="/workspace/services">
                  <span><Truck size={21}/></span>
                  <div><small>خدمات و لجستیک</small><b>پنل ارائه خدمات و حمل‌ونقل</b><em>پروفایل، خدمات و مأموریت‌ها</em></div>
                  <ArrowLeft size={17}/>
                </Link>
              )}
              {inspectorApproved && !inspectorAccessActive && (
                <div className="account-service-pending">
                  <span><ClipboardCheck size={21}/></span>
                  <div><small>درخواست نظارت و بازرسی تأیید شده</small><b>در انتظار تعیین محدوده دسترسی</b><em>پس از تعیین محدوده جغرافیایی توسط مدیریت، مجوز بازرسی فعال خواهد شد.</em></div>
                </div>
              )}
              {inspectorAccessActive && (
                <div className="account-service-pending active">
                  <span><ClipboardCheck size={21}/></span>
                  <div><small>مجوز نظارت و بازرسی</small><b>دسترسی تأیید و فعال شده است</b><em>مسیر اختصاصی پنل بازرسی پس از استقرار ماژول مربوطه به حساب اضافه می‌شود.</em></div>
                </div>
              )}
            </div>
          </section>
        )}

        <AccountUpgradeCard snapshot={upgrade} onUpdated={loadUpgrade}/>
        <div className="account-security-note"><ShieldCheck size={16}/> هویت و مجوزهای شما در هسته مرکزی دهات مدیریت می‌شوند.</div>
      </section>
      <footer className="account-footer">© دهات · حساب کاربری مشتریان</footer>
    </main>
  );
}
