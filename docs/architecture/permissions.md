# Core Authorization Model

## اصل

مجوز در سرویس مالک داده enforce می‌شود. نام route یا نقش ظاهری فرانت‌اند به‌تنهایی مجوز ایجاد نمی‌کند. مدل هدف ترکیبی از RBAC و ABAC است: نقش + سازمان/tenant + رابطه + scope منبع + وضعیت.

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

## پیاده‌سازی فعلی

- ورود پنل در POST /api/panel/auth/login انجام می‌شود.
- JWT پنل با audience=panel، issuer=dehaat-core و اعتبار ۱۵ دقیقه صادر می‌شود.
- نقش‌های اجرایی فعلی: platform_admin و customer_manager.
- مسیرهای Panel با PanelAccessGuard و RequireRoles محافظت می‌شوند.
- Bootstrap مدیر اولیه فقط با BOOTSTRAP_ADMIN_EMAIL و BOOTSTRAP_ADMIN_PASSWORD انجام می‌شود.
- اگر حساب bootstrap از قبل وجود داشته باشد، رمز و نقش آن بازنویسی نمی‌شود.

## مرزبندی ماژول احراز هویت

- IdentityModule مالک پیکربندی JWT، صدور توکن و اعتبارسنجی توکن پنل است.
- IdentityModule فقط قرارداد PANEL_TOKEN_VERIFIER را export می‌کند؛ ماژول‌های مصرف‌کننده به JwtService یا تنظیمات داخلی JWT وابسته نمی‌شوند.
- هر Feature Module که روی Controller خود از @UseGuards(PanelAccessGuard) استفاده می‌کند، PanelAccessGuard را در providers همان ماژول ثبت و IdentityModule را import می‌کند.
- در Feature Moduleها نباید JwtModule.register() یا secret مستقل دیگری تعریف شود.
- Guard در محدوده Feature Module اجرا می‌شود، اما اعتبارسنجی توکن را از Port صادرشده توسط Identity دریافت می‌کند. این الگو از خطای dependency resolution و تکرار پیکربندی امنیتی جلوگیری می‌کند.

## قواعد

- احراز هویت با access token معتبر و audience مناسب.
- tenant/business scope از Core resolve می‌شود.
- service principal از کاربر انسانی جداست.
- service tokenها کوتاه‌دامنه، قابل rotation و فقط server-side هستند.
- دسترسی داخلی با allowlist endpoint و permission اختصاصی کنترل می‌شود.
- عملیات admin، tenant resolve، تغییر حساب تسویه و داده حساس audit می‌شود.
- شناسه رکورد در URL جایگزین مجوز مالکیت نیست.
- دسترسی cross-tenant به صورت پیش‌فرض ممنوع است.


## ساختار زون و شعبه

- هر زون به یک استان مرجع متصل است و برای هر provinceCode فقط یک زون فعال/غیرفعال قابل تعریف است.
- زون‌ها توسط Platform Admin ایجاد می‌شوند؛ مدیر زون یک انتصاب سازمانی با scope زون دریافت می‌کند.
- مدیر زون شعبه‌های همان زون را ایجاد و مدیر شعبه را منصوب می‌کند.
- کاربران فروش، انبار و مالی با assignment شعبه‌ای ایجاد می‌شوند؛ نقش و مجوزها در سطح انتصاب نگهداری می‌شوند.
- نگاشت مشتری بر اساس provinceCode به zoneId انجام می‌شود. تمام شعب یک زون به فهرست مشتریان همان زون دسترسی خواندن/عملیات مجاز دارند.
- هر سفارش zoneId و branchId مستقل دارد. سفارش بدون branchId در صف تخصیص زون باقی می‌ماند تا مدیر زون آن را به شعبه‌ای از همان زون واگذار کند.
- PanelAccessGuard انتصاب‌های فعال را از دیتابیس resolve می‌کند؛ scope و permissionهای انتصاب در هر درخواست محاسبه می‌شوند و صرفاً به ادعای JWT یا شناسه ارسالی فرانت‌اند اعتماد نمی‌شود.
- نقش سازمانی، مجوز عملیاتی و scope داده مستقل‌اند؛ دسترسی شعبه‌ای از دسترسی سراسری Platform Admin جداست.
