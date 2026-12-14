# Dehaat Website

وب‌سایت عمومی و درگاه مرکزی اکوسیستم دهات با Next.js App Router و TypeScript.

## مسئولیت این وب‌سایت
- معرفی بازار آنلاین دهات و گروه‌های کالایی
- نمایش ویترین نمونه محصولات و پیشنهادهای بازار
- هدایت مشتریان، کسب‌وکارها و سرویس‌دهندگان به پنل مستقل
- معرفی مسیرهای خدمات و لجستیک
- محتوای عمومی، SEO و صفحه اصلی واکنش‌گرا

این وب‌سایت فعلاً ویترین و نقطه ورود به اکوسیستم است. سبد خرید و قیمت/موجودی زنده در این صفحه پیاده‌سازی نشده و اطلاعات محصولات نمایش‌داده‌شده نمونه طراحی هستند. عملیات خرید و احراز هویت باید در پنل مشتریان/سامانه مقصد انجام شود.

## اجرای محلی
نیازمندی: Node.js نسخه 20.9 یا بالاتر.

    cp .env.example .env.local
    npm install
    npm run dev

وب‌سایت در http://localhost:3000 اجرا می‌شود.

## تنظیم مقصد پنل‌ها
    NEXT_PUBLIC_SITE_URL=https://YOUR-WEBSITE-DOMAIN
    NEXT_PUBLIC_CUSTOMER_PORTAL_URL=
    NEXT_PUBLIC_BUSINESS_PANEL_URL=https://YOUR-BUSINESS-PANEL-DOMAIN
    NEXT_PUBLIC_SERVICE_PANEL_URL=https://YOUR-SERVICE-PANEL-DOMAIN

در مخازن متصل، URL مجزای پنل مشتریان هنوز مشخص نشده است؛ تا زمان تعیین مقصد رسمی، مسیر مشتری به‌صورت غیرفعال نمایش داده می‌شود. نمونه پورت‌های محلی پنل‌های موجود در .env.example آمده است.

## دستورات
    npm run dev
    npm run typecheck
    npm run build
    npm run start

## ساختار
    src/app
    src/components
    public/images
