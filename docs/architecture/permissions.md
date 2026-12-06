# Core Panel Authorization

## نقش‌های پیشنهادی

- Platform Super Admin
- Platform Admin
- Business Reviewer
- Catalog Moderator
- Logistics Operator
- Directory Moderator
- Auditor
- Support Operator (time-bound)

## قواعد

- permissionها در Core API enforce می‌شوند؛ UI فقط منو و action را مطابق مجوز نمایش می‌دهد.
- تفکیک وظایف برای تغییرات حساس رعایت شود؛ درخواست‌کننده و تأییدکننده در صورت امکان متفاوت باشند.
- Support Operator فقط با ticket، reason، scope و زمان انقضا به داده محدود دسترسی می‌گیرد.
- عملیات تأیید کسب‌وکار، تغییر Tenant، تنظیم سیاست مالی/لجستیک، export و تغییر دسترسی باید audit شود.
- دسترسی مستقیم به دیتابیس ممنوع.
- secret و token داخلی در browser ذخیره نمی‌شود.
