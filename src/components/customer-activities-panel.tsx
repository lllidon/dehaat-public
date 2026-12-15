'use client';

import { useEffect, useState } from 'react';
import { Activity, Clock3, LoaderCircle, RefreshCw, Timer } from 'lucide-react';
import { coreRequest } from '@/lib/core-api';

type CustomerActivity = { eventName: string; occurredAt: string; pagePath?: string | null; durationMs?: number | null };
const EVENT_LABELS: Record<string, string> = {
  page_view: 'مشاهده صفحه', product_view: 'مشاهده محصول', search: 'جستجو',
  add_to_cart: 'افزودن به سبد خرید', remove_from_cart: 'حذف از سبد خرید',
  begin_checkout: 'شروع ثبت سفارش', login: 'ورود به حساب', logout: 'خروج از حساب',
  profile_update: 'ویرایش پروفایل', address_created: 'ثبت نشانی', address_updated: 'ویرایش نشانی',
};
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};
const formatDuration = (value?: number | null) => {
  if (!value || value < 1000) return '';
  const seconds = Math.round(value / 1000);
  return seconds < 60 ? String(seconds) + ' ثانیه' : String(Math.floor(seconds / 60)) + ' دقیقه';
};

export default function CustomerActivitiesPanel() {
  const [items, setItems] = useState<CustomerActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const result = await coreRequest<{ items: CustomerActivity[] }>('/customer/activities');
      setItems(result.items || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دریافت فعالیت‌ها انجام نشد.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  return <section className="account-content-section">
    <header className="account-content-heading">
      <div><small>تاریخچه تعاملات</small><h2>فعالیت‌های من</h2><p>بازدیدها و تعاملات ثبت‌شده شما در وب‌سایت دهات.</p></div>
      <button type="button" className="account-refresh-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> به‌روزرسانی</button>
    </header>
    {error && <div className="account-panel-alert error">{error}</div>}
    {loading ? <div className="account-panel-loading"><LoaderCircle className="spin" size={22}/> در حال دریافت تاریخچه فعالیت...</div> : items.length === 0 ? (
      <div className="account-panel-empty"><Activity size={30}/><b>فعالیتی برای نمایش وجود ندارد</b><span>هنوز رویدادی به شناسه حساب شما متصل نشده است. پس از فعال‌سازی ثبت تعاملات، تاریخچه در این بخش نمایش داده می‌شود.</span></div>
    ) : <div className="account-activity-list">
      {items.map((item, index) => <article className="account-activity-item" key={item.eventName + '-' + item.occurredAt + '-' + index}>
        <span className="account-activity-icon"><Activity size={16}/></span>
        <div className="account-activity-copy"><b>{EVENT_LABELS[item.eventName] || item.eventName.replace(/_/g, ' ')}</b><small dir="ltr">{item.pagePath || '—'}</small></div>
        <div className="account-activity-time"><span><Clock3 size={12}/>{formatDate(item.occurredAt)}</span>{formatDuration(item.durationMs) && <small><Timer size={11}/>{formatDuration(item.durationMs)}</small>}</div>
      </article>)}
    </div>}
  </section>;
}
