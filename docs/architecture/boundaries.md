# Core Panel Boundaries and Authority

## ماتریس اختیار

| حوزه | اختیار پنل |
|---|---|
| مدیریت اعضا و سازمان‌ها | از Core API و مطابق نقش |
| تأیید کسب‌وکار و Tenant | فرمان مجاز به Core |
| کاتالوگ مرجع | CRUD مجاز از Core API |
| سیاست لجستیک | تنظیم policy در Core |
| دایرکتوری و بازرسی | moderation در scope مجاز |
| Visitor Tracking | مشاهده گزارش تجمیعی و مجاز |
| کاربران داخلی Business | بدون مدیریت مستقیم |
| فاکتور/دفتر کل/موجودی Tenant | بدون تغییر مستقیم |
| قرارداد کمیسیون Trade | از طریق Trade API و فقط اگر مجوز پلتفرمی تعریف شد |
| محتوای Website | از CMS/Website workflow |

## سطح اختیارات

- Platform Admin: تنظیمات پلتفرم و مدیریت مرکزی.
- Catalog Moderator: مدیریت کاتالوگ مرجع.
- Business Reviewer: بررسی درخواست‌ها و تأیید وضعیت.
- Logistics Operator: مدیریت سیاست و نظارت عملیات.
- Support Operator: مشاهده محدود و موقت بر اساس ticket و reason.
- Auditor: مشاهده گزارش ممیزی، بدون تغییر داده عملیاتی.

این نقش‌ها پیشنهادی‌اند؛ باید با مجوزهای واقعی Core API تطبیق داده شوند. فرانت‌اند مرجع نهایی permission نیست.

## کنترل‌های اجباری

MFA/step-up برای عملیات پرخطر در صورت پشتیبانی هویت، audit کامل، reason code، محدودیت export، tenant-scoped support access، و جلوگیری از دسترسی دائمی پشتیبانی به اطلاعات محرمانه.
