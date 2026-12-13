# Core Panel Boundaries and Authority

## ماتریس اختیار

| حوزه | اختیار پنل | مرجع داده |
|---|---|---|
| هویت مرکزی و IAM | مدیریت بر اساس permission | Core |
| سازمان و عضویت | بررسی و تصمیم مجاز | Core |
| تأیید تولیدکننده/کسب‌وکار | review و audit | Core |
| Capabilityهای محصول | مدیریت مجوز در scope | Core |
| کاتالوگ مرجع | CRUD مجاز | Core |
| صلاحیت تخصصی سرویس‌دهنده | در آینده، review از API | Service |
| عملیات مأموریت خدمات | بدون تغییر مستقیم | Service |
| حسابداری، موجودی و فاکتور Tenant | بدون تغییر مستقیم | Business |
| سیاست لجستیک/مالی پلتفرم | فقط API مجاز | Core |
| محتوای Website | بدون مدیریت مستقیم | Website/CMS |
| مناقصات Trade | خارج از فاز فعال | Trade آینده |
| فروشگاه B2C | خارج از دامنه فعال | — |

## سطح اختیارات

- Platform Super Admin / Platform Admin.
- Business Reviewer: بررسی سازمان و درخواست عضویت.
- Catalog Moderator: کاتالوگ مرجع و مجوزهای مرتبط.
- Logistics Operator: عملیات پلتفرمی در scope.
- Auditor: مشاهده ممیزی بدون mutation.
- Support Operator: دسترسی محدود، زمان‌دار و مبتنی بر ticket.

## کنترل‌های اجباری

- Core Panel فقط APIهای واقعی را نمایش و اجرا می‌کند.
- UI مرجع نهایی permission نیست.
- MFA/step-up برای عملیات پرخطر در صورت پشتیبانی هویت.
- audit کامل، reason code و تفکیک وظایف برای تغییرات حساس.
- هیچ دسترسی مستقیم به دیتابیس Business یا Service وجود ندارد.
- Service provider review فقط بعد از انتشار API و contract فعال می‌شود.
