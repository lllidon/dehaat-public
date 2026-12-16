import type { Metadata } from 'next';
import { ArrowLeft, BadgeCheck, Sprout, Store, Truck, Users } from 'lucide-react';
import SiteHeader from '@/components/site-header';

export const metadata: Metadata = {
  title: 'درباره دهات',
  description: 'آشنایی با بازار دهات و ارتباط میان تولیدکنندگان، کسب‌وکارها، مشتریان و سرویس‌دهندگان.',
};

export default function AboutPage() {
  return (
    <>
      <SiteHeader/>
      <main className="container section-block" style={{ minHeight: '65vh', paddingTop: 45 }}>
        <nav className="store-breadcrumb" aria-label="مسیر صفحه">
          <a href="/">صفحه اصلی</a><span>/</span><span aria-current="page">درباره دهات</span>
        </nav>
        <section className="join-banner" style={{ minHeight: 190, marginTop: 24 }}>
          <div className="field-art"><span>🌱</span><span>🌾</span><span>🚜</span></div>
          <div className="join-copy">
            <small>درباره دهات</small>
            <h1>از مزرعه تا سفره‌ی شما</h1>
            <p>دهات بستری برای پیوند تولیدکنندگان، کسب‌وکارها، مشتریان و سرویس‌دهندگان در زنجیره تأمین است.</p>
          </div>
        </section>
        <section className="trust-strip" style={{ marginTop: 24 }}>
          <div><span><Sprout size={24}/></span><section><b>ارتباط با تولید</b><small>دسترسی به عرضه تولیدکنندگان</small></section></div>
          <div><span><Store size={24}/></span><section><b>بازار کسب‌وکارها</b><small>عرضه محصولات و مدیریت فروش</small></section></div>
          <div><span><Truck size={24}/></span><section><b>خدمات و لجستیک</b><small>اتصال به سرویس‌دهندگان</small></section></div>
          <div><span><Users size={24}/></span><section><b>تجربه مشتری</b><small>ثبت و پیگیری سفارش‌ها</small></section></div>
        </section>
        <section className="section-block" style={{ paddingInline: 0 }}>
          <div className="section-title">
            <div>
              <small><BadgeCheck size={13}/> رویکرد دهات</small>
              <h2>یک مسیر یکپارچه برای بازار و خدمات</h2>
              <p>دهات تلاش می‌کند مسیر ارتباط و همکاری میان نقش‌های مختلف زنجیره تأمین را در یک بستر منسجم فراهم کند.</p>
            </div>
            <a href="/products">مشاهده محصولات <ArrowLeft size={16}/></a>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <div className="container footer-bottom"><a href="/">بازگشت به صفحه اصلی</a><span>© {new Date().getFullYear()} دهات</span></div>
      </footer>
    </>
  );
}
