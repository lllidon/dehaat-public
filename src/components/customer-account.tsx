'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, CalendarDays, CheckCircle2, CircleUserRound, LoaderCircle, LogOut,
  Mail, Phone, ShieldCheck, UserRound,
} from 'lucide-react';
import AccountUpgradeCard from './account-upgrade-card';
import { coreRequest, type AccountUpgradeSnapshot } from '@/lib/core-api';

type CustomerSession = {
  member: { id: string; name: string; email?: string | null; phone?: string };
  customer: {
    id: string; firstName: string; lastName: string; mobile: string;
    email?: string | null; status: string; createdAt?: string;
  };
};

export default function CustomerAccount() {
  const router = useRouter();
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

        {upgrade?.workspaceAccess && (
          <section className="account-workspace-entry">
            <div><span><ShieldCheck size={21}/></span><div><small>دسترسی حرفه‌ای فعال</small><b>فضای کاری دهات برای شما فعال است.</b></div></div>
            <Link href="/workspace">ورود به پنل دهات <ArrowLeft size={17}/></Link>
          </section>
        )}

        <AccountUpgradeCard snapshot={upgrade} onUpdated={loadUpgrade}/>
        <div className="account-security-note"><ShieldCheck size={16}/> هویت و مجوزهای شما در هسته مرکزی دهات مدیریت می‌شوند.</div>
      </section>
      <footer className="account-footer">© دهات · حساب کاربری مشتریان</footer>
    </main>
  );
}
