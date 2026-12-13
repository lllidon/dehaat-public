# Service Boundaries and Authority

## مسئولیت Service

Service دامنه مستقل ارائه خدمات در اکوسیستم دهات است. این سامانه پروفایل تخصصی ارائه‌دهنده، صلاحیت، محدوده، ظرفیت، فهرست خدمت، درخواست، تخصیص، اجرای مأموریت و مدرک انجام را مدیریت می‌کند.

## ماتریس مالکیت

| حوزه | مالک | مرز |
|---|---|---|
| Person identity / SSO | Core | Service فقط subject و claim معتبر را مصرف می‌کند |
| Organization / Membership / Capability | Core | scope و عضویت پلتفرمی از API |
| Service Provider Profile | Service | اطلاعات تخصصی و وضعیت احراز خدمت |
| Skill / Qualification / Credential | Service | reference به مرجع صادرکننده در صورت نیاز |
| Service Area / Availability / Capacity | Service | محدوده و زمان ارائه |
| Service Catalog / Listing | Service | شرایط ارائه خدمت |
| Service Request / Assignment / Job | Service | workflow عملیاتی خدمت |
| Proof of Service / Rating / Dispute | Service | audit و تاریخچه |
| Product / Price / Inventory / Invoice | Business | Service مالک نیست |
| Reference Product Catalog | Core | فقط read/reference در صورت نیاز |
| Payment / Wallet / Settlement | Core یا مالک مالی قرارداد | Service فقط reference و status |
| Public Website | Website | معرفی عمومی؛ بدون عملیات |
| Tender / Raw Material Sourcing | Trade | آینده؛ خارج از فاز فعال |

## هویت و عضویت

- Service از هویت مرکزی Core استفاده می‌کند.
- عضویت یا صلاحیت خدماتی در Service ثبت می‌شود؛ حساب انسانی جدید ساخته نمی‌شود.
- یک شخص می‌تواند هم‌زمان عضو Business و Service باشد.
- نقش خدماتی به‌تنهایی مجوز مدیریت محصول یا انبار Business نیست.
- هر درخواست باید subject، organization، capability و scope معتبر داشته باشد.

## عدم تداخل با Business

- Service هیچ اتصال مستقیمی به دیتابیس Business ندارد.
- Service برای درخواست خدمت می‌تواند از Business فقط اطلاعاتی را بخواند که API و مجوز صریح اجازه داده‌اند.
- راننده، بازرس، نیروی برداشت و انباردار service roles هستند؛ آن‌ها لزوماً Tenant یا کاربر حسابداری Business نیستند.
- اگر ارائه‌دهنده خدمت همچنین تولیدکننده/فروشنده باشد، محصول در Business مدیریت می‌شود و مجوز محصول جداگانه بررسی می‌شود.

## مرز مالی

- Service می‌تواند نرخ توافقی/پیشنهادی و reference مالی مأموریت را نگهداری کند.
- موجودی کیف پول، دفتر کل، پرداخت و تسویه قطعی متعلق به سرویس مالی مصوب است.
- تغییر وضعیت Job به completed به‌تنهایی به معنی پرداخت یا تسویه نیست.

## امنیت

- هیچ دسترسی مستقیم به دیتابیس Core یا Business مجاز نیست.
- هر API باید authorization سمت سرور و scope resource را enforce کند.
- مدارک هویتی/تخصصی private و با دسترسی محدود نگهداری شوند.
- دسترسی اپراتور پشتیبانی محدود، زمان‌دار و audit شده باشد.
