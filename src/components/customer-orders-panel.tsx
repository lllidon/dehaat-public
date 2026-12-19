'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, CheckCircle2, LoaderCircle, Package, RefreshCw, ShoppingBag, Star, Wallet, Printer, ChevronLeft, ChevronRight } from 'lucide-react';
import { coreRequest } from '@/lib/core-api';
import CustomerInvoice, { type CustomerInvoiceData } from './customer-invoice';
import './customer-orders.css';

function DeliveryCode({orderCode, pickup}:{orderCode:string; pickup:boolean}) {
  const [code,setCode]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function reveal() {
    setBusy(true);setError('');
    try {const result=await coreRequest<{code:string}>('/customer/orders/'+encodeURIComponent(orderCode)+'/delivery-code');setCode(result.code);}
    catch(e){setError(e instanceof Error?e.message:'دریافت کد ناموفق بود.');}finally{setBusy(false);}
  }
  return <div className="account-order-wallet-action">
    <small>کد تحویل را فقط پس از دریافت کامل سفارش به {pickup ? 'تولیدکننده' : 'راننده'} بدهید.</small>
    {code?<b dir="ltr" style={{letterSpacing:'0.2em',fontSize:'1.2rem'}}>{code}</b>:<button type="button" onClick={()=>void reveal()} disabled={busy}>{busy?'در حال دریافت…':'نمایش کد تحویل'}</button>}
    {error&&<small role="alert">{error}</small>}
  </div>;
}

type CustomerOrder = {
  orderCode: string;
  channel: string;
  currencyCode: string;
  currency?: { name: string; symbol: string; decimals: number } | null;
  itemsCount: number;
  grandTotalMinor: number;
  placedAt: string;
  paymentMethod?: string | null;
  shippingMethod?: string | null;
  paymentTerms?: string | null;
  meta?: {
    orderStatus?: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
    shipmentStatus?: string;
    refundStatus?: string;
  } | null;
};

type ReviewPurchase = {
  orderCode: string;
  lineNo: number;
  orderPlacedAt: string;
  productId: string;
  productSlug?: string;
  productName: string;
  productSku?: string | null;
  imageUrl?: string | null;
  qualityLabel?: string;
  quantityMilli: number;
  unitName: string;
  sellerType: 'producer' | 'business';
  sellerId: string;
  sellerName: string;
  review?: {
    id: string;
    status: 'pending_review' | 'approved' | 'rejected' | 'hidden';
    rating: number;
    title: string;
    moderationNote?: string | null;
    createdAt: string;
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
const REVIEW_STATUS: Record<string, string> = {
  pending_review: 'در انتظار تأیید مدیریت',
  approved: 'نظر منتشر شده',
  rejected: 'نظر توسط مدیریت تأیید نشد',
  hidden: 'نظر از نمایش عمومی خارج شده',
};
const formatNumber = (value: number) => new Intl.NumberFormat('fa-IR').format(value || 0);
const formatMinor = (value: number, decimals = 0) => new Intl.NumberFormat('fa-IR', { maximumFractionDigits: Math.max(0, Math.min(6, decimals)) }).format((value || 0) / Math.pow(10, Math.max(0, Math.min(6, decimals))));
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

function ReviewPurchaseCard({ purchase, onSubmitted }: { purchase: ReviewPurchase; onSubmitted: () => void }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pros, setPros] = useState('');
  const [cons, setCons] = useState('');
  const [recommended, setRecommended] = useState(true);
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (title.trim().length < 3 || body.trim().length < 20) {
      setError('عنوان باید حداقل ۳ و متن نظر حداقل ۲۰ نویسه داشته باشد.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await coreRequest('/customer/reviews', {
        method: 'POST',
        body: JSON.stringify({
          orderCode: purchase.orderCode,
          lineNo: purchase.lineNo,
          rating,
          title: title.trim(),
          body: body.trim(),
          pros: pros.split(/[،,\n]/).map(value => value.trim()).filter(Boolean).slice(0, 5),
          cons: cons.split(/[،,\n]/).map(value => value.trim()).filter(Boolean).slice(0, 5),
          recommended,
          anonymous,
        }),
      });
      setOpen(false);
      onSubmitted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت نظر ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="account-review-purchase">
      <div className="account-review-purchase-head">
        <div>
          <b>{purchase.productName}</b>
          <small>{purchase.sellerType === 'producer' ? 'تولیدکننده' : 'کسب‌وکار'}: {purchase.sellerName}{purchase.qualityLabel ? ' · ' + purchase.qualityLabel : ''}</small>
        </div>
        {purchase.productSlug && <Link href={'/products/' + encodeURIComponent(purchase.productSlug)}>مشاهده محصول <ArrowLeft size={12}/></Link>}
      </div>
      {purchase.review ? (
        <div className="account-review-status">
          <span className={'account-review-status-pill ' + purchase.review.status}><CheckCircle2 size={12}/>{REVIEW_STATUS[purchase.review.status] || purchase.review.status}</span>
          <span>{'★'.repeat(Math.max(0, Math.min(5, purchase.review.rating)))} · {purchase.review.title}</span>
          {purchase.review.moderationNote && <small>{purchase.review.moderationNote}</small>}
        </div>
      ) : (
        <>
          {!open && <button type="button" className="account-review-open" onClick={() => setOpen(true)}><Star size={14}/> ثبت نظر و امتیاز برای این خرید</button>}
          {open && (
            <div className="account-review-editor">
              <div className="account-review-rating" aria-label="امتیاز از یک تا پنج">
                <span>امتیاز شما</span>
                <div>{[1, 2, 3, 4, 5].map(value => <button type="button" key={value} aria-label={value + ' ستاره'} aria-pressed={rating === value} onClick={() => setRating(value)}><Star size={21} fill={value <= rating ? 'currentColor' : 'none'}/></button>)}</div>
              </div>
              <label>عنوان نظر<input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} placeholder="مثلاً کیفیت و تازگی محصول"/></label>
              <label>توضیحات<textarea value={body} onChange={event => setBody(event.target.value)} maxLength={3000} rows={4} placeholder="تجربه واقعی خود از محصول خریداری‌شده را بنویسید."/></label>
              <label>نقاط قوت، با جداکننده ویرگول یا خط جدید<input value={pros} onChange={event => setPros(event.target.value)} maxLength={600} placeholder="کیفیت خوب، بسته‌بندی مناسب"/></label>
              <label>نقاط قابل بهبود<input value={cons} onChange={event => setCons(event.target.value)} maxLength={600} placeholder="ارسال دیرتر از زمان اعلام‌شده"/></label>
              <div className="account-review-options">
                <label><input type="checkbox" checked={recommended} onChange={event => setRecommended(event.target.checked)}/> این محصول را پیشنهاد می‌کنم</label>
                <label><input type="checkbox" checked={anonymous} onChange={event => setAnonymous(event.target.checked)}/> نظر من ناشناس نمایش داده شود</label>
              </div>
              {error && <div className="account-panel-alert error">{error}</div>}
              <div className="account-review-editor-actions">
                <button type="button" className="account-review-submit" onClick={() => void submit()} disabled={busy}>{busy ? <LoaderCircle className="spin" size={14}/> : <CheckCircle2 size={14}/>} ارسال برای تأیید مدیریت</button>
                <button type="button" className="account-review-cancel" onClick={() => { setOpen(false); setError(''); }}>انصراف</button>
              </div>
            </div>
          )}
        </>
      )}
    </article>
  );
}

const tabs = [
  {id:'active',label:'در حال انجام'}, {id:'completed',label:'تکمیل شده'},
  {id:'cancelled',label:'لغو شده'}, {id:'returned',label:'مرجوعی'},
] as const;
type OrderTab = typeof tabs[number]['id'];
type OrdersPage = {items:CustomerOrder[];counts:Record<OrderTab,number>;total:number;totalPages:number};

export default function CustomerOrdersPanel({ onBalanceChanged }: { onBalanceChanged?: () => void } = {}) {
  const [tab,setTab] = useState<OrderTab>('active');
  const [page,setPage] = useState(1);
  const [counts,setCounts] = useState<Record<OrderTab,number>>();
  const [total,setTotal] = useState(0);
  const [totalPages,setTotalPages] = useState(0);
  const [revision,setRevision] = useState(0);
  const [invoice,setInvoice] = useState<CustomerInvoiceData>();
  const [invoiceBusy,setInvoiceBusy] = useState('');
  const [invoiceError,setInvoiceError] = useState('');
  const invoiceRequest = useRef<AbortController|null>(null);
  const refresh = ()=>setRevision(n=>n+1);
  const [items, setItems] = useState<CustomerOrder[]>([]);
  const [purchases, setPurchases] = useState<ReviewPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [paymentNotice, setPaymentNotice] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');
  const [busyOrder, setBusyOrder] = useState('');

  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');setItems([]);
    coreRequest<OrdersPage>('/customer/orders?status='+tab+'&page='+page+'&pageSize=8',{signal:controller.signal})
      .then(result=>{
        if(controller.signal.aborted)return;
        setCounts(result.counts);setTotal(result.total);setTotalPages(result.totalPages);
        if(page>Math.max(1,result.totalPages)){setPage(Math.max(1,result.totalPages));return;}
        setItems(result.items);
      }).catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'دریافت سفارش‌ها انجام نشد.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[tab,page,revision]);
  useEffect(()=>{
    const controller=new AbortController();
    setReviewError('');
    coreRequest<{items:ReviewPurchase[]}>('/customer/reviews/purchases',{signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted)setPurchases(result.items||[]);})
      .catch(reason=>{if(!controller.signal.aborted)setReviewError(reason instanceof Error?reason.message:'دریافت سوابق نظرات ناموفق بود.');});
    return ()=>controller.abort();
  },[revision]);
  useEffect(()=>()=>invoiceRequest.current?.abort(),[]);
  async function openInvoice(orderCode:string) {
    invoiceRequest.current?.abort();
    const controller = new AbortController();
    invoiceRequest.current=controller;setInvoiceBusy(orderCode);setInvoiceError('');
    try {
      const data=await coreRequest<CustomerInvoiceData>('/customer/orders/'+encodeURIComponent(orderCode)+'/invoice',{signal:controller.signal});
      if(!controller.signal.aborted)setInvoice(data);
    } catch(reason) {
      if(!controller.signal.aborted)setInvoiceError(reason instanceof Error?reason.message:'دریافت فاکتور ناموفق بود.');
    } finally {if(!controller.signal.aborted)setInvoiceBusy('');}
  }

  const payFromWallet = async (orderCode: string) => {
    setBusyOrder(orderCode); setError(''); setPaymentNotice('');
    try {
      await coreRequest('/customer/orders/' + encodeURIComponent(orderCode) + '/pay-wallet', { method:'POST', body:'{}' });
      onBalanceChanged?.();
      setPaymentNotice('پرداخت سفارش با موفقیت از کیف پول انجام شد.');
      refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'پرداخت سفارش از کیف پول ناموفق بود.');
    } finally { setBusyOrder(''); }
  };

  return <section className="account-content-section">
    <header className="customer-orders-heading">
      <h3>لیست سفارشات</h3>
      <button type="button" className="account-refresh-button" onClick={refresh} disabled={loading}><RefreshCw size={14}/> به‌روزرسانی</button>
    </header>
    <nav className="customer-orders-tabs" aria-label="وضعیت سفارش">{tabs.map(option=>
      <button key={option.id} type="button" aria-pressed={tab===option.id} onClick={()=>{if(tab!==option.id){setLoading(true);setTab(option.id);setPage(1);setInvoiceError('');}}}>{option.label}{counts&&<small>{formatNumber(counts[option.id])}</small>}</button>
    )}</nav>
    {!loading && !error && total>0 && <div className="customer-orders-list-info">نمایش {formatNumber((page-1)*8+1)} تا {formatNumber(Math.min(page*8,total))} از {formatNumber(total)} سفارش</div>}
    {invoiceError && <div className="account-panel-alert error" role="alert">{invoiceError}</div>}
    {error && <div className="account-panel-alert error">{error}</div>}
    {reviewError && <div className="account-panel-alert error">{reviewError}</div>}
    {paymentNotice && <div className="account-panel-alert success">{paymentNotice}</div>}
    {reviewNotice && <div className="account-panel-alert success">{reviewNotice}</div>}
    {loading ? <div className="account-panel-loading"><LoaderCircle className="spin" size={22}/> در حال دریافت سفارش‌ها...</div> : error && items.length===0 ? null : items.length === 0 ? (
      <div className="account-panel-empty"><ShoppingBag size={30}/><b>سفارشی در این وضعیت وجود ندارد</b>{counts && Object.values(counts).every(count=>count===0) && <a href="/products">مشاهده محصولات <ArrowLeft size={14}/></a>}</div>
    ) : <div className="account-order-list">
      {items.map(order => {
        const status = order.meta?.orderStatus || 'pending_acceptance';
        const orderPurchases = purchases.filter(item => item.orderCode === order.orderCode);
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
          <div className="customer-order-print-row"><button type="button" disabled={Boolean(invoiceBusy)} onClick={()=>void openInvoice(order.orderCode)}>
            {invoiceBusy===order.orderCode?<LoaderCircle className="spin" size={15}/>:<Printer size={15}/>} مشاهده و چاپ فاکتور
          </button></div>
          {order.meta?.paymentStatus === 'paid'
            && ['accepted', 'preparing', 'ready_for_dispatch', 'in_fulfillment'].includes(status)
            && !['requested', 'approved', 'processing', 'partially_refunded', 'refunded'].includes(order.meta?.refundStatus ?? '')
            && ['customer_pickup', 'platform_express', 'platform_shared', 'platform_weekly', 'platform_logistics'].includes(order.shippingMethod ?? '')
            && <DeliveryCode orderCode={order.orderCode} pickup={order.shippingMethod === 'customer_pickup'} />}
          {orderPurchases.length > 0 && (
            <div className="account-order-review-items">
              <div className="account-order-review-heading"><b>نظرات خریدهای تحویل‌شده</b><small>هر نظر فقط به فروشنده همان سفارش متصل می‌شود.</small></div>
              {orderPurchases.map(purchase => <ReviewPurchaseCard key={purchase.orderCode + ':' + purchase.lineNo} purchase={purchase} onSubmitted={() => { setReviewNotice('نظر شما ثبت شد و پس از تأیید مدیریت منتشر می‌شود.'); refresh(); }}/>)}
            </div>
          )}
          {order.paymentMethod === 'wallet' && order.meta?.paymentStatus === 'pending' &&
            !['cancelled','rejected','closed','returned','return_requested'].includes(status) && (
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
    {!loading && !error && totalPages>1 && <nav className="customer-order-pagination" aria-label="صفحه‌بندی سفارشات">
      <button type="button" disabled={page===1} onClick={()=>{setLoading(true);setPage(p=>p-1);}}><ChevronRight size={15}/>قبلی</button>
      {Array.from({length:Math.min(5,totalPages)},(_,i)=>Math.min(Math.max(1,page-2),Math.max(1,totalPages-4))+i).map(n=>
        <button type="button" key={n} aria-label={'صفحه '+formatNumber(n)} aria-current={page===n?'page':undefined} onClick={()=>{if(n!==page){setLoading(true);setPage(n);}}}>{formatNumber(n)}</button>
      )}
      <button type="button" disabled={page===totalPages} onClick={()=>{setLoading(true);setPage(p=>p+1);}}>بعدی<ChevronLeft size={15}/></button>
    </nav>}
    {invoice && <CustomerInvoice invoice={invoice} orderStatus={ORDER_STATUS[invoice.meta?.orderStatus||'pending_acceptance']||'نامشخص'} paymentStatus={PAYMENT_STATUS[invoice.meta?.paymentStatus||'pending']||'نامشخص'} onClose={()=>setInvoice(undefined)}/>}
  </section>;
}
