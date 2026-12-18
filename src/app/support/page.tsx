import type { Metadata } from 'next';
import SiteHeader from '@/components/site-header';
import { Headphones, Phone, Smartphone, MessageCircle, Mail, Clock3, HelpCircle, Send, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'پشتیبانی دهات',
  description: 'راه‌های ارتباطی، پاسخ پرسش‌های متداول و ثبت درخواست پشتیبانی در دهات.',
};

const faqs = [
  ['چطور سفارش خود را پیگیری کنم؟', 'از حساب کاربری وارد بخش سفارش‌ها شوید. وضعیت سفارش و زمان تقریبی ارسال در همان بخش نمایش داده می‌شود.'],
  ['چطور با پشتیبانی دهات تماس بگیرم؟', 'می‌توانید با شماره همراه یا تلفن ثابت تماس بگیرید و برای پاسخ سریع‌تر، موضوع درخواست خود را آماده داشته باشید.'],
  ['آیا امکان ثبت درخواست بدون ورود وجود دارد؟', 'بله؛ فرم ثبت درخواست در همین صفحه برای شروع گفت‌وگو در دسترس است. تیم پشتیبانی پس از بررسی با شما تماس می‌گیرد.'],
  ['پاسخ‌گویی پشتیبانی چه زمانی انجام می‌شود؟', 'ساعت پاسخ‌گویی شنبه تا پنجشنبه، از ۸ صبح تا ۲۰ است. درخواست‌های خارج از این بازه در اولین زمان کاری بررسی می‌شوند.'],
];

export default function SupportPage() {
  return <>
    <SiteHeader />
    <main className="support-page" dir="rtl">
      <section className="support-hero">
        <div className="container support-hero-inner">
          <div>
            <span className="support-kicker"><Headphones size={17}/> مرکز پشتیبانی دهات</span>
            <h1>کنارتان هستیم؛ از اولین سؤال تا آخرین سفارش</h1>
            <p>پاسخ پرسش‌های متداول را پیدا کنید یا درخواست خود را برای کارشناسان دهات ارسال کنید.</p>
          </div>
          <div className="support-hero-badge"><ShieldCheck size={28}/><b>پاسخ‌گویی مطمئن</b><small>همراهی واقعی، ساده و شفاف</small></div>
        </div>
      </section>

      <section className="container support-content">
        <div className="support-contact-grid">
          <a className="support-contact-card" href="tel:+989214234099"><span><Smartphone size={22}/></span><div><small>تماس همراه</small><strong>۰۹۲۱ ۴۲۳ ۴۰۹۹</strong><em>پاسخ‌گویی سریع‌تر</em></div></a>
          <a className="support-contact-card" href="tel:+981133100437"><span><Phone size={22}/></span><div><small>تلفن ثابت</small><strong>۰۱۱ ۳۳۱۰ ۰۴۳۷</strong><em>شنبه تا پنجشنبه</em></div></a>
          <a className="support-contact-card" href="https://wa.me/989214234099" target="_blank" rel="noreferrer"><span><MessageCircle size={22}/></span><div><small>پیام‌رسان</small><strong>واتساپ دهات</strong><em>برای پیام و ارسال تصویر</em></div></a>
          <a className="support-contact-card" href="mailto:info@dehaat.com"><span><Mail size={22}/></span><div><small>ایمیل</small><strong>info@dehaat.com</strong><em>پاسخ حداکثر تا یک روز کاری</em></div></a>
        </div>

        <div className="support-layout">
          <section className="support-panel support-faq-panel">
            <div className="support-section-heading"><div><small>پاسخ‌های آماده</small><h2>پرسش‌های متداول</h2></div><HelpCircle size={25}/></div>
            <div className="support-faq-list">{faqs.map(([question, answer]) => <details key={question}><summary>{question}<span>+</span></summary><p>{answer}</p></details>)}</div>
          </section>

          <section className="support-panel support-request-panel">
            <div className="support-section-heading"><div><small>نیاز به راهنمایی دارید؟</small><h2>ثبت درخواست پشتیبانی</h2></div><Send size={25}/></div>
            <form className="support-form" action="#support-request-sent">
              <label>نام و نام خانوادگی<input required name="name" placeholder="مثلاً علی رضایی" /></label>
              <label>شماره تماس<input required name="phone" inputMode="tel" placeholder="۰۹۱۲۱۲۳۴۵۶۷" /></label>
              <label className="support-field-wide">موضوع درخواست<select name="topic" defaultValue="order"><option value="order">پیگیری سفارش</option><option value="account">حساب کاربری</option><option value="payment">پرداخت</option><option value="other">سایر موارد</option></select></label>
              <label className="support-field-wide">شرح درخواست<textarea required name="message" rows={4} placeholder="چطور می‌توانیم کمکتان کنیم؟" /></label>
              <button className="support-submit" type="submit"><Send size={16}/> ارسال درخواست</button>
            </form>
            <p className="support-form-note"><Clock3 size={14}/> این فرم نمونه است؛ اطلاعات به‌صورت آزمایشی ثبت می‌شود.</p>
          </section>
        </div>
      </section>
    </main>
  </>;
}
