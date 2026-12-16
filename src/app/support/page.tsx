import type { Metadata } from 'next';
import { ArrowLeft, ClipboardList, Headphones, Package, Truck, UserRound } from 'lucide-react';
import SiteHeader from '@/components/site-header';

export const metadata: Metadata = {
  title: 'پشتیبانی دهات',
  description: 'راهنمای دسترسی به سفارش‌ها، حساب کاربری، محصولات و خدمات دهات.',
};

const supportLinks = [
  { title: 'پیگیری سفارش‌ها', description: 'مشاهده وضعیت سفارش‌ها و جزئیات خریدهای ثبت‌شده.', href: '/account?tab=orders', icon: ClipboardList, tone: 'portal-green', action: 'مشاهده سفارش‌ها' },
  { title: 'حساب کاربری', description: 'مدیریت اطلاعات حساب و آدرس‌های تحویل.', href: '/account', icon: UserRound, tone: 'portal-orange', action: 'ورود به حساب' },
  { title: 'محصولات دهات', description: 'جستجو و بررسی محصولات منتشرشده در بازار دهات.', href: '/products', icon: Package, tone: 'portal-blue', action: 'مشاهده محصولات' },
  { title: 'خدمات و لجستیک', description: 'مشاهده خدمات فعال و سرویس‌دهندگان دهات.', href: '/services', icon: Truck, tone: 'portal-green', action: 'مشاهده خدمات' },
];

export default function SupportPage() {
  return (
    <>
      <SiteHeader/>
      <main className="container section-block" style={{ minHeight: '65vh', paddingTop: 45 }}>
        <nav className="store-breadcrumb" aria-label="مسیر صفحه">
          <a href="/">صفحه اصلی</a><span>/</span><span aria-current="page">پشتیبانی دهات</span>
        </nav>
        <div className="section-title">
          <div>
            <small><Headphones size={14}/> راهنما و پشتیبانی</small>
            <h1>چطور می‌توانیم کمک کنیم؟</h1>
            <p>برای پیگیری امور، مسیر مرتبط را انتخاب کنید. وضعیت سفارش‌ها و اطلاعات حساب از فضای کاربری قابل مشاهده است.</p>
          </div>
        </div>
        <div className="portal-grid">
          {supportLinks.map(({ title, description, href, icon: Icon, tone, action }) => (
            <article className={'portal-card ' + tone} key={href}>
              <span className="portal-icon"><Icon size={25}/></span>
              <div className="portal-content"><h2>{title}</h2><p>{description}</p></div>
              <a className="portal-action" href={href}>{action}<ArrowLeft size={16}/></a>
            </article>
          ))}
        </div>
      </main>
      <footer className="site-footer">
        <div className="container footer-bottom"><a href="/">بازگشت به صفحه اصلی</a><span>© {new Date().getFullYear()} دهات</span></div>
      </footer>
    </>
  );
}
