import type { Metadata } from 'next';
import { ArrowLeft, Building2, ShieldCheck, Truck, Users } from 'lucide-react';
import SiteHeader from '@/components/site-header';

export const metadata: Metadata = {
  title: 'همکاری با دهات',
  description: 'ورود مشتریان، کسب‌وکارها و سرویس‌دهندگان به مسیر کاری متناسب با نقش خود در دهات.',
};

function PortalCard({ title, description, href, icon: Icon, tone, action }: {
  title: string;
  description: string;
  href: string;
  icon: typeof Users;
  tone: string;
  action: string;
}) {
  const ready = Boolean(href);
  return (
    <article className={'portal-card ' + tone}>
      <span className="portal-icon"><Icon size={25}/></span>
      <div className="portal-content"><h2>{title}</h2><p>{description}</p></div>
      {ready
        ? <a href={href} className="portal-action" {...(href.startsWith('http://') || href.startsWith('https://') ? { target: '_blank', rel: 'noreferrer' } : {})}>{action}<ArrowLeft size={16}/></a>
        : <span className="portal-action disabled">به‌زودی متصل می‌شود</span>}
    </article>
  );
}

export default function JoinPage() {
  const businessUrl = process.env.NEXT_PUBLIC_BUSINESS_PANEL_URL || '';
  const serviceUrl = process.env.NEXT_PUBLIC_SERVICE_PANEL_URL || '';

  return (
    <>
      <SiteHeader/>
      <main className="container section-block entry-section" style={{ minHeight: '65vh', paddingTop: 55 }}>
        <nav className="store-breadcrumb" aria-label="مسیر صفحه">
          <a href="/">صفحه اصلی</a><span>/</span><span aria-current="page">همکاری با دهات</span>
        </nav>
        <div className="section-title centered">
          <div>
            <small>همکاری در اکوسیستم دهات</small>
            <h1>از مسیر متناسب با نقش خود وارد شوید</h1>
            <p>مشتریان، کسب‌وکارها و سرویس‌دهندگان، هرکدام فضای کاری مستقل خود را دارند.</p>
          </div>
        </div>
        <div className="portal-grid">
          <PortalCard title="ورود مشتریان" description="مشاهده بازار، ثبت و پیگیری سفارش‌ها و استفاده از خدمات دهات." href="/login" icon={Users} tone="portal-green" action="ورود به بخش مشتریان"/>
          <PortalCard title="پنل کسب‌وکارها" description="مدیریت فروشگاه، محصولات، مشتریان، انبار و سفارش‌های تجاری." href={businessUrl} icon={Building2} tone="portal-orange" action="ورود به پنل کسب‌وکار"/>
          <PortalCard title="پنل سرویس‌دهندگان" description="مدیریت پروفایل خدمات، مشاهده درخواست‌ها و پذیرش مأموریت‌ها." href={serviceUrl} icon={Truck} tone="portal-blue" action="ورود به پنل سرویس‌دهندگان"/>
        </div>
        <p className="entry-note"><ShieldCheck size={15}/> ورود و احراز هویت در پنل مقصد انجام می‌شود؛ وب‌سایت دهات اطلاعات ورود کاربران را نگهداری نمی‌کند.</p>
      </main>
      <footer className="site-footer">
        <div className="container footer-bottom"><a href="/">بازگشت به صفحه اصلی</a><span>© {new Date().getFullYear()} دهات</span></div>
      </footer>
    </>
  );
}
