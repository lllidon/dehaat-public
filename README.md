# Dehaat Business

محیط عملیاتی کسب‌وکارهای عضو دهات برای خرید، فروش، مشتریان، تأمین‌کنندگان، انبار، فاکتور و حسابداری داخلی.

## تصمیم ساختاری اولیه

تا زمانی که تصمیم جداگانه‌ای تصویب نشده، این مخزن مرز محصول Business را نگه می‌دارد و می‌تواند API و پنل را در دو برنامه مستقل داخل یک مخزن میزبانی کند؛ برای نمونه apps/api و apps/panel. این هم‌مخزنی به معنی ادغام runtime، مجوزها یا منطق دامنه نیست. API و UI باید جداگانه build/deploy و از طریق API ارتباط داشته باشند.

## وضعیت پیاده‌سازی

- [x] ایجاد workspace اولیه NestJS در `apps/api` با پورت مستقل و Swagger.
- [x] افزودن health endpoint مستقل از دیتابیس و Core.
- [x] انتقال ۸۲ فایل source از ماژول‌های عملیاتی `sarichain-back-business` به `apps/api/src`؛ بازبینی و تست سازگاری در حال انجام است.
- [ ] انتقال پنل از `sarichain-panel-business` به `apps/panel`.
- [ ] تست یکپارچگی Core، tenant isolation و workflowهای مالی/انبار.

این مخزن مرجع نهایی پیاده‌سازی Business است؛ مخازن قبلی فقط منابع مهاجرت و استخراج رفتار هستند. کد مهاجرت‌شده نقطه شروع سازگار است و پیش از فعال‌سازی عملیاتی باید تست build و integration را بگذراند.

## سه اصل معماری الزام‌آور

1. **استقلال کانال‌ها:** Business از دیتابیس Core و کد B2C/Trade استفاده مستقیم نمی‌کند.
2. **Core ماژولار:** هویت مرکزی، تأیید عضویت، Tenant Registry و کاتالوگ عمومی را از API Core می‌گیرد.
3. **استقلال مدل تجاری با زیرساخت مشترک:** داده و گردش‌کار عملیاتی هر کسب‌وکار در محدوده Tenant خودش مستقل است؛ قراردادهای اتصال و هویت مرکزی مشترک‌اند.

## مالکیت Business

- مشتریان و تأمین‌کنندگان اختصاصی کسب‌وکار
- کالاها و دسته‌بندی/برند محلی یا ارجاع به کاتالوگ Core
- قیمت‌های فروش و خرید، سطوح قیمت و واحدهای تبدیل
- شعب، انبارها، موجودی و گردش موجودی
- سبدهای خرید، پیش‌فاکتور، فاکتور فروش و اسناد خرید
- کاربران داخلی، نقش‌ها و مجوزهای کسب‌وکار
- دریافت وجه، مطالبات و حسابداری دوبل داخلی
- گزارش‌های عملیاتی و مالی Tenant

Core مرجع هویت، تأیید کسب‌وکار، Tenant Registry و کاتالوگ عمومی است. Business هرگز به MongoDB Core وصل نمی‌شود.

## مرزبندی مالی

دفتر کل و اسناد حسابداری عملیاتی کسب‌وکار متعلق به Business است. پرداخت/تسویه بازار یا کیف پول پلتفرم فقط در سرویس مالک آن ثبت می‌شود. ثبت سند داخلی Business نباید با ثبت تراکنش یا تسویه پلتفرم یکی فرض شود.

## منابع مهاجرت

- sarichain-back-business: سرویس NestJS با ماژول‌های auth، tenancy، core-integration، catalog، customers، units، warehouses، inventory، sales، accounting، users، roles، audit و ماژول‌های رزرو/ناتمام.
- sarichain-panel-business: رابط React/Vite برای داشبورد، مشتریان، کالاها، انبار، فاکتورها، حسابداری، تنظیمات و کاربران.
- الگوی tenant-per-database و اتصال امن server-to-server از مستندات منبع حفظ شود.

## راه‌اندازی API

```bash
npm install
cp .env.example .env
npm run dev:api
```

- API: `http://localhost:3101/api`
- Health: `http://localhost:3101/api/health`
- Swagger: `http://localhost:3101/docs`

## مستندات

- docs/architecture/knowledge-graph.md
- docs/architecture/boundaries.md
- docs/architecture/dependencies.md
- docs/architecture/permissions.md
- docs/architecture/migration-map.md
- docs/architecture/migration-status.md
- docs/api/README.md
- docs/api/endpoints.md
- docs/api/openapi.json (generated OpenAPI snapshot; refreshed by GitHub Actions)
- docs/adr/README.md

## قواعد حیاتی

- tenantId، businessId، clusterId و databaseName فقط از Core resolve معتبر پذیرفته شوند؛ مرورگر حق انتخاب مقصد دیتابیس را ندارد.
- هر درخواست عملیاتی باید به tenant connection احراز‌شده متصل باشد.
- role/permission در API enforce می‌شود؛ مخفی کردن منو در UI امنیت نیست.
- مبلغ با integer minor units و currency code ذخیره شود؛ float ممنوع.
- گردش موجودی و سند صادرشده append-only یا دارای reversal رسمی باشند.
- idempotency برای پرداخت، صدور فاکتور و تغییر موجودی الزامی است.
- طراحی پایه نباید به transaction چندسندی replica set وابسته باشد.
