# Core Panel Authorization

## نقش‌های مدیریتی

- Platform Super Admin
- Platform Admin
- Business Reviewer
- Catalog Moderator
- Logistics Operator
- Auditor
- Support Operator (time-bound)

## حوزه‌های مجوز

- identity.user.read / identity.user.manage
- organization.review.read / organization.review.decide
- organization.membership.read / organization.membership.manage
- catalog.read / catalog.manage
- catalog.product.propose.review
- capability.grant.read / capability.grant.manage (هدف؛ نیازمند پیاده‌سازی)
- logistics.read / logistics.manage
- wallet.read / wallet.settle
- audit.read
- service.provider.review (هدف؛ فقط پس از Service API contract)

## قواعد

- permissionها در API مالک enforce می‌شوند؛ UI فقط منو و action را مطابق مجوز نمایش می‌دهد.
- تفکیک وظایف برای تغییرات حساس رعایت شود.
- Support Operator فقط با ticket، reason، scope و زمان انقضا به داده محدود دسترسی می‌گیرد.
- تأیید کسب‌وکار، تغییر Tenant، grant/revoke مجوز، سیاست مالی/لجستیک، export و تغییر دسترسی audit می‌شود.
- service provider role با business product permission متفاوت است.
- دسترسی مستقیم به دیتابیس ممنوع.
- secret و token داخلی در browser ذخیره نمی‌شود.
- permissionهای marked as target تا زمان وجود API واقعی قابل استفاده نیستند.
