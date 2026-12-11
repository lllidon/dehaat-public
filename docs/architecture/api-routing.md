# API Routing and Swagger Groups

## اصول

API route بر اساس audience و سطح دسترسی جدا می‌شود؛ route به‌تنهایی مالکیت دامنه را تعیین نمی‌کند.

| Prefix | Audience | Authentication |
|---|---|---|
| /api/web/* | وب/مصرف‌کننده | endpoint-specific; public یا customer token |
| /api/panel/* | پنل‌های مدیریتی | JWT با audience=panel و RBAC |
| /api/internal/* | سرویس به سرویس | service identity و permission محدود |
| /api/health/* | مانیتورینگ | عمومی، بدون داده حساس |

## نمونه مسیرها

- POST /api/panel/auth/login
- GET /api/panel/customer
- POST /api/panel/customer
- GET /api/health/live
- GET /api/health/ready

نمونه /api/web/cart صرفاً الگوی نام‌گذاری است. مالکیت Cart مصرف‌کننده با dehaat-b2c است و endpoint آن در Core پیاده نمی‌شود.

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
