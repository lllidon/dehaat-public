import { useCallback, useEffect, useState } from 'react';
import {
  Check, CheckCircle2, EyeOff, MessageSquare, Pencil, RefreshCw, Search, ShieldAlert, Star, ThumbsDown, ThumbsUp, X,
} from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';
import './product-reviews.css';

type ReviewRow = {
  _id: string;
  orderCode: string;
  lineNo: number;
  customerId: string;
  reviewerNameSnapshot?: string | null;
  anonymous: boolean;
  productName: string;
  productSlug?: string;
  sellerType: 'producer' | 'business';
  sellerId: string;
  sellerName: string;
  rating: number;
  title: string;
  body: string;
  pros?: string[];
  cons?: string[];
  recommended?: boolean | null;
  status: string;
  moderationNote?: string | null;
  createdAt: string;
  editHistory?: unknown[];
  moderationHistory?: unknown[];
};
type PageResult = { items: ReviewRow[]; total: number; page: number; limit: number; pages: number };
type Draft = { rating: number; title: string; body: string; pros: string; cons: string; recommended: boolean | null; anonymous: boolean; note: string };
type ModerationTarget = { row: ReviewRow; status: 'approved' | 'rejected' | 'hidden' | 'pending_review' } | null;

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const statusLabels: Record<string, [string, string]> = {
  pending_review: ['در انتظار بررسی', 'Pending review'],
  approved: ['تأیید و منتشر شده', 'Approved'],
  rejected: ['رد شده', 'Rejected'],
  hidden: ['مخفی شده', 'Hidden'],
};
const date = (value?: string, language: Language = 'fa') => value ? new Date(value).toLocaleString(language === 'fa' ? 'fa-IR' : 'en-US') : '—';
const tr = (language: Language, fa: string, en: string) => language === 'fa' ? fa : en;
const splitList = (value: string) => value.split(/[،,\n]/).map(item => item.trim()).filter(Boolean).slice(0, 5);

async function request(path: string, token: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('Content-Type', 'application/json');
  headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(API_BASE + path, { ...init, headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('، ') : payload?.message || payload?.error || ('HTTP ' + response.status);
    throw new Error(String(message));
  }
  return payload;
}

function ReviewStars({ rating }: { rating: number }) {
  return <span className="product-review-stars">{[1, 2, 3, 4, 5].map(value => <Star key={value} size={14} fill={value <= rating ? 'currentColor' : 'none'}/>)}</span>;
}

export default function ProductReviewsManagement({ session, language }: { session: AuthSession; language: Language }) {
  const [rows, Rows] = useState<ReviewRow[]>([]);
  const [status, Status] = useState('pending_review');
  const [query, Query] = useState('');
  const [page, Page] = useState(1);
  const [total, Total] = useState(0);
  const [loading, Loading] = useState(true);
  const [busy, Busy] = useState(false);
  const [error, ErrorText] = useState('');
  const [notice, Notice] = useState('');
  const [editing, Editing] = useState<ReviewRow | null>(null);
  const [draft, DraftState] = useState<Draft | null>(null);
  const [moderation, Moderation] = useState<ModerationTarget>(null);
  const [moderationNote, ModerationNote] = useState('');
  const tx = (fa: string, en: string) => tr(language, fa, en);

  const load = useCallback(async () => {
    Loading(true);
    ErrorText('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '30', status });
      if (query.trim()) params.set('search', query.trim());
      const result = await request('/panel/product-reviews?' + params.toString(), session.accessToken) as PageResult;
      Rows(Array.isArray(result.items) ? result.items : []);
      Total(Number(result.total || 0));
    } catch (reason) {
      ErrorText(reason instanceof Error ? reason.message : tx('دریافت نظرات ناموفق بود.', 'Could not load reviews.'));
      Rows([]);
    } finally {
      Loading(false);
    }
  }, [session.accessToken, status, query, page, language]);
  useEffect(() => { void load(); }, [load]);

  const startEdit = (row: ReviewRow) => {
    Editing(row);
    DraftState({
      rating: row.rating,
      title: row.title,
      body: row.body,
      pros: (row.pros || []).join('، '),
      cons: (row.cons || []).join('، '),
      recommended: row.recommended ?? null,
      anonymous: row.anonymous,
      note: '',
    });
  };

  async function saveEdit() {
    if (!editing || !draft) return;
    if (draft.note.trim().length < 3) {
      ErrorText(tx('برای ویرایش مدیریتی، دلیل تغییر را وارد کنید.', 'An edit reason is required.'));
      return;
    }
    Busy(true);
    ErrorText('');
    Notice('');
    try {
      await request('/panel/product-reviews/' + encodeURIComponent(editing._id), session.accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          rating: draft.rating,
          title: draft.title.trim(),
          body: draft.body.trim(),
          pros: splitList(draft.pros),
          cons: splitList(draft.cons),
          recommended: draft.recommended,
          anonymous: draft.anonymous,
          note: draft.note.trim(),
        }),
      });
      Notice(tx('نظر با ثبت سابقه ویرایش به‌روزرسانی شد.', 'Review updated and edit history recorded.'));
      Editing(null);
      DraftState(null);
      await load();
    } catch (reason) {
      ErrorText(reason instanceof Error ? reason.message : tx('ویرایش نظر ناموفق بود.', 'Review edit failed.'));
    } finally {
      Busy(false);
    }
  }

  async function confirmModeration() {
    if (!moderation) return;
    if ((moderation.status === 'rejected' || moderation.status === 'hidden') && !moderationNote.trim()) {
      ErrorText(tx('برای رد یا مخفی‌سازی، درج توضیح الزامی است.', 'A note is required to reject or hide a review.'));
      return;
    }
    Busy(true);
    ErrorText('');
    Notice('');
    try {
      await request('/panel/product-reviews/' + encodeURIComponent(moderation.row._id) + '/moderate', session.accessToken, {
        method: 'POST',
        body: JSON.stringify({ status: moderation.status, ...(moderationNote.trim() ? { note: moderationNote.trim() } : {}) }),
      });
      Notice(tx('وضعیت انتشار نظر ثبت شد.', 'Review moderation status saved.'));
      Moderation(null);
      ModerationNote('');
      await load();
    } catch (reason) {
      ErrorText(reason instanceof Error ? reason.message : tx('ثبت نتیجه بررسی ناموفق بود.', 'Moderation failed.'));
    } finally {
      Busy(false);
    }
  }

  const pageCount = Math.max(1, Math.ceil(total / 30));
  return <div className="content list-page product-reviews-page">
    <div className="crumb">{tx('خانه ‹ مدیریت پلتفرم ‹ عملیات ‹ ', 'Home ‹ Platform management ‹ Operations ‹ ')}<b>{tx('نظرات و امتیازها', 'Product reviews')}</b></div>
    <div className="page-title">
      <div><small>{tx('محتوای ثبت‌شده از خریدهای واقعی', 'Verified purchase feedback')}</small><h1>{tx('مدیریت نظرات و امتیازها', 'Product reviews and ratings')}</h1><p>{tx('بررسی، ویرایش و انتشار نظرهای مشتریان برای محصول مشترک و فروشنده دقیق همان سفارش.', 'Moderate customer reviews against the shared product and the exact seller on each order.')}</p></div>
      <button className="outline" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/>{tx('بروزرسانی', 'Refresh')}</button>
    </div>
    {error && <div className="product-review-alert error"><ShieldAlert size={15}/>{error}<button onClick={() => ErrorText('')}><X size={14}/></button></div>}
    {notice && <div className="product-review-alert success"><CheckCircle2 size={15}/>{notice}<button onClick={() => Notice('')}><X size={14}/></button></div>}
    <section className="product-review-toolbar">
      <div className="product-review-search"><Search size={16}/><input value={query} onChange={event => { Query(event.target.value); Page(1); }} placeholder={tx('جستجوی محصول، فروشنده، سفارش یا متن نظر', 'Search product, seller, order or review text')}/></div>
      <div className="product-review-filters">
        {[['pending_review','در انتظار بررسی'],['approved','منتشرشده'],['rejected','ردشده'],['hidden','مخفی‌شده'],['all','همه']].map(([value,label]) =>
          <button type="button" key={value} className={status === value ? 'active' : ''} onClick={() => { Status(value); Page(1); }}>{tx(label, value === 'pending_review' ? 'Pending' : value === 'approved' ? 'Approved' : value === 'rejected' ? 'Rejected' : value === 'hidden' ? 'Hidden' : 'All')}</button>
        )}
      </div>
    </section>
    <div className="product-review-results"><span>{tx('تعداد نتایج', 'Results')}: <b>{total.toLocaleString(language === 'fa' ? 'fa-IR' : 'en-US')}</b></span><span>{tx('هر قلم سفارش حداکثر یک نظر دارد.', 'One review is allowed per purchased order line.')}</span></div>
    {loading ? <div className="product-review-state"><RefreshCw className="spin" size={22}/>{tx('در حال دریافت نظرات...', 'Loading reviews...')}</div>
      : rows.length === 0 ? <div className="product-review-state"><MessageSquareIcon/>{tx('نظری با این فیلتر پیدا نشد.', 'No reviews found for this filter.')}</div>
      : <div className="product-review-list">
        {rows.map(row => <article className="product-review-card" key={row._id}>
          <header>
            <div><span className={'product-review-status ' + row.status}>{tx(statusLabels[row.status]?.[0] || row.status, statusLabels[row.status]?.[1] || row.status)}</span><small>{date(row.createdAt, language)}</small></div>
            <div className="product-review-rating"><b>{row.rating.toLocaleString('fa-IR')}/۵</b><ReviewStars rating={row.rating}/></div>
          </header>
          <div className="product-review-identities">
            <div><small>{tx('محصول مشترک', 'Shared product')}</small><b>{row.productName}</b></div>
            <div><small>{tx('فروشنده ثبت‌شده در سفارش', 'Seller on order')}</small><b>{row.sellerName}</b><span>{row.sellerType === 'producer' ? tx('تولیدکننده', 'Producer') : tx('کسب‌وکار', 'Business')}</span></div>
            <div><small>{tx('مشتری', 'Customer')}</small><b>{row.anonymous ? tx('خریدار ناشناس', 'Anonymous buyer') : row.reviewerNameSnapshot || row.customerId}</b><span>{row.orderCode} · {tx('قلم', 'Line')} {row.lineNo}</span></div>
          </div>
          <h3>{row.title}</h3>
          <p className="product-review-body">{row.body}</p>
          {(row.pros?.length || row.cons?.length) ? <div className="product-review-points">
            {row.pros?.length ? <span><ThumbsUp size={13}/>{row.pros.join(' · ')}</span> : null}
            {row.cons?.length ? <span><ThumbsDown size={13}/>{row.cons.join(' · ')}</span> : null}
          </div> : null}
          <footer>
            <small>{tx('سوابق ویرایش', 'Edits')}: {row.editHistory?.length || 0} · {tx('سوابق بررسی', 'Moderation')}: {row.moderationHistory?.length || 0}</small>
            <div>
              <button type="button" className="edit" onClick={() => startEdit(row)}><Pencil size={13}/>{tx('ویرایش', 'Edit')}</button>
              {row.status !== 'approved' && <button type="button" className="approve" onClick={() => { Moderation({row,status:'approved'}); ModerationNote(''); }}><Check size={13}/>{tx('تأیید و انتشار', 'Approve')}</button>}
              {row.status !== 'rejected' && <button type="button" className="reject" onClick={() => { Moderation({row,status:'rejected'}); ModerationNote(''); }}><X size={13}/>{tx('رد نظر', 'Reject')}</button>}
              {row.status === 'approved' && <button type="button" className="hide" onClick={() => { Moderation({row,status:'hidden'}); ModerationNote(''); }}><EyeOff size={13}/>{tx('مخفی‌سازی', 'Hide')}</button>}
            </div>
          </footer>
        </article>)}
      </div>}
    {pageCount > 1 && <div className="product-review-pagination"><button disabled={page <= 1 || loading} onClick={() => Page(value => value - 1)}>{tx('قبلی', 'Previous')}</button><span>{page.toLocaleString('fa-IR')} / {pageCount.toLocaleString('fa-IR')}</span><button disabled={page >= pageCount || loading} onClick={() => Page(value => value + 1)}>{tx('بعدی', 'Next')}</button></div>}

    {editing && draft && <div className="product-review-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) { Editing(null); DraftState(null); } }}>
      <section className="product-review-modal">
        <header><div><small>{tx('ویرایش مدیریتی', 'Administrative edit')}</small><h2>{tx('ویرایش نظر مشتری', 'Edit customer review')}</h2></div><button onClick={() => { Editing(null); DraftState(null); }}><X size={17}/></button></header>
        <div className="product-review-modal-context"><b>{editing.productName}</b><span>{editing.sellerName} · {editing.orderCode}</span></div>
        <label>{tx('امتیاز', 'Rating')}<select value={draft.rating} onChange={event => DraftState({ ...draft, rating: Number(event.target.value) })}>{[5,4,3,2,1].map(value => <option key={value} value={value}>{value} / 5</option>)}</select></label>
        <label>{tx('عنوان', 'Title')}<input value={draft.title} onChange={event => DraftState({ ...draft, title: event.target.value })}/></label>
        <label>{tx('متن نظر', 'Review text')}<textarea rows={5} value={draft.body} onChange={event => DraftState({ ...draft, body: event.target.value })}/></label>
        <label>{tx('نقاط قوت', 'Pros')}<input value={draft.pros} onChange={event => DraftState({ ...draft, pros: event.target.value })}/></label>
        <label>{tx('نقاط قابل بهبود', 'Cons')}<input value={draft.cons} onChange={event => DraftState({ ...draft, cons: event.target.value })}/></label>
        <div className="product-review-checks">
          <label><input type="checkbox" checked={draft.recommended === true} onChange={event => DraftState({ ...draft, recommended: event.target.checked })}/>{tx('پیشنهاد می‌شود', 'Recommended')}</label>
          <label><input type="checkbox" checked={draft.anonymous} onChange={event => DraftState({ ...draft, anonymous: event.target.checked })}/>{tx('نمایش ناشناس', 'Anonymous')}</label>
        </div>
        <label>{tx('دلیل ویرایش (برای ثبت سابقه)', 'Edit reason (required for audit)')}<textarea rows={2} value={draft.note} onChange={event => DraftState({ ...draft, note: event.target.value })}/></label>
        <footer><button className="cancel" onClick={() => { Editing(null); DraftState(null); }}>{tx('انصراف', 'Cancel')}</button><button className="save" disabled={busy} onClick={() => void saveEdit()}><Check size={14}/>{tx('ذخیره تغییرات', 'Save changes')}</button></footer>
      </section>
    </div>}

    {moderation && <div className="product-review-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) Moderation(null); }}>
      <section className="product-review-modal compact">
        <header><div><small>{tx('گردش‌کار مدیریت', 'Moderation workflow')}</small><h2>{moderation.status === 'approved' ? tx('تأیید و انتشار نظر', 'Approve review') : moderation.status === 'hidden' ? tx('مخفی‌سازی نظر', 'Hide review') : tx('رد نظر', 'Reject review')}</h2></div><button onClick={() => Moderation(null)}><X size={17}/></button></header>
        <div className="product-review-modal-context"><b>{moderation.row.title}</b><span>{moderation.row.sellerName} · {moderation.row.orderCode}</span></div>
        <label>{tx('توضیح مدیریتی', 'Moderation note')}<textarea rows={3} value={moderationNote} onChange={event => ModerationNote(event.target.value)} placeholder={tx('برای رد یا مخفی‌سازی الزامی است.', 'Required for rejection or hiding.')}/></label>
        <footer><button className="cancel" onClick={() => Moderation(null)}>{tx('انصراف', 'Cancel')}</button><button className="save" disabled={busy} onClick={() => void confirmModeration()}><Check size={14}/>{tx('ثبت تصمیم', 'Confirm')}</button></footer>
      </section>
    </div>}
  </div>;
}

function MessageSquareIcon() {
  return <MessageSquare size={24}/>;
}
