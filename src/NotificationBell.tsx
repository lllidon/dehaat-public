import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';
import './notification-bell.css';

type Target = 'orders' | 'memberAccess' | 'catalog' | 'productReviews';
type Notice = { id: string; kind: string; target: Target; reference: string; summary?: string; occurredAt: string; read: boolean };
type Page = { items: Notice[]; total: number; limit: number; unreadCount: number };
const defaultPage: Page = { items: [], total: 0, limit: 20, unreadCount: 0 };
const titles: Record<string, [string, string]> = {
  'order.seller_missing': ['سفارش بدون فروشنده قابل شناسایی', 'Order seller missing'],
  'order.cancelled': ['سفارش لغو شد', 'Order cancelled'],
  'order.rejected': ['سفارش رد شد', 'Order rejected'],
  'order.return_requested': ['درخواست مرجوعی سفارش', 'Order return requested'],
  'upgrade.submitted': ['درخواست جدید ارتقای حساب', 'New account upgrade request'],
  'catalog.submitted': ['درخواست تعریف محصول جدید', 'New catalog product request'],
  'producer_profile.submitted': ['پروفایل تولیدکننده ارسال شد', 'Producer profile submitted'],
  'review.submitted': ['نظر جدید در صف بررسی', 'New product review'],
  'payment.submitted': ['مدرک پرداخت ثبت شد', 'Payment evidence submitted'],
  'payment.failed': ['پرداخت ناموفق', 'Payment failed'],
  'refund.requested': ['درخواست بازپرداخت', 'Refund requested'],
  'refund.failed': ['بازپرداخت ناموفق', 'Refund failed'],
  'shipment.failed': ['ارسال سفارش ناموفق', 'Shipment failed'],
};
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export default function NotificationBell({ session, language, navigate }: {
  session: AuthSession; language: Language; navigate: (target: Target, kind: string, reference: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [data, setData] = useState<Page>(defaultPage);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const fa = language === 'fa';
  const tr = (a: string, b: string) => fa ? a : b;
  const fmt = (n: number) => n.toLocaleString(fa ? 'fa-IR' : 'en-US');
  const request = useCallback(async (path: string, method = 'GET') => {
    const result = await fetch(API_BASE + '/panel/notifications' + path, {
      method, cache: 'no-store', headers: { Authorization: 'Bearer ' + session.accessToken, Accept: 'application/json' },
    });
    if (!result.ok) throw new Error('HTTP ' + result.status);
    return result.json();
  }, [session.accessToken]);
  const refresh = useCallback(async () => {
    const current = ++seq.current;
    try {
      const result: Page = await request('?page=' + page + '&unread=' + unreadOnly);
      if (current !== seq.current) return;
      setData(result); setLoaded(true); setLoadError('');
      if (page > 1 && !result.items.length) setPage(page - 1);
    } catch {
      if (current === seq.current) setLoadError('unavailable');
    }
  }, [request, page, unreadOnly]);
  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => { if (!document.hidden && !busy) void refresh(); }, 15000);
    return () => { window.clearInterval(id); seq.current++; };
  }, [refresh, busy]);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); };
  }, []);

  async function mark(item?: Notice, go = false) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await request(item ? '/' + encodeURIComponent(item.id) + '/read' : '/read-all', 'POST');
      await refresh();
      if (item && go) { setOpen(false); navigate(item.target, item.kind, item.reference); }
    } catch { setError('failed'); }
    finally { setBusy(false); }
  }

  return <div className="notification-bell" ref={root}>
    <button type="button" className="top-icon notification-trigger" title={tr('اعلان‌ها', 'Notifications')} aria-label={tr('اعلان‌ها', 'Notifications') + (data.unreadCount ? ' — ' + fmt(data.unreadCount) : '')} aria-expanded={open} onClick={() => { setOpen(!open); setError(''); if (!open) { setPage(1); void refresh(); } }}>
      <Bell size={20}/>{data.unreadCount > 0 && <span className="notification-count">{data.unreadCount > 99 ? tr('۹۹+', '99+') : fmt(data.unreadCount)}</span>}
    </button>
    {open && <section className="notification-popover" aria-label={tr('مرکز اعلان‌ها', 'Notification center')}>
      <header><strong>{tr('اعلان‌ها', 'Notifications')}</strong><button className="notification-icon" type="button" aria-label={tr('بستن', 'Close')} onClick={() => setOpen(false)}><X size={18}/></button></header>
      <div className="notification-toolbar">
        <button className="notification-link" type="button" onClick={() => { setUnreadOnly(!unreadOnly); setPage(1); }}>{unreadOnly ? tr('نمایش همه', 'Show all') : tr('فقط خوانده‌نشده', 'Unread only')}</button>
        <button className="notification-link" disabled={busy || !data.unreadCount} onClick={() => void mark()}><CheckCheck size={15}/>{tr('خواندن همه', 'Mark all read')}</button>
      </div>
      {loadError && <p role="alert" className="notification-error">{tr('دریافت اعلان‌ها ناموفق بود.', 'Notifications unavailable.')} <button className="notification-link" onClick={() => void refresh()}>{tr('تلاش دوباره', 'Retry')}</button></p>}
      <div className="notification-list">
        {!loaded && !loadError ? <p className="notification-empty">{tr('در حال دریافت اعلان‌ها…', 'Loading notifications…')}</p> : loaded && !data.items.length ? <p className="notification-empty">{tr('اعلانی برای نمایش نیست.', 'No notifications to display.')}</p> : data.items.map(item => <article className={'notification-row' + (!item.read ? ' unread' : '')} key={item.id}>
          <button className="notification-row-main" disabled={busy} onClick={() => void mark(item, true)}>
            <strong>{titles[item.kind]?.[fa ? 0 : 1] ?? tr('رویداد جدید', 'New event')}</strong>
            {item.summary && <span>{item.summary}</span>}<span dir="ltr">{item.reference}</span>
            <small>{new Date(item.occurredAt).toLocaleString(fa ? 'fa-IR' : 'en-US')}</small>
          </button>
          {!item.read && <button className="notification-icon" disabled={busy} title={tr('خوانده‌شده', 'Mark read')} aria-label={tr('علامت‌گذاری به عنوان خوانده‌شده', 'Mark as read')} onClick={() => void mark(item)}><CheckCheck size={16}/></button>}
        </article>)}
      </div>
      {data.total > data.limit && <footer>
        <button className="notification-icon" disabled={page === 1 || busy} onClick={() => setPage(page - 1)} aria-label={tr('صفحه قبلی', 'Previous page')}>{fa ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}</button>
        <span>{tr('صفحه', 'Page')} {fmt(page)} / {fmt(Math.ceil(data.total / data.limit))}</span>
        <button className="notification-icon" disabled={page * data.limit >= data.total || busy} onClick={() => setPage(page + 1)} aria-label={tr('صفحه بعد', 'Next page')}>{fa ? <ChevronLeft size={16}/> : <ChevronRight size={16}/>}</button>
      </footer>}
      {error && <p className="notification-error" role="alert">{tr('تغییر وضعیت اعلان ناموفق بود؛ دوباره تلاش کنید.', 'Could not update notification. Try again.')}</p>}
    </section>}
  </div>;
}
