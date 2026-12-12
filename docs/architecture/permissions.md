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


## نمایش مجوزها در API Explorer

Core در runtime نقش و permission را با PanelAccessGuard و metadataهای RequireRoles و RequireAccess بررسی می‌کند. در وضعیت فعلی، RequireAccess از SetMetadata استفاده می‌کند و به‌صورت خودکار در OpenAPI operation ظاهر نمی‌شود. بنابراین Explorer نباید از روی نام مسیر یا tag مجوز را حدس بزند. راهکار مطلوب، انتشار extension استانداردی مانند x-required-permissions و x-required-roles در OpenAPI از metadata همان controller/handler است. تا آن زمان، Explorer باید فقط Bearer security و توضیحات موجود در OpenAPI را نشان دهد و enforce را به Core واگذار کند.
