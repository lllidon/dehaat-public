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

export default function TestPaymentGateway({ token }: { token: string }) {
  const [payment, setPayment] = useState<TestGatewayPayment | null>(null);
  const [busy, setBusy] = useState<'confirm' | 'cancel' | ''>('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [remaining, setRemaining] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      setError('نشانی پرداخت معتبر نیست.');
      return;
    }
    try {
      const data = await coreRequest<TestGatewayPayment>(
        '/customer/wallet/test-gateway/' + encodeURIComponent(token),
      );
      setPayment(data);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دریافت اطلاعات پرداخت انجام نشد.');
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!payment?.expiresAt || payment.status !== 'pending') {
      setRemaining(null);
      return;
    }
    let timer: ReturnType<typeof window.setInterval> | undefined;
    const update = () => {
      const seconds = Math.max(0, Math.floor((new Date(payment.expiresAt as string).getTime() - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds <= 0) {
        if (timer !== undefined) window.clearInterval(timer);
        void load();
      }
    };
    update();
    timer = window.setInterval(update, 1000);
    return () => { if (timer !== undefined) window.clearInterval(timer); };
  }, [payment, load]);

  const returnUrl = '/payment/test-gateway/return?token=' + encodeURIComponent(token);
  useEffect(() => {
    if (payment?.status !== 'initiating') return;
    const timer = window.setTimeout(() => window.location.assign(returnUrl), 1500);
    return () => window.clearTimeout(timer);
  }, [payment?.status, returnUrl]);

  const pending = payment?.status === 'pending' && (remaining === null || remaining > 0);
  const countdown = remaining === null
    ? 'در حال محاسبه…'
    : money.format(Math.floor(remaining / 60)) + ' دقیقه و ' + money.format(remaining % 60) + ' ثانیه';

  async function resolve(action: 'confirm' | 'cancel') {
    if (busy || !pending) return;
    setBusy(action);
    setError('');
    setResult('');
    try {
      const response = await coreRequest<{ status: PaymentStatus; duplicate?: boolean; processing?: boolean }>(
        '/customer/wallet/test-gateway/' + encodeURIComponent(token) + '/' + action,
        { method: 'POST', body: '{}' },
      );
      setPayment(current => current ? { ...current, status: response.status } : current);
      const message = response.status === 'paid'
        ? 'پرداخت آزمایشی با موفقیت تأیید شد. هیچ وجه واقعی جابه‌جا نشده است.'
        : response.status === 'cancelled'
          ? 'پرداخت لغو شد و موجودی کیف پول تغییری نکرد.'
          : response.status === 'expired'
            ? 'مهلت پرداخت پایان یافته است.'
            : response.status === 'failed'
              ? 'پرداخت ناموفق بود و موجودی کیف پول تغییر نکرد.'
              : 'درخواست در حال پردازش است؛ نتیجه نهایی از سمت سرور بررسی می‌شود.';
      setResult(message);
      if (['paid', 'cancelled', 'expired', 'failed'].includes(response.status)) {
        window.setTimeout(() => window.location.assign(returnUrl), 1500);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت نتیجه پرداخت ناموفق بود.');
    } finally {
      setBusy('');
    }
  }

  const isFinal = Boolean(payment && ['paid', 'cancelled', 'expired', 'failed'].includes(payment.status));

  return (
    <main className="test-payment-page">
      <div className="test-payment-backdrop" aria-hidden="true"><span/><span/><span/></div>
      <section className="test-payment-shell">
        <header className="test-payment-brand">
          <Link href="/" className="test-payment-logo">
            <Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42} className="test-payment-mark"/>
            <span><strong>دهات</strong><small>از تولید تا سفره</small></span>
          </Link>
          <span className="test-payment-mode">محیط آزمایشی</span>
        </header>

        <div className="test-payment-content">
          <div className="test-payment-icon" aria-hidden="true"><span>↗</span></div>
          <p className="test-payment-eyebrow">درگاه پرداخت امن دهات</p>
          <h1>در حال انتقال به درگاه پرداخت</h1>
          <p className="test-payment-subtitle">
            این صفحه شبیه‌ساز درگاه پرداخت دهات است. برای آزمایش فرایند افزایش موجودی، نتیجه پرداخت را انتخاب کنید.
          </p>

          {error && <><div className="test-payment-alert error" role="alert">{error}</div><Link className="test-payment-error-back" href="/account?tab=wallet">بازگشت به کیف پول</Link></>}
          {!payment && !error && <div className="test-payment-loading" role="status">در حال دریافت اطلاعات درخواست…</div>}

          {payment && (
            <>
              <div className="test-payment-amount">
                <span>مبلغ قابل پرداخت</span>
                <strong><bdi>{money.format(payment.amountMinor)}</bdi> <small>ریال</small></strong>
                <div>معادل <bdi>{tomanMoney.format(payment.amountMinor / 10)}</bdi> تومان</div>
              </div>

              <dl className="test-payment-details">
                <div><dt>پذیرنده</dt><dd>{payment.merchant || 'دهات | کیف پول مشتری'}</dd></div>
                <div><dt>شرح</dt><dd>{payment.description || 'افزایش موجودی کیف پول ریالی'}</dd></div>
                <div><dt>شناسه درخواست</dt><dd><bdi>{payment.id}</bdi></dd></div>
                <div><dt>اعتبار درخواست</dt><dd>{formatDate(payment.expiresAt)}</dd></div>
                {payment.status === 'pending' && <div><dt>زمان باقی‌مانده</dt><dd>{countdown}</dd></div>}
              </dl>

              <div className="test-payment-disclaimer">
                <strong>پرداخت آزمایشی</strong>
                <span>این محیط به بانک یا شبکه شتاب متصل نیست. با تأیید این صفحه، مبلغ به‌صورت آزمایشی و از طریق دفتر مالی دهات در کیف پول شما ثبت می‌شود؛ هیچ وجه واقعی جابه‌جا نخواهد شد.</span>
              </div>

              {result && <div className={'test-payment-alert ' + (payment.status === 'paid' ? 'success' : 'neutral')} role="status">{result}</div>}
              {payment.status === 'pending' && remaining === 0 && (
                <div className="test-payment-alert neutral" role="status">مهلت این درخواست به پایان رسیده است؛ برای شارژ مجدد به کیف پول برگردید.</div>
              )}
              {payment.status === 'initiating' && (
                <div className="test-payment-alert neutral" role="status">ثبت شارژ در حال نهایی‌شدن است. لطفاً صفحه را نبندید.</div>
              )}
              {payment.failureMessage && payment.status === 'failed' && (
                <div className="test-payment-alert error" role="alert">{payment.failureMessage}</div>
              )}

              {pending && (
                <div className="test-payment-actions">
                  <button type="button" className="test-payment-confirm" disabled={Boolean(busy)} onClick={() => resolve('confirm')}>
                    {busy === 'confirm' ? 'در حال تأیید…' : 'پرداخت آزمایشی'}
                  </button>
                  <button type="button" className="test-payment-cancel" disabled={Boolean(busy)} onClick={() => resolve('cancel')}>
                    {busy === 'cancel' ? 'در حال لغو…' : 'انصراف و لغو پرداخت'}
                  </button>
                </div>
              )}

              {isFinal && (
                <div className={'test-payment-complete ' + (payment.status === 'paid' ? '' : 'cancelled')}>
                  <span>{payment.status === 'paid' ? '✓' : '×'}</span>
                  <strong>
                    {payment.status === 'paid' ? 'پرداخت آزمایشی تأیید شد'
                      : payment.status === 'cancelled' ? 'پرداخت لغو شده است'
                        : payment.status === 'expired' ? 'مهلت پرداخت به پایان رسیده است'
                          : 'پرداخت ناموفق بود'}
                  </strong>
                  <Link href={returnUrl}>مشاهده نتیجه و بازگشت به کیف پول</Link>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="test-payment-footer">
          <span>دهات · سامانه زنجیره تأمین محصولات کشاورزی</span>
          <span>درگاه آزمایشی نسخه ۱</span>
        </footer>
      </section>
    </main>
  );
}
