# هویت مرکزی و SSO اعضا — وضعیت پیاده‌سازی

> آخرین بازبینی: 2026-12-17. این سند وضعیت main را ثبت می‌کند و جایگزین قرارداد OpenAPI نیست.

## تجربه عضو

عضو یک حساب مرکزی دارد. Business و Service بر اساس عضویت و capability در دسترس قرار می‌گیرند. یک شخص می‌تواند هم‌زمان عضو سازمان بنکداری، تولیدکننده یا ارائه‌دهنده خدمت باشد؛ این نقش‌ها حساب انسانی جداگانه نمی‌سازند.

## پیاده‌سازی موجود در main

- Member login با authorization code یک‌بارمصرف و PKCE S256.
- client allowlist و redirect URI allowlist.
- token exchange با audience مجزای \`dehaat-business-api\` و \`dehaat-service-api\`.
- introspection توکن و کنترل tokenVersion.
- browser session مرکزی با HttpOnly cookie و revoke از طریق افزایش tokenVersion.
- API عضویت سازمان و resolve Tenant برای عضو Business.
- Business SSO adapter که هویت مرکزی را به کاربر محلی Tenant نگاشت می‌کند و نشست/refresh token محلی صادر می‌کند.
- Service MemberAuthGuard که توکن مرکزی را introspect و capability پایه را بررسی می‌کند.

## محدودیت‌های مهم

- این پیاده‌سازی PKCE اختصاصی است؛ OIDC Provider کامل با discovery و ID Token در سورس مشاهده نشده است.
- Capability Grant دارای scopeType و scopeId است، اما endpoint check فعلی scopeId را نمی‌گیرد و Resource Scope را enforce نمی‌کند.
- Business در هر درخواست Tenant descriptor را از Core resolve می‌کند؛ cache فقط ۱۵ ثانیه است. Connected outage پس از cache می‌تواند درخواست را مختل کند.
- نشست Business هنگام SSO، نقش و capabilityهای مرکزی را snapshot می‌کند. لغو عضویت یا grant پس از صدور نشست، لزوماً نشست Business را فوراً revoke نمی‌کند.
- Session inventory و federation کامل بین همه برنامه‌ها تأیید نشده است.

## استقلال Business

- Standalone: ورود محلی و عملیات ERP در دیتابیس مستقل اجرا می‌شوند.
- Connected: SSO و امکانات پلتفرمی فعال‌اند؛ مشتریان خصوصی، کالا، انبار، فاکتور و دفتر کل همچنان متعلق به Business هستند.
- هدف تاب‌آوری: قطع Core فقط قابلیت‌های وابسته به پلتفرم را متوقف یا در صف بگذارد؛ عملیات محلی Tenant متصل نیز باید با descriptor معتبر و policy انقضا ادامه یابد.

## معیار تکمیل مرحله هویت و دسترسی

1. قرارداد PKCE/token/introspection و client registry نسخه‌دار و تست‌شده باشد.
2. scopeهای global، organization و resource در API check و guardهای مالک داده enforce شوند.
3. revoke عضویت، grant، حساب و نشست در Business/Service با SLA مشخص propagate شود.
4. Tenant Resolution مستقل از درخواست synchronous به Core، با cache/descriptor امن و invalidation کنترل‌شده باشد.
5. تست‌های cross-tenant، cross-organization، audience confusion، replay، PKCE، revoke و outage در CI اجرا شوند.
6. Business Standalone و Connected هر دو آزمون کامل فروش، خرید، انبار و حسابداری را بگذرانند.

تا تحقق معیارهای بالا، مرحله دوم «پیاده‌سازی پایه موجود، تکمیل‌نشده» است.
