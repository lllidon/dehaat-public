'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { coreRequest } from '@/lib/core-api';
import './test-payment-gateway.css';

type PaymentStatus = 'pending' | 'initiating' | 'paid' | 'failed' | 'cancelled' | 'expired';
type TestGatewayPayment = {
  id: string;
  status: PaymentStatus;
  amountMinor: number;
  currencyCode: string;
  createdAt?: string;
  expiresAt?: string | null;
  verifiedAt?: string | null;
  gatewayReference?: string | null;
  failureMessage?: string | null;
  merchant?: string;
  description?: string;
  testMode: boolean;
};

const money = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });
const tomanMoney = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' });
const formatDate = (value?: string | null) => value ? dateTime.format(new Date(value)) : '—';

export default function TestPaymentReturn({ token }: { token: string }) {
  const [payment, setPayment] = useState<TestGatewayPayment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(5);

  const load = useCallback(async () => {
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      setError('شناسه بازگشت پرداخت معتبر نیست.');
      setLoading(false);
      return;
    }
    try {
      const data = await coreRequest<TestGatewayPayment>(
        '/customer/wallet/test-gateway/' + encodeURIComponent(token),
      );
      setPayment(data);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دریافت نتیجه تراکنش ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!payment || !['pending', 'initiating'].includes(payment.status)) return;
    const timer = window.setInterval(() => {
      if (payment.status === 'initiating') {
        void coreRequest(
          '/customer/wallet/test-gateway/' + encodeURIComponent(token) + '/confirm',
          { method: 'POST', body: '{}' },
        ).catch(() => undefined);
      }
      void load();
    }, 1800);
    return () => window.clearInterval(timer);
  }, [payment?.status, load, token]);

  const result = payment?.status === 'paid' ? 'success'
    : payment?.status === 'pending' || payment?.status === 'initiating' ? 'processing' : 'failed';
  const walletUrl = payment ? '/account?tab=wallet&walletPayment=' + result : '/account?tab=wallet';
  const final = Boolean(payment && ['paid', 'cancelled', 'expired', 'failed'].includes(payment.status));

  useEffect(() => {
    if (!final) return;
    let remaining = 5;
    setCountdown(remaining);
    const timer = window.setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        window.location.assign(walletUrl);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [final, walletUrl]);

  const state = payment?.status === 'paid'
    ? {
        label: 'پرداخت موفق',
        title: 'شارژ کیف پول با موفقیت انجام شد',
        subtitle: 'پرداخت آزمایشی تأیید شد و مبلغ در دفتر مالی دهات ثبت شده است.',
        message: 'تراکنش با موفقیت ثبت شد. موجودی کیف پول شما افزایش یافته است.',
        icon: '✓',
        className: 'success',
      }
    : payment?.status === 'cancelled'
      ? {
          label: 'لغو شده',
          title: 'پرداخت لغو شد',
          subtitle: 'درخواستی برای شارژ نهایی نشده است.',
          message: 'پرداخت توسط کاربر لغو شده و موجودی کیف پول تغییری نکرده است.',
          icon: '×',
          className: 'cancelled',
        }
      : payment?.status === 'expired'
        ? {
            label: 'منقضی شده',
            title: 'مهلت پرداخت به پایان رسید',
            subtitle: 'این درخواست دیگر قابل پرداخت نیست. برای شارژ مجدد از کیف پول اقدام کنید.',
            message: 'درخواست پرداخت منقضی شده و مبلغی به کیف پول اضافه نشده است.',
            icon: '!',
            className: 'cancelled',
          }
        : payment?.status === 'failed'
          ? {
              label: 'ناموفق',
              title: 'پرداخت ناموفق بود',
              subtitle: 'شارژ کیف پول انجام نشد.',
              message: payment.failureMessage || 'ثبت پرداخت آزمایشی ناموفق بود؛ از کیف پول دوباره اقدام کنید.',
              icon: '×',
              className: 'cancelled',
            }
          : {
              label: 'در حال بررسی',
              title: 'نتیجه پرداخت در حال نهایی‌شدن است',
              subtitle: 'لطفاً چند لحظه صبر کنید تا ثبت مالی تراکنش تکمیل شود.',
              message: 'سامانه در حال بررسی و ثبت نتیجه پرداخت است. این صفحه به‌صورت خودکار به‌روزرسانی می‌شود.',
              icon: '…',
              className: 'pending',
            };

  return (
    <main className="test-payment-page">
      <div className="test-payment-backdrop" aria-hidden="true"><span/><span/><span/></div>
      <section className="test-payment-shell">
        <header className="test-payment-brand">
          <Link href="/" className="test-payment-logo">
            <Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42} className="test-payment-mark"/>
            <span><strong>دهات</strong><small>از تولید تا سفره</small></span>
          </Link>
          <span className="test-payment-mode">نتیجه پرداخت آزمایشی</span>
        </header>

        <div className="test-payment-content">
          <div className="test-payment-icon" aria-hidden="true"><span>{state.icon}</span></div>
          <p className="test-payment-eyebrow">درگاه پرداخت دهات</p>
          <h1>{loading ? 'در حال بررسی نتیجه پرداخت' : error ? 'امکان دریافت نتیجه پرداخت وجود ندارد' : state.title}</h1>
          <p className="test-payment-subtitle">
            {loading ? 'لطفاً چند لحظه صبر کنید تا نتیجه نهایی پرداخت دریافت شود.' : error ? 'می‌توانید مستقیماً به کیف پول خود برگردید.' : state.subtitle}
          </p>

          {error && <div className="test-payment-alert error" role="alert">{error}</div>}
          {loading && <div className="test-payment-loading" role="status">در حال دریافت نتیجه تراکنش…</div>}

          {payment && !error && (
            <>
              <div className="test-payment-amount">
                <span>مبلغ درخواست</span>
                <strong><bdi>{money.format(payment.amountMinor)}</bdi> <small>ریال</small></strong>
                <div>معادل <bdi>{tomanMoney.format(payment.amountMinor / 10)}</bdi> تومان</div>
              </div>

              <dl className="test-payment-details">
                <div><dt>وضعیت پرداخت</dt><dd>{state.label}</dd></div>
                <div><dt>پذیرنده</dt><dd>{payment.merchant || 'دهات | کیف پول مشتری'}</dd></div>
                <div><dt>شناسه تراکنش</dt><dd><bdi>{payment.id}</bdi></dd></div>
                <div><dt>زمان ثبت درخواست</dt><dd>{formatDate(payment.createdAt)}</dd></div>
                {payment.verifiedAt && <div><dt>زمان تأیید</dt><dd>{formatDate(payment.verifiedAt)}</dd></div>}
              </dl>

              <div className={'test-payment-return-status ' + state.className} role="status">{state.message}</div>
              <div className="test-payment-disclaimer">
                <strong>محیط آزمایشی</strong>
                <span>این پرداخت به بانک یا شبکه شتاب متصل نیست. نتیجه این صفحه صرفاً وضعیت ثبت‌شده در محیط آزمایشی دهات را نمایش می‌دهد.</span>
              </div>
            </>
          )}

          <div className="test-payment-return-action">
            <Link href={walletUrl}>بازگشت به کیف پول</Link>
            {final && <small>انتقال خودکار به کیف پول تا {money.format(countdown)} ثانیه دیگر…</small>}
            {!final && !loading && <small>پس از نهایی‌شدن پرداخت، وضعیت کیف پول به‌روزرسانی خواهد شد.</small>}
          </div>
        </div>

        <footer className="test-payment-footer">
          <span>دهات · سامانه زنجیره تأمین محصولات کشاورزی</span>
          <span>رسید بازگشت از درگاه</span>
        </footer>
      </section>
    </main>
  );
}
