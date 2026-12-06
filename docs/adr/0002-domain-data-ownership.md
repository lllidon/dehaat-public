# ADR-0002: مالکیت دامنه و داده در Website

- وضعیت: Accepted به‌عنوان مرز هدف؛ جزئیات endpointها نیازمند قرارداد
- دامنه: Website

## تصمیم

Website مالک محتوای عمومی و SEO است؛ تراکنش، داده خصوصی و workflow کانال‌های دیگر را نگهداری نمی‌کند.

## قواعد

- هر entity یک مالک authoritative دارد.
- سایر مخازن فقط reference، snapshot لازم یا read model مجاز نگهداری می‌کنند.
- هیچ dual-writer بدون قرارداد consistency و reconciliation مجاز نیست.
- دسترسی خواندن نیز باید با tenant/organization scope کنترل شود.
- مالکیت داده در صورت تغییر باید با ADR جدید و migration plan ثبت شود.
