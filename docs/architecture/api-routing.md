# API Routing and Swagger Groups

## اصول

API route بر اساس audience و سطح دسترسی جدا می‌شود؛ route به‌تنهایی مالکیت دامنه را تعیین نمی‌کند.

| Prefix | Audience | Authentication |
|---|---|---|
| /api/web/* | وب/مصرف‌کننده | در حال حاضر controller عمومی Core برای این گروه ثبت نشده است |
| /api/panel/* | پنل‌های مدیریتی | JWT با audience=panel، نقش و permission claim |
| /api/integration/* | سرویس به سرویس | فعلاً یک CORE_INTEGRATION_API_KEY مشترک؛ service principal مستقل هنوز لازم است |
| /api/health/* | مانیتورینگ | عمومی، بدون داده حساس |

## نمونه مسیرها

- POST /api/panel/auth/login
- GET /api/panel/customer
- POST /api/panel/customer
- GET /api/health/live
- GET /api/health/ready
- POST /api/integration/logistics/ready-orders
- POST /api/integration/analytics/sales-events
- POST /api/integration/wallets/:walletId/deposits
- POST /api/integration/organizations/applications

نمونه /api/web/cart صرفاً الگوی نام‌گذاری است. مالکیت Cart مصرف‌کننده با dehaat-b2c است و endpoint آن در Core پیاده نمی‌شود.

## وضعیت فعلی و شکاف امنیتی

- src/main.ts همه controllerها را به یک Swagger document اضافه می‌کند؛ بنابراین مسیرهای integration در Swagger فعلی نیز دیده می‌شوند. این با سیاست مطلوب انتشار مستندات عمومی سازگار نیست و باید Swagger عمومی و داخلی جدا یا مسیرهای داخلی از سند عمومی حذف شوند.
- Integration Guard فعلی یک کلید مشترک را بررسی می‌کند؛ تا زمان service principal و permission مستقل، این سازوکار فقط برای شبکه محدود و سرویس‌های کاملاً مورد اعتماد مناسب است.
- مسیر /api/internal/* در سورس فعلی پیاده‌سازی نشده است؛ گروه واقعی ارتباط سرویس به سرویس /api/integration/* است.

## Swagger

- UI: /api/docs
- تمام endpointها باید ApiTags متناسب با audience و دامنه داشته باشند.
- endpoint محافظت‌شده باید Bearer scheme و نقش‌های مجاز را مستند کند.
- DTOها باید نمونه و محدودیت فیلدها داشته باشند.
- endpointهای internal در مستند جداگانه و محدودشده منتشر خواهند شد؛ نباید در Swagger عمومی قابل مشاهده باشند.

## قواعد نام‌گذاری

- مسیرها lowercase و singular برای resourceهای اصلی هستند.
- collection با GET و ساخت با POST انجام می‌شود.
- تغییر resource با PATCH و بایگانی با DELETE نرم انجام می‌شود.
- actionهای دامنه‌ای به شکل sub-resource یا command مشخص تعریف می‌شوند.
- از نام‌گذاری route بر اساس نام component یا صفحه UI خودداری می‌شود.
