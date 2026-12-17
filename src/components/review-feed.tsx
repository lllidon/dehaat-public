'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, LoaderCircle, MessageSquare, Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import { coreRequest } from '@/lib/core-api';

type SellerType = 'producer' | 'business';
type Review = {
  id: string;
  rating: number;
  title: string;
  body: string;
  pros: string[];
  cons: string[];
  recommended?: boolean | null;
  anonymous: boolean;
  reviewerName: string;
  productName: string;
  productSlug?: string | null;
  sellerType: SellerType;
  sellerId: string;
  sellerName: string;
  sellerCode?: string | null;
  createdAt: string;
};
type ReviewResponse = {
  summary: { count: number; averageRating: number; recommendedCount: number; distribution: Record<string, number> };
  items: Review[];
  total: number;
  page: number;
  limit: number;
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(date);
}
function Stars({ rating, size = 15 }: { rating: number; size?: number }) {
  return <span className="review-feed-stars" aria-label={rating + ' از ۵'}>
    {[1, 2, 3, 4, 5].map(value => <Star key={value} size={size} fill={value <= rating ? 'currentColor' : 'none'}/>)}
  </span>;
}
function sellerHref(review: Review) {
  const namePart = review.sellerName.trim().replace(/\s+/g, '-').replace(/[/?#%]/g, '').slice(0, 48) || 'seller';
  const idPart = review.sellerId.slice(-10) || 'seller';
  const params = new URLSearchParams({ name: review.sellerName, type: review.sellerType, sellerId: review.sellerId });
  if (review.sellerCode) params.set('code', review.sellerCode);
  return '/store/' + encodeURIComponent(review.sellerType + '-' + namePart + '-' + idPart) + '?' + params.toString();
}

export default function ReviewFeed({ productId, sellerType, sellerId }: {
  productId?: string;
  sellerType?: SellerType;
  sellerId?: string;
}) {
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [error, setError] = useState('');
  const isProduct = Boolean(productId);
  useEffect(() => {
    let active = true;
    const path = productId
      ? '/public/reviews/products/' + encodeURIComponent(productId)
      : sellerType && sellerId
        ? '/public/reviews/sellers/' + sellerType + '/' + encodeURIComponent(sellerId)
        : '';
    if (!path) {
      setData(null);
      setError('');
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setData(null);
    setError('');
    setMoreError('');
    coreRequest<ReviewResponse>(path + '?page=1&limit=10').then(result => {
      if (active) setData(result);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'دریافت نظرات ناموفق بود.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [productId, sellerType, sellerId]);

  async function loadMore() {
    if (!data || moreLoading) return;
    const path = productId
      ? '/public/reviews/products/' + encodeURIComponent(productId)
      : sellerType && sellerId
        ? '/public/reviews/sellers/' + sellerType + '/' + encodeURIComponent(sellerId)
        : '';
    if (!path) return;
    setMoreLoading(true);
    setMoreError('');
    try {
      const next = await coreRequest<ReviewResponse>(path + '?page=' + (data.page + 1) + '&limit=' + data.limit);
      setData(current => current ? { ...next, items: [...current.items, ...next.items] } : next);
    } catch (reason) {
      setMoreError(reason instanceof Error ? reason.message : 'دریافت نظرات بیشتر ناموفق بود.');
    } finally {
      setMoreLoading(false);
    }
  }

  const summary = data?.summary;
  return (
    <section className="review-feed store-detail-panel">
      <header className="review-feed-heading">
        <div>
          <small>تجربه خریداران واقعی</small>
          <h2>{isProduct ? 'نظرات و امتیازهای محصول' : 'نظرات و اعتبار فروشنده'}</h2>
          <p>{isProduct ? 'تمام نظرهای تأییدشده این محصول مشترک، از خرید نزد فروشندگان مختلف نمایش داده می‌شود.' : 'بازخوردهای تأییدشده مشتریان درباره خریدهای انجام‌شده از این فروشنده، مستقل از محصول.'}</p>
        </div>
        {summary && (
          <div className="review-feed-score">
            <strong>{summary.averageRating.toLocaleString('fa-IR', { maximumFractionDigits: 1 })}</strong>
            <Stars rating={Math.round(summary.averageRating || 0)} size={16}/>
            <small>{summary.count.toLocaleString('fa-IR')} نظر تأییدشده</small>
          </div>
        )}
      </header>

      {summary && summary.count > 0 && (
        <div className="review-feed-distribution">
          {[5, 4, 3, 2, 1].map(value => {
            const count = Number(summary.distribution[String(value)] || 0);
            const width = summary.count ? count / summary.count * 100 : 0;
            return <div key={value}><small>{value} ستاره</small><span><i style={{ width: width + '%' }}/></span><b>{count.toLocaleString('fa-IR')}</b></div>;
          })}
        </div>
      )}

      {loading && <div className="review-feed-state"><LoaderCircle className="spin" size={20}/> در حال دریافت نظرات تأییدشده...</div>}
      {!loading && error && <div className="review-feed-state error">{error}</div>}
      {!loading && !error && (!data || data.items.length === 0) && (
        <div className="review-feed-state"><MessageSquare size={22}/><b>هنوز نظری منتشر نشده است.</b><span>نظرها پس از خرید واقعی و تأیید مدیریت در این بخش نمایش داده می‌شوند.</span></div>
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <div className="review-feed-list">
          {data.items.map(review => (
            <article className="review-feed-card" key={review.id}>
              <div className="review-feed-card-top">
                <div><strong>{review.reviewerName}</strong><small>{formatDate(review.createdAt)}</small></div>
                <Stars rating={review.rating}/>
              </div>
              <h3>{review.title}</h3>
              <p>{review.body}</p>
              {review.pros.length > 0 && <div className="review-feed-points positive"><b><ThumbsUp size={13}/> نقاط قوت</b><span>{review.pros.join(' · ')}</span></div>}
              {review.cons.length > 0 && <div className="review-feed-points negative"><b><ThumbsDown size={13}/> قابل بهبود</b><span>{review.cons.join(' · ')}</span></div>}
              <div className="review-feed-card-foot">
                {isProduct
                  ? <Link href={sellerHref(review)}>{review.sellerType === 'producer' ? 'خرید از تولیدکننده' : 'خرید از کسب‌وکار'}: {review.sellerName}</Link>
                  : review.productSlug
                    ? <Link href={'/products/' + encodeURIComponent(review.productSlug)}>محصول خریداری‌شده: {review.productName}</Link>
                    : <span>محصول خریداری‌شده: {review.productName}</span>}
                {review.recommended === true && <span className="review-feed-recommended"><CheckCircle2 size={12}/> پیشنهاد می‌کنم</span>}
                {review.recommended === false && <span className="review-feed-not-recommended">پیشنهاد نمی‌کنم</span>}
              </div>
            </article>
          ))}
        </div>
      )}
      {!loading && !error && moreError && <div className="review-feed-state error">{moreError}</div>}
      {!loading && !error && data && data.total > data.items.length && (
        <button type="button" className="review-feed-load-more" onClick={() => void loadMore()} disabled={moreLoading}>
          {moreLoading ? <LoaderCircle className="spin" size={14}/> : null}
          {moreLoading ? 'در حال دریافت...' : 'نمایش نظرات بیشتر'}
        </button>
      )}
    </section>
  );
}
