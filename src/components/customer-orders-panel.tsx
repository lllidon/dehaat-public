'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, CheckCircle2, LoaderCircle, Package, RefreshCw, ShoppingBag, Wallet } from 'lucide-react';
import { coreRequest } from '@/lib/core-api';

type CustomerOrder = {
  orderCode: string;
  channel: string;
  currencyCode: string;
  currency?: { name: string; symbol: string; decimals: number } | null;
  itemsCount: number;
  grandTotalMinor: number;
  placedAt: string;
  paymentMethod?: string | null;
  paymentTerms?: string | null;
  meta?: {
    orderStatus?: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
    shipmentStatus?: string;
    refundStatus?: string;
  } | null;
};

const ORDER_STATUS: Record<string, string> = {
  pending_acceptance: 'در انتظار تأیید فروشنده', accepted: 'تأیید شده', rejected: 'رد شده',
  preparing: 'در حال آماده‌سازی', ready_for_dispatch: 'آماده ارسال', in_fulfillment: 'در مسیر تحویل',
  partially_delivered: 'تحویل بخشی از سفارش', delivered: 'تحویل شده', cancelled: 'لغو شده',
  return_requested: 'درخواست مرجوعی', returned: 'مرجوع شده', closed: 'بسته شده',
};
const PAYMENT_STATUS: Record<string, string> = {
  pending: 'در انتظار پرداخت', authorized: 'تأیید پرداخت', partially_paid: 'پرداخت بخشی',
  paid: 'پرداخت شده', failed: 'پرداخت ناموفق', cancelled: 'لغو پرداخت',
  partially_refunded: 'بازپرداخت بخشی', refunded: 'بازپرداخت شده',
};
const formatNumber = (value: number) => new Intl.NumberFormat('fa-IR').format(value || 0);
const formatMinor = (value: number, decimals = 0) => new Intl.NumberFormat('fa-IR', { maximumFractionDigits: Math.max(0, Math.min(6, decimals)) }).format((value || 0) / Math.pow(10, Math.max(0, Math.min(6, decimals))));
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

export default function CustomerOrdersPanel() {
  const [items, setItems] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentNotice, setPaymentNotice] = useState('');
  const [busyOrder, setBusyOrder] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const result = await coreRequest<{ items: CustomerOrder[] }>('/customer/orders');
      setItems(result.items || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دریافت سفارش‌ها انجام نشد.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const payFromWallet = async (orderCode: string) => {
    setBusyOrder(orderCode); setError(''); setPaymentNotice('');
    try {
      await coreRequest('/customer/orders/' + encodeURIComponent(orderCode) + '/pay-wallet', { method:'POST', body:'{}' });
      setPaymentNotice('پرداخت سفارش با موفقیت از کیف پول انجام شد.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'پرداخت سفارش از کیف پول ناموفق بود.');
    } finally { setBusyOrder(''); }
  };

  return <section className="account-content-section">
    <header className="account-content-heading">
      <div><small>خریدهای شما</small><h2>سفارشات من</h2><p>وضعیت سفارش‌ها و پرداخت‌های خود را مشاهده کنید.</p></div>
      <button type="button" className="account-refresh-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> به‌روزرسانی</button>
    </header>
    {error && <div className="account-panel-alert error">{error}</div>}
    {paymentNotice && <div className="account-panel-alert success">{paymentNotice}</div>}
    {loading ? <div className="account-panel-loading"><LoaderCircle className="spin" size={22}/> در حال دریافت سفارش‌ها...</div> : items.length === 0 ? (
      <div className="account-panel-empty"><ShoppingBag size={30}/><b>هنوز سفارشی ثبت نکرده‌اید</b><span>پس از ثبت خرید، جزئیات و مراحل آن در این قسمت نمایش داده می‌شود.</span><a href="/products">مشاهده محصولات <ArrowLeft size={14}/></a></div>
    ) : <div className="account-order-list">
      {items.map(order => {
        const status = order.meta?.orderStatus || 'pending_acceptance';
        return <article className="account-order-card" key={order.orderCode}>
          <div className="account-order-top">
            <div className="account-order-code"><span><Package size={17}/></span><div><b>{order.orderCode}</b><small><CalendarDays size={12}/> {formatDate(order.placedAt)}</small></div></div>
            <span className={'account-order-status ' + (status === 'delivered' || status === 'closed' ? 'success' : status === 'cancelled' || status === 'rejected' ? 'muted' : 'pending')}><CheckCircle2 size={12}/>{ORDER_STATUS[status] || status}</span>
          </div>
          <div className="account-order-meta">
            <div><small>تعداد اقلام</small><b>{formatNumber(order.itemsCount)}</b></div>
            <div><small>مبلغ سفارش</small><b>{formatMinor(order.grandTotalMinor, order.currency?.decimals)} {order.currency?.symbol || order.currencyCode}</b></div>
            <div><small>وضعیت پرداخت</small><b>{PAYMENT_STATUS[order.meta?.paymentStatus || 'pending'] || 'نامشخص'}</b></div>
          </div>
          {order.paymentMethod === 'wallet' && order.meta?.paymentStatus === 'pending' &&
            !['cancelled','rejected','closed'].includes(status) && (
              <div className="account-order-wallet-action">
                <button type="button" onClick={()=>void payFromWallet(order.orderCode)} disabled={busyOrder===order.orderCode}>
                  {busyOrder===order.orderCode?<LoaderCircle className="spin" size={14}/>:<Wallet size={14}/>}
                  پرداخت از کیف پول
                </button>
                <a href="/account?tab=wallet">افزایش موجودی کیف پول</a>
              </div>
            )}
        </article>;
      })}
    </div>}
  </section>;
}
