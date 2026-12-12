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
- GET /api/panel/orders
- GET /api/panel/orders/:orderCode
- GET /api/panel/orders/:orderCode/meta/events
- GET /api/panel/orders/:orderCode/financial — اسناد مالی و تراکنش‌های دفتر فرعی Wallet با ارجاع به orderCode
- POST /api/panel/orders/:orderCode/meta/events
- POST /api/integration/organizations/applications
- POST /api/integration/orders
- POST /api/integration/orders/:orderCode/business-reference
- POST /api/integration/orders/:orderCode/meta/events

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

## Marketplace Orders

- شماره تجاری دهات مستقل از MongoDB ObjectId است: `DYYMMNNNNNN`.
- Business باید شماره داخلی tenant خود را در `businessOrderCode` بفرستد؛ Core شماره سراسری `orderCode` را تولید می‌کند. شناسه سفارش مبدأ با sourceSystem و sellerTenantId یکتا می‌شود.
- هر ردیف در `order_items` سند جداگانه است و با `orderCode` به سفارش متصل می‌شود.
- وضعیت‌های سفارش و تاریخچه در `orderMeta` نگهداری می‌شوند؛ رویدادهای status باید idempotent و مطابق transition map باشند.
- اسناد مالی Wallet با `referenceType=marketplace_order` و `referenceId=orderCode` به سفارش مرتبط می‌شوند.

## قواعد نام‌گذاری

- مسیرها lowercase و singular برای resourceهای اصلی هستند.
- collection با GET و ساخت با POST انجام می‌شود.
- تغییر resource با PATCH و بایگانی با DELETE نرم انجام می‌شود.
- actionهای دامنه‌ای به شکل sub-resource یا command مشخص تعریف می‌شوند.
- از نام‌گذاری route بر اساس نام component یا صفحه UI خودداری می‌شود.
