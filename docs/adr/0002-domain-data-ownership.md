# ADR-0002: مالکیت دامنه و داده در Core

- وضعیت: Accepted به‌عنوان مرز هدف؛ جزئیات endpointها نیازمند قرارداد
- دامنه: Core

## تصمیم

Core مالک هویت مرکزی، سازمان، Tenant Registry، کاتالوگ مرجع و سرویس‌های مشترک است؛ داده عملیاتی داخلی Business و Trade در دامنه مالک باقی می‌ماند.

## قواعد

- هر entity یک مالک authoritative دارد.
- سایر مخازن فقط reference، snapshot لازم یا read model مجاز نگهداری می‌کنند.
- هیچ dual-writer بدون قرارداد consistency و reconciliation مجاز نیست.
- دسترسی خواندن نیز باید با tenant/organization scope کنترل شود.
- مالکیت داده در صورت تغییر باید با ADR جدید و migration plan ثبت شود.

## موارد باز

هر entity که در migration-map یا boundaries با وضعیت نیازمند تصمیم مشخص شده، تا تصویب ADR اختصاصی نباید به‌صورت دوگانه پیاده‌سازی شود.
