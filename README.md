# Dehaat Core

هسته مرکزی پلتفرم دهات؛ یک Modular Monolith مستقل برای قابلیت‌های مشترک و مرجع داده‌های مرکزی.

## اصول معماری

1. **استقلال کانال‌ها:** B2C، Business، Trade و پنل‌ها فقط از APIهای قراردادی استفاده می‌کنند؛ دسترسی مستقیم به دیتابیس یا import کد داخلی یکدیگر ممنوع است.
2. **Core ماژولار:** Modular Monolith با ماژول‌های چندسطحی، مرز مالکیت مشخص و وابستگی کنترل‌شده؛ استخراج سرویس مستقل در آینده ممکن است.
3. **استقلال مدل تجاری با زیرساخت مشترک:** گردش‌کارهای B2C، Business و Trade مستقل‌اند. Core قابلیت‌های واقعاً مشترک و خدمات پلتفرمی را ارائه می‌کند.

## ساختار کد

~~~text
src/
  platform/
    configuration/
    database/
    http/
      landing.controller.ts
  core/
    identity/
      domain/
      application/
      infrastructure/
      presentation/http/
    customer/
      domain/
      application/
      infrastructure/
      presentation/http/
    organization/
      domain/
      infrastructure/persistence/
    catalog/
      domain/
      infrastructure/persistence/
    geography/
      infrastructure/persistence/
      data/
    audit/
      infrastructure/persistence/
    visitor-tracking/
      infrastructure/persistence/
    directory/
      infrastructure/persistence/
    health/
      application/
      presentation/http/
~~~

هر عملیات کاربردی باید در Use Case مستقل قرار گیرد: ورودی مشخص می‌گیرد و خروجی مشخص می‌دهد. Controller فقط مسئول HTTP، DTO و تبدیل ورودی/خروجی است. Repository جزئیات ذخیره‌سازی را پنهان می‌کند.

## صفحه اصلی و مستندات

- Landing Page: http://localhost:3124/
- Swagger UI: http://localhost:3124/api/docs
- Health: http://localhost:3124/api/health/ready
- مدل داده: docs/architecture/database-model-v1.md

اگر Nginx طبق تنظیم deploy/nginx/dehaat-core.conf اجرا شود، صفحه اصلی از http://localhost:124/ و Swagger از http://localhost:124/api/docs در دسترس خواهد بود.

## تفکیک مسیرهای API

- /api/web/*: قابلیت‌های وب عمومی که مالک دامنه آن‌ها Core است.
- /api/panel/*: عملیات مدیریتی و کنترل دسترسی نقش‌محور.
- /api/internal/*: ارتباط server-to-server با احراز هویت سرویس.
- /api/health/*: سلامت سرویس.

سبد خرید مصرف‌کننده و دفترچه نشانی‌های تحویل متعلق به dehaat-b2c است؛ بنابراین در Core پیاده‌سازی نمی‌شوند.

## زیرساخت داده‌های مشترک

ماژول‌های داده‌ای ثبت‌شده در Core:

- Identity: حساب پلتفرم، شناسه‌های ورود، نقش‌ها و زمان‌های تأیید.
- Customer: پروفایل پایه مشتری، اطلاعات تماس و محل سکونت عمومی.
- Organization: سازمان، عضویت، بررسی/تأیید و Tenant Registry.
- Catalog: دسته‌بندی، برند، محصول مرجع، ویژگی‌ها، برچسب‌ها و واحدهای اندازه‌گیری.
- Geography: استان و شهر با کد مرجع و مختصات تقریبی.
- Audit: سوابق تغییرات و عملیات مدیریتی.
- Visitor Tracking: نشست و رویداد بازدیدکننده با نگهداری محدود.
- Public Directory: فهرست عمومی تأمین‌کننده، تولیدکننده و ارائه‌دهنده خدمت.\n- Logistics: درخواست حمل، ناوگان، تجمیع سفارش‌های آماده ارسال، تخصیص متناسب هزینه و تأیید تحویل.\n- Analytics: projection رویدادمحور فروش و گزارش‌های مدیریتی.\n- Wallet & Finance: کیف پول چندواحدی، دفتر کل دوطرفه، اسناد مالی، انتقال، رزرو، برداشت و تطبیق مالی.\n- Organization Review: گردش بررسی و ارتقای حساب سازمانی.

برای درج idempotent اطلاعات مرجع استان و شهر که از نسخه قبلی سامانه بازبینی و با مجوز MIT نگهداری شده است:

~~~bash
npm run seed:geography
~~~

این فرمان فقط کدهای فاقد رکورد را درج می‌کند و اطلاعاتی را که مدیر سیستم اصلاح کرده باشد بازنویسی نمی‌کند. مختصات مراکز شهرها فقط راهنمای نقشه هستند، نه موقعیت دقیق مزرعه یا مقصد تحویل.

قیمت فروشنده، سطح قیمت، موجودی، سبد خرید، فاکتور و دفتر کل فروشگاه همچنان خارج از مالکیت Core هستند.

## راه‌اندازی محلی

پیش‌نیازها:
- Node.js 22+
- MongoDB 8+ (standalone برای شروع کافی است)

مراحل:
1. npm install
2. cp .env.example .env
3. در .env یک JWT_SECRET تصادفی با حداقل ۳۲ بایت قرار دهید.
4. در صورت نیاز برای اولین راه‌اندازی، BOOTSTRAP_ADMIN_EMAIL و BOOTSTRAP_ADMIN_PASSWORD را تنظیم کنید.
5. docker compose up -d mongodb
6. npm run start:dev

API به‌صورت پیش‌فرض روی پورت 3124 اجرا می‌شود. در Linux پورت‌های کمتر از 1024 (از جمله 124) به دسترسی ویژه نیاز دارند؛ برای انتشار روی localhost:124، reverse proxy را روی پورت 124 قرار دهید و آن را به 3124 هدایت کنید. روی محیط توسعه Windows می‌توان PORT=124 تنظیم کرد.

برای ایجاد اولین مدیر پنل، هر دو متغیر bootstrap باید فقط در اولین راه‌اندازی تنظیم شوند؛ اگر حساب از قبل وجود داشته باشد، رمز آن بازنویسی نمی‌شود.

## ماژول‌های عملیاتی جدید\n\n- درخواست و بررسی ارتقای حساب: `POST /api/integration/organizations/:id/submit` و `/api/panel/organizations/*`\n- حمل‌ونقل: `/api/panel/logistics/*` و `/api/integration/logistics/*`\n- تحلیل فروش: `/api/panel/analytics/sales/*` و `/api/integration/analytics/sales-events`\n\nبرای ارتباط سرویس به سرویس، `CORE_INTEGRATION_API_KEY` را در `.env` با یک مقدار تصادفی حداقل ۳۲ بایتی تنظیم کنید. این کلید فقط باید در سرورهای مورد اعتماد نگهداری شود. قراردادها و مرزهای مالی در `docs/architecture/logistics-v1.md` و `docs/architecture/sales-analytics-v1.md` مستند شده‌اند.\n\n## API فعلی

- POST /api/panel/auth/login
- GET /api/panel/customer
- POST /api/panel/customer
- GET /api/panel/customer/:id
- PATCH /api/panel/customer/:id
- DELETE /api/panel/customer/:id
- GET /api/health/live
- GET /api/health/ready

Customer حذف فیزیکی نمی‌شود و با وضعیت archived بایگانی می‌شود.

## دیتابیس

نام دیتابیس پیش‌فرض dehaat_core است. هر ماژول مالک collectionهای خودش است. هیچ اتصال به دیتابیس قدیمی Sarichain در زمان اجرا وجود ندارد. داده‌های جغرافیایی فقط از طریق seed صریح وارد می‌شوند.

## تست و Build

- npm test
- npm run typecheck
- npm run build
- npm run smoke
