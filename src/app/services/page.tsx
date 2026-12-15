import type { Metadata } from 'next';
import { BadgeCheck, Building2, CalendarClock, MapPin, Search, Truck, UserRound, Wallet } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'خدمات دهات | سرویس‌دهندگان تأییدشده',
  description: 'مشاهده خدمات حمل‌ونقل، بازرسی، برداشت، انبارداری و خدمات تخصصی ارائه‌شده توسط سرویس‌دهندگان تأییدشده دهات.',
};

type Listing = {
  _id: string;
  serviceCode: string;
  title: string;
  description?: string;
  pricingModel: string;
  amountMinor?: number | null;
  minimumAmountMinor?: number | null;
  currencyCode: string;
  unitCode?: string;
  minimumQuantity?: number;
  maximumQuantity?: number;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  provider?: {
    displayName: string;
    providerKind: string;
    providerCategory: string;
    serviceAreas?: Array<{ provinceCode?: string; cityCode?: string; zoneCode?: string }>;
    biography?: string;
  };
};

const SERVICE_API_URL = (process.env.SERVICE_API_URL || 'http://localhost:5030/api').replace(/\/+$/, '');
const pricingLabels: Record<string,string> = {
  fixed:'مبلغ ثابت', hourly:'ساعتی', daily:'روزانه', per_km:'به ازای کیلومتر',
  per_ton:'به ازای تن', per_volume:'حجمی', per_hectare:'به ازای هکتار',
  per_job:'به ازای مأموریت', negotiable:'توافقی',
};
const categoryLabels: Record<string,string> = {
  transport:'حمل‌ونقل', producer:'تولیدکننده', inspector:'بازرسی و نظارت',
  specialist:'خدمات تخصصی', warehouse:'انبارداری و سردخانه', general:'عمومی',
};
const money = (amount?:number|null, currency='IRR') => amount == null
  ? 'توافقی'
  : new Intl.NumberFormat('fa-IR').format(amount) + (currency === 'IRR' ? ' ریال' : ' ' + currency);

async function getListings(): Promise<Listing[]> {
  try {
    const response = await fetch(SERVICE_API_URL + '/public/service-listings?limit=100', { cache: 'no-store' });
    if (!response.ok) return [];
    const payload = await response.json();
    return Array.isArray(payload?.items) ? payload.items : [];
  } catch {
    return [];
  }
}

export default async function ServicesPage() {
  const listings = await getListings();
  return <main className="service-directory">
    <section className="service-directory-hero">
      <div className="container">
        <span className="service-directory-kicker"><BadgeCheck size={16}/> سرویس‌دهندگان تأییدشده دهات</span>
        <h1>خدمات موردنیاز زنجیره تولید تا بازار</h1>
        <p>ارائه‌دهندگان احرازصلاحیت‌شده را بر اساس نوع خدمت، محدوده فعالیت و شرایط قیمت‌گذاری بررسی کنید.</p>
        <div className="service-directory-actions"><a className="button button-primary" href="/login">ورود برای ثبت درخواست خدمت</a><a className="button button-outline" href="#service-listings">مشاهده خدمات</a></div>
        <div className="service-directory-stats"><span><Truck size={18}/> حمل‌ونقل و لجستیک</span><span><BadgeCheck size={18}/> احراز صلاحیت</span><span><Wallet size={18}/> قیمت شفاف یا توافقی</span></div>
      </div>
    </section>
    <section className="container service-directory-content" id="service-listings">
      <div className="service-directory-heading"><div><small>فهرست خدمات فعال</small><h2>خدمات قابل ارائه</h2><p>{new Intl.NumberFormat('fa-IR').format(listings.length)} خدمت فعال در فهرست عمومی دهات</p></div></div>
      {listings.length ? <div className="service-listing-grid">{listings.map(listing=><article className="service-listing-card" key={listing._id}>
        <div className="service-listing-card-top"><span className="service-category">{categoryLabels[listing.provider?.providerCategory||'general']||'خدمات دهات'}</span><span className="service-verified"><BadgeCheck size={14}/> تأییدشده</span></div>
        <h3>{listing.title}</h3>
        <p>{listing.description || 'ارائه خدمت در محدوده فعالیت ثبت‌شده سرویس‌دهنده.'}</p>
        <div className="service-provider"><span>{listing.provider?.providerKind==='organization'?<Building2 size={17}/>:<UserRound size={17}/>}</span><div><strong>{listing.provider?.displayName || 'سرویس‌دهنده دهات'}</strong><small>{categoryLabels[listing.provider?.providerCategory||'general']||'ارائه‌دهنده خدمات'}</small></div></div>
        <div className="service-listing-details">
          <div><small>مدل قیمت</small><strong>{pricingLabels[listing.pricingModel]||listing.pricingModel}</strong></div>
          <div><small>قیمت پایه</small><strong>{money(listing.amountMinor,listing.currencyCode)}</strong></div>
          {listing.unitCode&&<div><small>واحد</small><strong>{listing.unitCode}</strong></div>}
          {listing.minimumAmountMinor!=null&&<div><small>حداقل هزینه</small><strong>{money(listing.minimumAmountMinor,listing.currencyCode)}</strong></div>}
        </div>
        <div className="service-listing-footer"><span><MapPin size={14}/>{(listing.provider?.serviceAreas||[]).map(area=>[area.provinceCode,area.cityCode].filter(Boolean).join(' / ')||area.zoneCode).filter(Boolean).join('، ')||'محدوده ثبت‌شده'}</span><a href="/login">ثبت درخواست <span>←</span></a></div>
        {listing.effectiveTo&&<small className="service-validity"><CalendarClock size={13}/> اعتبار قیمت تا {new Date(listing.effectiveTo).toLocaleDateString('fa-IR')}</small>}
      </article>)}</div> : <div className="service-directory-empty"><Search size={30}/><h3>در حال حاضر خدمت فعالی برای نمایش وجود ندارد</h3><p>پس از تأیید صلاحیت و انتشار خدمات توسط ارائه‌دهندگان، فهرست در این صفحه نمایش داده می‌شود.</p><a className="button button-primary" href="/login">ورود به دهات</a></div>}
    </section>
  </main>;
}
