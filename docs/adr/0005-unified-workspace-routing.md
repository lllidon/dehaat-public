# ADR-0005: مسیریابی داخلی فضای کاری یکپارچه دهات

- وضعیت: Accepted
- تاریخ: 2026-12-14

## تصمیم
1. مشتری تنها از مسیر /account درخواست ارتقای حساب ثبت می‌کند.
2. پس از تأیید Core، ورود به فضای کاری از /workspace انجام می‌شود.
3. Business Panel و Service Panel با Next.js rewrites در مسیرهای same-origin /workspace/business و /workspace/services ارائه می‌شوند.
4. لینک‌دهی به دامنه‌های مستقل پنل‌ها در تجربه کاربر وجود ندارد.
5. هر پنل با PKCE و نشست مرکزی Core توکن مخصوص API مالک خود را دریافت می‌کند.

## پیکربندی
- BUSINESS_PANEL_ORIGIN: مبدأ داخلی اجرای Business Panel.
- SERVICE_PANEL_ORIGIN: مبدأ داخلی اجرای Service Panel.
- پنل‌ها باید با Vite base path متناظر build شوند و redirect URI همان مسیر داخلی در CORE_OIDC_CLIENTS ثبت شود.
