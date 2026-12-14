# Dehaat Website

وب‌سایت عمومی و درگاه مرکزی اکوسیستم دهات با Next.js App Router و TypeScript.

## مسئولیت این وب‌سایت
- معرفی بازار آنلاین دهات و گروه‌های کالایی
- نمایش ویترین نمونه محصولات و پیشنهادهای بازار
- ثبت‌نام و ورود مشتریان از طریق هویت مرکزی Core و هدایت کسب‌وکارها و سرویس‌دهندگان به پنل مستقل
- معرفی مسیرهای خدمات و لجستیک
- محتوای عمومی، SEO و صفحه اصلی واکنش‌گرا

وب‌سایت علاوه بر ویترین عمومی، مسیر ثبت‌نام/ورود مشتری و پنل پایه مشتری را ارائه می‌کند. اطلاعات هویت و پروفایل در Core نگهداری می‌شوند؛ Website به دیتابیس Core دسترسی مستقیم ندارد. سبد خرید، قیمت/موجودی زنده، سفارش و پرداخت در این مرحله فعال نیستند و محصولات صفحه اصلی نمونه ویترین هستند.

## اجرای محلی
نیازمندی: Node.js نسخه 20.9 یا بالاتر.

    cp .env.example .env.local
    npm install
    npm run dev

وب‌سایت در http://localhost:3000 اجرا می‌شود.

## تنظیم مقصد پنل‌ها
    NEXT_PUBLIC_SITE_URL=https://YOUR-WEBSITE-DOMAIN
    NEXT_PUBLIC_CORE_API_URL=https://YOUR-CORE-API-DOMAIN/api
    NEXT_PUBLIC_BUSINESS_PANEL_URL=https://YOUR-BUSINESS-PANEL-DOMAIN
    NEXT_PUBLIC_SERVICE_PANEL_URL=https://YOUR-SERVICE-PANEL-DOMAIN

مشتریان از مسیر /login ثبت‌نام/ورود می‌کنند و پس از احراز هویت به /account منتقل می‌شوند. آدرس Core باید از مرورگر قابل دسترس باشد و origin وب‌سایت در CORS_ORIGINS هسته ثبت شده باشد. برای کوکی cross-site در صورت نیاز MEMBER_COOKIE_SAME_SITE=none و HTTPS را تنظیم کنید.

## ورود مشتریان

- ثبت‌نام آزاد با نام، نام خانوادگی، موبایل، ایمیل اختیاری و رمز عبور.
- تأیید موبایل با OTP؛ در توسعه محلی، Core کد آزمایشی را با تنظیم MEMBER_OTP_AUTOFILL به UI برمی‌گرداند تا خودکار در فیلد قرار گیرد.
- ورود با رمز عبور یا OTP.
- نشست با کوکی HttpOnly هسته Core؛ هیچ توکنی در localStorage ذخیره نمی‌شود.
- پنل پایه مشتری در /account فقط اطلاعات حساب را نمایش می‌دهد؛ سفارش و پرداخت در این فاز وجود ندارد.

کد آزمایشی پیش‌فرض 123456 است و فقط خارج از production مجاز است. پیش از انتشار عمومی، درگاه پیامکی واقعی باید در Core متصل شود؛ Core در NODE_ENV=production حالت OTP آزمایشی را رد می‌کند.

## دستورات
    npm run dev
    npm run typecheck
    npm run build
    npm run start

## ساختار
    src/app
    src/components
    public/images
