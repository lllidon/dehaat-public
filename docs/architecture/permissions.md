# Core Authorization Model

## اصل

مجوز در سرویس مالک داده enforce می‌شود. نقش فرانت‌اند یا نام route به‌تنهایی مجوز ایجاد نمی‌کند. مدل نهایی می‌تواند ترکیبی از RBAC و ABAC باشد: نقش + سازمان/tenant + رابطه + scope منبع + وضعیت.

## نقش‌های مفهومی

| نقش | اختیار پایه |
|---|---|
| Anonymous | خواندن داده عمومی مجاز |
| Customer | منابع شخصی و سفارش‌های خودش |
| Member | عملیات مربوط به عضویت معتبر |
| Business Owner/Representative | فقط عملیات مرتبط با کسب‌وکار تأییدشده |
| Platform Admin | عملیات مرکزی بر اساس permission |
| Catalog Moderator | مدیریت کاتالوگ در scope |
| Logistics Operator | عملیات لجستیک در scope |
| Support Operator | دسترسی محدود، زمان‌دار و audit شده |
| Service Principal | endpointهای داخلی مشخص و فقط server-to-server |

## قواعد

- احراز هویت با access token معتبر و audience مناسب.
- tenant/business scope از Core resolve می‌شود.
- service principal از کاربر انسانی جداست.
- service tokenها کوتاه‌دامنه، قابل rotation و فقط server-side هستند.
- دسترسی داخلی با allowlist endpoint و permission اختصاصی کنترل می‌شود.
- عملیات admin، tenant resolve، تغییر حساب تسویه و داده حساس audit می‌شود.
- شناسه رکورد در URL جایگزین مجوز مالکیت نیست.
- پشتیبانی cross-tenant به صورت پیش‌فرض ممنوع است.
