# Dehaat Core

هسته مرکزی پلتفرم دهات؛ یک Modular Monolith مستقل برای قابلیت‌های مشترک و مرجع داده‌های مرکزی.

## وضعیت فعلی

پیاده‌سازی اجرایی از صفر آغاز شده است. این پروژه دیتابیس مستقل خود را با نام پیش‌فرض dehaat_core ایجاد می‌کند و هیچ داده، collection یا API از سامانه قدیمی را به‌صورت خودکار نمی‌خواند یا مهاجرت نمی‌دهد.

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
    health/
      application/
      presentation/http/
~~~

هر عملیات کاربردی در یک Use Case مستقل قرار می‌گیرد: ورودی مشخص می‌گیرد و خروجی مشخص برمی‌گرداند. Controller فقط مسئول HTTP، DTO و تبدیل ورودی/خروجی است. Repository جزئیات ذخیره‌سازی را پنهان می‌کند.

## صفحه اصلی و مستندات

- Landing Page: http://localhost:3124/
- Swagger UI: http://localhost:3124/api/docs
- Health: http://localhost:3124/api/health/ready

اگر Nginx طبق تنظیم deploy/nginx/dehaat-core.conf اجرا شود، صفحه اصلی از http://localhost:124/ و Swagger از http://localhost:124/api/docs در دسترس خواهد بود.

## تفکیک مسیرهای API

- /api/web/*: قابلیت‌های وب عمومی که مالک دامنه آن‌ها Core است.
- /api/panel/*: عملیات پنل مدیریت و کنترل دسترسی نقش‌محور.
- /api/internal/*: ارتباط server-to-server با احراز هویت سرویس.
- /api/health/*: سلامت سرویس.

سبد خرید مصرف‌کننده متعلق به dehaat-b2c است؛ بنابراین /api/web/cart در Core پیاده‌سازی نمی‌شود. این مسیر در سرویس مالک B2C ایجاد خواهد شد.

## پیش‌نیازها

- Node.js 22+
- MongoDB 8+ (standalone برای شروع کافی است)

## راه‌اندازی محلی

1. npm install
2. cp .env.example .env
3. در .env یک JWT_SECRET تصادفی با حداقل ۳۲ بایت قرار دهید.
4. در صورت نیاز برای اولین راه‌اندازی، BOOTSTRAP_ADMIN_EMAIL و BOOTSTRAP_ADMIN_PASSWORD را تنظیم کنید.
5. docker compose up -d mongodb
6. npm run start:dev

API به‌صورت پیش‌فرض روی پورت 3124 اجرا می‌شود. در Linux پورت‌های کمتر از 1024 (از جمله 124) به دسترسی ویژه نیاز دارند؛ برای انتشار روی localhost:124، reverse proxy را روی پورت 124 قرار دهید و آن را به 3124 هدایت کنید. روی محیط توسعه Windows می‌توان PORT=124 تنظیم کرد.

برای ایجاد اولین مدیر پنل، هر دو متغیر bootstrap باید فقط در اولین راه‌اندازی تنظیم شوند؛ اگر حساب از قبل وجود داشته باشد، رمز آن بازنویسی نمی‌شود.

## API فعلی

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

نام دیتابیس پیش‌فرض dehaat_core است. Collectionهای اولیه توسط ماژول‌های مالک ایجاد می‌شوند. هیچ اتصال به دیتابیس قدیمی Sarichain در این نسخه وجود ندارد.

## تست و Build

- npm test
- npm run typecheck
- npm run build
- npm run smoke
