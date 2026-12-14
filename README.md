# Dehaat Website

وب‌سایت عمومی و درگاه مرکزی اکوسیستم دهات با Next.js App Router و TypeScript.

## مسئولیت این وب‌سایت

- معرفی دهات و حوزه‌های زنجیره تولید و تأمین
- نمایش دسته‌های اصلی در قالب ویترین عمومی
- معرفی مسیرهای مشتریان، کسب‌وکارها و سرویس‌دهندگان
- هدایت کاربر به پنل مستقل متناسب با نقش او
- محتوای عمومی، SEO، metadata و ساختار توسعه‌پذیر صفحه اصلی

وب‌سایت نقش فروشگاه تراکنشی یا پنل عملیاتی را ندارد. سبد خرید، پرداخت، حسابداری، مدیریت مأموریت و نشست کاربر در این پروژه پیاده‌سازی نمی‌شوند. احراز هویت در سامانه مقصد انجام می‌شود و Website هیچ token یا sessionای نگهداری نمی‌کند.

## اجرای محلی

نیازمندی: Node.js نسخه 20.9 یا بالاتر.

    cp .env.example .env.local
    npm install
    npm run dev

وب‌سایت در http://localhost:3000 اجرا می‌شود.

## تنظیم مقصد پنل‌ها

آدرس پنل‌ها در زمان build از متغیرهای عمومی زیر خوانده می‌شود. برای محیط عملیاتی حتماً مقادیر محلی را با آدرس‌های واقعی جایگزین کنید:

    NEXT_PUBLIC_SITE_URL=https://YOUR-WEBSITE-DOMAIN
    NEXT_PUBLIC_CUSTOMER_PORTAL_URL=
    NEXT_PUBLIC_BUSINESS_PANEL_URL=https://YOUR-BUSINESS-PANEL-DOMAIN
    NEXT_PUBLIC_SERVICE_PANEL_URL=https://YOUR-SERVICE-PANEL-DOMAIN

در مخازن متصل، URL مجزای پنل مشتریان هنوز مشخص نشده است؛ تا زمان تعیین مقصد رسمی، دکمه آن غیرفعال می‌ماند. نمونه آدرس‌های محلی پنل‌های موجود در .env.example قرار گرفته‌اند:

- Business Panel: http://localhost:3002
- Service Panel: http://localhost:5174

این لینک‌ها صرفاً مقصد پنل هستند؛ Website مستقیماً API داخلی یا دیتابیس هیچ‌یک از سامانه‌ها را فراخوانی نمی‌کند.

## دستورات

    npm run dev
    npm run typecheck
    npm run build
    npm run start

## ساختار

    src/
      app/
        layout.tsx
        page.tsx
        globals.css
      components/
        site-header.tsx
    public/
