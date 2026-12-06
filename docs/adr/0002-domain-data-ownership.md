# ADR-0002: مالکیت دامنه و داده در Business

- وضعیت: Accepted به‌عنوان مرز هدف؛ جزئیات endpointها نیازمند قرارداد
- دامنه: Business

## تصمیم

Business مالک داده عملیاتی tenant شامل مشتری، محصول محلی، قیمت، انبار، فاکتور و دفتر کل داخلی است؛ Core فقط هویت، تأیید و کاتالوگ مرجع را ارائه می‌کند.

## قواعد

- هر entity یک مالک authoritative دارد.
- سایر مخازن فقط reference، snapshot لازم یا read model مجاز نگهداری می‌کنند.
- هیچ dual-writer بدون قرارداد consistency و reconciliation مجاز نیست.
- دسترسی خواندن نیز باید با tenant/organization scope کنترل شود.
- مالکیت داده در صورت تغییر باید با ADR جدید و migration plan ثبت شود.

## موارد باز

هر entity که در migration-map یا boundaries با وضعیت نیازمند تصمیم مشخص شده، تا تصویب ADR اختصاصی نباید به‌صورت دوگانه پیاده‌سازی شود.
