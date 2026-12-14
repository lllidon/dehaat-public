'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, CalendarDays, CheckCircle2, CircleUserRound, Clock3, LoaderCircle,
  LogOut, Mail, Package, Phone, ShieldCheck, UserRound,
} from 'lucide-react';

const API_BASE = (process.env.NEXT_PUBLIC_CORE_API_URL || 'http://localhost:3124/api').replace(/\/+$/, '');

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
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch(API_BASE + '/customer/auth/me', { credentials: 'include', cache: 'no-store' })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.message || 'نشست مشتری معتبر نیست.');
        if (alive) setSession(data);
      })
      .catch(reason => {
        if (alive) {
          setError(reason instanceof Error ? reason.message : 'دریافت اطلاعات حساب انجام نشد.');
          router.replace('/login');
        }
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [router]);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await fetch(API_BASE + '/customer/auth/logout', { method: 'POST', credentials: 'include' });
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
          <span><b>دهات</b><small>پنل مشتریان</small></span>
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
          <div><small>فضای اختصاصی مشتری</small><h1>سلام، {customer.firstName} عزیز</h1><p>به حساب کاربری دهات خوش آمدید. اطلاعات پایه حساب شما در این بخش قرار دارد.</p></div>
          <span className="account-status"><CheckCircle2 size={14}/> حساب فعال</span>
        </div>

        <div className="account-summary-grid">
          <article className="account-info-card">
            <span className="account-card-icon"><UserRound size={20}/></span>
            <div><small>نام و نام خانوادگی</small><b>{fullName}</b></div>
          </article>
          <article className="account-info-card">
            <span className="account-card-icon"><Phone size={20}/></span>
            <div><small>شماره موبایل تأییدشده</small><b dir="ltr">{customer.mobile}</b></div>
          </article>
          <article className="account-info-card">
            <span className="account-card-icon"><Mail size={20}/></span>
            <div><small>ایمیل</small><b>{customer.email || 'ثبت نشده'}</b></div>
          </article>
          <article className="account-info-card">
            <span className="account-card-icon"><CalendarDays size={20}/></span>
            <div><small>تاریخ عضویت</small><b>{joined}</b></div>
          </article>
        </div>

        <section className="account-next-step">
          <div className="account-next-icon"><Package size={25}/></div>
          <div><small>مرحله بعدی توسعه</small><h2>امکانات مشتری به‌زودی تکمیل می‌شود</h2><p>در این مرحله حساب و پروفایل شما فعال است. سفارش‌ها، نشانی‌های تحویل و سایر امکانات در گام بعدی به این پنل اضافه خواهند شد.</p></div>
          <span><Clock3 size={17}/> در حال توسعه</span>
        </section>

        <div className="account-security-note"><ShieldCheck size={16}/> ورود شما با نشست امن هسته مرکزی دهات انجام شده است.</div>
      </section>
      <footer className="account-footer">© دهات · حساب کاربری مشتریان</footer>
    </main>
  );
}
