'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { coreRequest } from '@/lib/core-api';
import './test-payment-gateway.css';

type PaymentStatus = 'pending' | 'initiating' | 'paid' | 'failed' | 'cancelled' | 'expired';
type TestGatewayPayment = {
  id: string;
  _id?: string;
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
  purpose?: 'wallet_topup' | 'cart_checkout';
  checkoutGroupId?: string | null;
};

const money = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });
const tomanMoney = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' });
const formatDate = (value?: string | null) => value ? dateTime.format(new Date(value)) : '—';

export default function TestPaymentReturn({ token = '', paymentId = '' }: { token?: string; paymentId?: string }) {
  const [payment, setPayment] = useState<TestGatewayPayment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(5);
  const [settlement, setSettlement] = useState<'idle' | 'processing' | 'success' | 'failed'>('idle');
  const [settlementError, setSettlementError] = useState('');
  const settlementStarted = useRef(false);
  const gatewayReconcileStarted = useRef(false);

  const load = useCallback(async () => {
    try {
      if (token) {
        if (!/^[a-f0-9]{64}$/i.test(token)) throw new Error('شناسه بازگشت پرداخت معتبر نیست.');
        const data = await coreRequest<TestGatewayPayment>(
          '/customer/wallet/test-gateway/' + encodeURIComponent(token),
        );
        setPayment(data);
      } else if (paymentId) {
        if (!/^[a-f0-9]{24}$/i.test(paymentId)) throw new Error('شناسه تراکنش معتبر نیست.');
        const data = await coreRequest<TestGatewayPayment>(
          '/customer/wallet/gateway-payments/' + encodeURIComponent(paymentId),
        );
        setPayment(data);
      } else {
        throw new Error('شناسه بازگشت پرداخت ارسال نشده است.');
      }
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دریافت نتیجه تراکنش ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [token, paymentId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!paymentId || !payment || !['pending', 'initiating'].includes(payment.status) || gatewayReconcileStarted.current) return;
    gatewayReconcileStarted.current = true;
    void coreRequest<TestGatewayPayment>(
      '/customer/wallet/gateway-payments/' + encodeURIComponent(payment.id) + '/reconcile',
      { method: 'POST', body: '{}' },
    ).then(setPayment).catch(() => undefined);
  }, [payment?.status, paymentId]);

  useEffect(() => {
    if (!payment || !['pending', 'initiating'].includes(payment.status)) return;
    const timer = window.setInterval(() => {
      if (token && payment.status === 'initiating') {
        void coreRequest(
          '/customer/wallet/test-gateway/' + encodeURIComponent(token) + '/confirm',
          { method: 'POST', body: '{}' },
        ).catch(() => undefined);
      }
      void load();
    }, 1800);
    return () => window.clearInterval(timer);
  }, [payment?.status, load, token]);

  useEffect(() => {
    if (payment?.status !== 'paid' || payment.purpose !== 'cart_checkout' || !payment.checkoutGroupId || !payment.id) return;
    if (settlementStarted.current) return;
    settlementStarted.current = true;
    setSettlement('processing');
    setSettlementError('');
    void coreRequest<{ allPaid: boolean; orders: Array<{ orderCode: string; grandTotalMinor?: number; paymentStatus: string }> }>(
      '/customer/orders/checkout-groups/' + encodeURIComponent(payment.checkoutGroupId) + '/pay-gateway',
      { method: 'POST', body: JSON.stringify({ paymentId: payment.id }) },
    ).then(result => {
      if (!result.allPaid) throw new Error('پرداخت درگاه تأیید شد، اما تسویه یک یا چند سفارش کامل نشد. از صفحه سبد خرید وضعیت را بررسی کنید.');
      try {
        localStorage.setItem('dehaat.checkout.last-result', JSON.stringify(result.orders || []));
      } catch { /* The cart receipt summary is optional. */ }
      setSettlement('success');
    }).catch(reason => {
      setSettlement('failed');
      setSettlementError(reason instanceof Error ? reason.message : 'تسویه سفارش‌ها از کیف پول ناموفق بود.');
    });
  }, [payment]);

  const isCheckout = payment?.purpose === 'cart_checkout';
  const finalStatus = Boolean(payment && ['paid', 'cancelled', 'expired', 'failed'].includes(payment.status));
  const settlementPending = Boolean(isCheckout && payment?.status === 'paid' && payment.checkoutGroupId && settlement !== 'success' && settlement !== 'failed');
  const final = finalStatus && !settlementPending;
  const paymentResult = payment?.status === 'paid' ? 'success'
    : payment?.status === 'pending' || payment?.status === 'initiating' ? 'processing' : 'failed';
  const returnUrl = isCheckout
    ? payment?.status === 'paid' && settlement === 'success'
      ? '/cart?checkoutPayment=success'
      : payment?.status === 'paid' && settlement === 'failed'
        ? '/cart?checkoutPayment=processing'
        : payment?.status === 'cancelled'
          ? '/cart?checkoutPayment=cancelled'
          : payment?.status === 'pending' || payment?.status === 'initiating'
            ? '/cart?checkoutPayment=processing'
            : '/cart?checkoutPayment=failed'
    : '/account?tab=wallet&walletPayment=' + paymentResult;

  useEffect(() => {
    if (!final) return;
    let remaining = 5;
    setCountdown(remaining);
    const timer = window.setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        window.location.assign(returnUrl);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [final, returnUrl]);

  const state = payment?.status === 'paid'
    ? {
        label: settlement === 'success' ? 'پرداخت و تسویه موفق' : isCheckout ? 'در حال تسویه سفارش' : 'پرداخت موفق',
        title: isCheckout
          ? settlement === 'success' ? 'پرداخت سبد و ثبت سفارش‌ها موفق بود' : settlement === 'failed' ? 'پرداخت انجام شد؛ تسویه سفارش نیازمند بررسی است' : 'پرداخت موفق؛ در حال تسویه سفارش‌ها'
          : 'شارژ کیف پول با موفقیت انجام شد',
        subtitle: isCheckout
          ? 'تراکنش درگاه تأیید شد. سامانه در حال تسویه سفارش‌های فروشندگان از موجودی کیف پول است.'
          : 'پرداخت تأیید شد و مبلغ در دفتر مالی دهات ثبت شده است.',
        message: isCheckout
          ? settlement === 'success' ? 'مبلغ از درگاه دریافت و سفارش‌های این سبد با موفقیت تسویه شدند.' : settlement === 'failed' ? settlementError || 'تسویه سفارش‌ها کامل نشد؛ برای جلوگیری از پرداخت تکراری، وضعیت را از سبد خرید پیگیری کنید.' : 'تراکنش درگاه تأیید شده است؛ لطفاً تا پایان تسویه سفارش‌ها صبر کنید.'
          : 'تراکنش با موفقیت ثبت شد. موجودی کیف پول شما افزایش یافته است.',
        icon: '✓',
        className: settlement === 'failed' ? 'cancelled' : settlement === 'success' ? 'success' : 'pending',
      }
    : payment?.status === 'cancelled'
      ? {
          label: 'لغو شده',
          title: 'پرداخت لغو شد',
          subtitle: 'درخواستی برای شارژ یا تسویه نهایی نشده است.',
          message: 'پرداخت توسط کاربر لغو شده و موجودی کیف پول تغییری نکرده است.',
          icon: '×',
          className: 'cancelled',
        }
      : payment?.status === 'expired'
        ? {
            label: 'منقضی شده',
            title: 'مهلت پرداخت به پایان رسید',
            subtitle: 'این درخواست دیگر قابل پرداخت نیست. برای تلاش دوباره به سبد خرید برگردید.',
            message: 'درخواست پرداخت منقضی شده و مبلغی به کیف پول اضافه نشده است.',
            icon: '!',
            className: 'cancelled',
          }
        : payment?.status === 'failed'
          ? {
              label: 'ناموفق',
              title: 'پرداخت ناموفق بود',
              subtitle: 'شارژ کیف پول انجام نشد.',
              message: payment.failureMessage || 'ثبت پرداخت ناموفق بود؛ دوباره اقدام کنید.',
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

  const returnLabel = isCheckout ? 'بازگشت به سبد خرید' : 'بازگشت به کیف پول';

  return (
    <main className="test-payment-page">
      <div className="test-payment-backdrop" aria-hidden="true"><span/><span/><span/></div>
      <section className="test-payment-shell">
        <header className="test-payment-brand">
          <Link href="/" className="test-payment-logo">
            <Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42} className="test-payment-mark"/>
            <span><strong>دهات</strong><small>از تولید تا سفره</small></span>
          </Link>
          <span className="test-payment-mode">{isCheckout ? 'نتیجه پرداخت سبد خرید' : 'نتیجه پرداخت'}</span>
        </header>

        <div className="test-payment-content">
          <div className="test-payment-icon" aria-hidden="true"><span>{state.icon}</span></div>
          <p className="test-payment-eyebrow">درگاه پرداخت دهات</p>
          <h1>{loading ? 'در حال بررسی نتیجه پرداخت' : error ? 'امکان دریافت نتیجه پرداخت وجود ندارد' : state.title}</h1>
          <p className="test-payment-subtitle">
            {loading ? 'لطفاً چند لحظه صبر کنید تا نتیجه نهایی پرداخت دریافت شود.' : error ? 'می‌توانید به صفحه مربوط به پرداخت برگردید.' : state.subtitle}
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
                <div><dt>پذیرنده</dt><dd>{payment.merchant || (isCheckout ? 'دهات | پرداخت سفارش' : 'دهات | کیف پول مشتری')}</dd></div>
                <div><dt>شناسه تراکنش</dt><dd><bdi>{payment.id}</bdi></dd></div>
                <div><dt>زمان ثبت درخواست</dt><dd>{formatDate(payment.createdAt)}</dd></div>
                {payment.verifiedAt && <div><dt>زمان تأیید</dt><dd>{formatDate(payment.verifiedAt)}</dd></div>}
              </dl>

              <div className={'test-payment-return-status ' + state.className} role="status">{state.message}</div>
              <div className="test-payment-disclaimer">
                <strong>{payment.testMode ? 'محیط آزمایشی' : 'پرداخت اینترنتی'}</strong>
                <span>{payment.testMode
                  ? 'این پرداخت به بانک یا شبکه شتاب متصل نیست. نتیجه این صفحه صرفاً وضعیت ثبت‌شده در محیط آزمایشی دهات را نمایش می‌دهد.'
                  : 'تأیید پرداخت از پاسخ اعتبارسنجی‌شده درگاه دریافت شده است؛ ثبت سفارش نیز در سامانه دهات کنترل می‌شود.'}</span>
              </div>
            </>
          )}

          <div className="test-payment-return-action">
            <Link href={error ? (isCheckout || paymentId ? '/cart' : '/account?tab=wallet') : returnUrl}>{returnLabel}</Link>
            {final && <small>انتقال خودکار تا {money.format(countdown)} ثانیه دیگر…</small>}
            {settlementPending && <small>در حال ثبت پرداخت سفارش‌ها؛ لطفاً این صفحه را نبندید.</small>}
            {!final && !settlementPending && !loading && <small>پس از نهایی‌شدن پرداخت، وضعیت به‌روزرسانی خواهد شد.</small>}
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
