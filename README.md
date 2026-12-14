# Dehaat Website

وب‌سایت عمومی و درگاه مرکزی اکوسیستم دهات با Next.js App Router و TypeScript.

## مسئولیت این وب‌سایت
- معرفی بازار آنلاین دهات و گروه‌های کالایی
- نمایش ویترین نمونه محصولات و پیشنهادهای بازار
- ثبت‌نام/ورود مشتریان، درخواست واحد ارتقای حساب و درگاه same-origin فضای کاری Business و Service
- معرفی مسیرهای خدمات و لجستیک
- محتوای عمومی، SEO و صفحه اصلی واکنش‌گرا

وب‌سایت علاوه بر ویترین عمومی، مسیر ثبت‌نام/ورود مشتری و پنل پایه مشتری را ارائه می‌کند. اطلاعات هویت و پروفایل در Core نگهداری می‌شوند؛ Website به دیتابیس Core دسترسی مستقیم ندارد. سبد خرید، قیمت/موجودی زنده، سفارش و پرداخت در این مرحله فعال نیستند و محصولات صفحه اصلی نمونه ویترین هستند.

## اجرای محلی
نیازمندی: Node.js نسخه 20.9 یا بالاتر.

    cp .env.example .env.local
    npm install
    npm run dev

وب‌سایت در http://localhost:3000 اجرا می‌شود.

## تنظیم فضای کاری یکپارچه
    NEXT_PUBLIC_SITE_URL=https://YOUR-WEBSITE-DOMAIN
    NEXT_PUBLIC_CORE_API_URL=https://YOUR-CORE-API-DOMAIN/api
    BUSINESS_PANEL_ORIGIN=http://127.0.0.1:4035
    SERVICE_PANEL_ORIGIN=http://127.0.0.1:5035

Business Panel و Service Panel از مسیرهای داخلی /workspace/business و /workspace/services عبور می‌کنند. این originها فقط مقصد server-side rewrite هستند و به مرورگر نمایش داده نمی‌شوند.

مشتریان از مسیر /login ثبت‌نام/ورود می‌کنند و پس از احراز هویت به /account منتقل می‌شوند. از پنل مشتری فقط یک درخواست ارتقای حساب ثبت می‌شود؛ پس از تأیید Core، گزینه ورود به /workspace نمایش داده می‌شود. برای SSO، آدرس /member-login به authorize مرکزی هدایت می‌کند و دو برنامه پنل از همان دامنه وب‌سایت سرو می‌شوند. origin وب‌سایت باید در CORS_ORIGINS هسته ثبت شده باشد.

## ورود مشتریان

- ثبت‌نام آزاد با نام، نام خانوادگی، موبایل، ایمیل اختیاری و رمز عبور.
- تأیید موبایل با OTP؛ در توسعه محلی، Core کد آزمایشی را با تنظیم MEMBER_OTP_AUTOFILL به UI برمی‌گرداند تا خودکار در فیلد قرار گیرد.
- ورود با رمز عبور یا OTP.
- نشست با کوکی HttpOnly هسته Core؛ هیچ توکنی در localStorage ذخیره نمی‌شود.
- پنل مشتری در /account اطلاعات پایه و درخواست ارتقای حساب را نمایش می‌دهد. فضای کاری تأییدشده از /workspace در دسترس است.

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



## پورت‌های استاندارد توسعه محلی

| سامانه | پورت |
|---|---:|
| Website (این مخزن) | 3000 |
| Core API / Panel | 6030 / 6035 |
| Business API / Panel | 4030 / 4035 |
| Service API / Panel | 5030 / 5035 |

وب‌سایت روی 3000 اجرا می‌شود. متغیر `NEXT_PUBLIC_CORE_API_URL` باید به Core API روی 6030 اشاره کند. متغیرهای `BUSINESS_PANEL_ORIGIN` و `SERVICE_PANEL_ORIGIN` مقصدهای server-side rewrite هستند و به‌ترتیب باید به پنل‌های 4035 و 5035 اشاره کنند. مسیرهای workspace و SSO از دامنه وب‌سایت عبور می‌کنند.
