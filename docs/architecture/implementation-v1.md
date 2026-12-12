# Core Implementation v1

## محدوده نسخه اول

نسخه اول فقط زیرساخت اجرای Core، اتصال دیتابیس جدید، Health، احراز هویت پنل و مدیریت پایه Customer را پیاده می‌کند.

## قرارداد مسیرها

| Audience | Base path | کاربرد |
|---|---|---|
| Web | /api/web | APIهای عمومی وب که مالک آن‌ها Core است |
| Panel | /api/panel | عملیات مدیریتی با JWT و RBAC |
| Internal | /api/internal | ارتباط سرویس به سرویس با هویت سرویس |
| System | /api/health | Liveness و Readiness |

هر controller باید در مسیر audience خودش قرار گیرد. نام route با نام ماژول و مالکیت دامنه یکسان نیست؛ دامنه مالک تعیین می‌کند endpoint در کدام repository پیاده شود.

## ساختار ماژول

هر دامنه از چهار لایه تشکیل می‌شود:

- domain: موجودیت‌ها، value normalization، قواعد و خطاهای دامنه
- application: use caseها و portهای مورد نیاز
- infrastructure: Mongo schema، repository و اتصال‌های بیرونی
- presentation: controller، DTO، guard و serializer

وابستگی فقط به سمت داخل است. Domain به NestJS، Mongoose، HTTP یا سرویس خارجی وابسته نمی‌شود.

## عملیات فعلی Customer

- ایجاد
- فهرست صفحه‌بندی‌شده و جستجو
- مشاهده جزئیات
- ویرایش
- بایگانی نرم

شماره موبایل در سطح پلتفرم یکتا است. حذف فیزیکی در API وجود ندارد.

## Identity پنل

- رمز عبور با bcryptjs و cost factor 12 هش می‌شود.
- JWT پنل با audience=panel، issuer=dehaat-core و عمر ۱۵ دقیقه صادر می‌شود.
- نقش‌های اولیه: platform_admin و customer_manager.
- حساب مدیر اولیه فقط با دو متغیر محیطی BOOTSTRAP_ADMIN_EMAIL و BOOTSTRAP_ADMIN_PASSWORD ساخته می‌شود.
- اگر حساب موجود باشد، bootstrap رمز یا نقش آن را بازنویسی نمی‌کند.

## دیتابیس و مدل‌های پایه

- database name: dehaat_core
- Identity: platform_users
- Customer: customers
- Organization: organizations، organization_memberships، organization_reviews، tenant_registry
- Orders: orders، order_items، orderMeta، order_counters، order_creation_jobs
- Catalog: categories، brands، products، tags، units، unit_conversions
- Geography: provinces، cities
- Audit: audit_logs
- Visitor Tracking: visitor_sessions، visitor_events
- Directory: public_directory_entries
- MongoDB standalone پشتیبانی می‌شود.
- مدل‌های قابل تغییر از timestamps و optimistic concurrency استفاده می‌کنند.
- شناسه‌های یکتا با indexهای MongoDB enforce می‌شوند.
- برای درج داده‌های مرجع استان/شهر از npm run seed:geography استفاده کنید.
- جزئیات فیلدها، مالکیت و قواعد index در docs/architecture/database-model-v1.md آمده است.
- در نسخه اول از transaction چندسندی استفاده نمی‌شود.

## لجستیک و استخراج سرویس

ماژول Logistics در آینده داخل Core قرار می‌گیرد اما Use Caseها به interfaceهای application وابسته خواهند بود. قراردادهای ورودی/خروجی logistics مستقل از HTTP و Mongoose نگه داشته می‌شوند تا adapter آن در صورت نیاز به process یا سرویس جداگانه منتقل شود.

## موارد خارج از نسخه اول

Cart پایدار B2C، درگاه پرداخت و تسویه بیرونی، حسابداری/انبار Business، فرصت‌ها و کمیسیون‌های Trade، Visitor Analytics پیشرفته و سرویس مستقل Logistics. هسته سفارش بازار نسخه اول در ماژول Orders پیاده‌سازی شده است.

## وضعیت توسعه پس از Foundation — 2026-12-12

این سند در ابتدا فقط Foundation، Identity پنل و Customer را پوشش می‌داد. در سورس فعلی دامنه‌های Organization Review، Catalog Admin، Logistics v1، Sales Analytics v1، Wallet & Finance v1 و Marketplace Orders v1 نیز اضافه شده‌اند. ماژول‌های Audit، Visitor Tracking، Directory و Geography فعلاً عمدتاً persistence/seed هستند؛ وجود schema به معنی تکمیل API نیست.

مسیرهای واقعی:
- Panel: /api/panel/*
- Server-to-server integration: /api/integration/*
- Health: /api/health/*

برای وضعیت دقیق هر دامنه و اولویت‌های تکمیل، docs/architecture/core-gap-analysis-v1.md و docs/architecture/knowledge-graph.md را مرجع قرار دهید.
