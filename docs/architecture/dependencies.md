# Core Dependencies and Requirements

## وابستگی‌های فنی

| وابستگی | وضعیت/الزام | کاربرد |
|---|---|---|
| MongoDB | فعلی و ضروری | هویت، سازمان، کاتالوگ و داده‌های پلتفرم |
| MongoDB Replica Set | اختیاری | قابلیت‌های پیشرفته تراکنشی؛ راه‌اندازی پایه نباید به آن وابسته باشد |
| Object Storage | در صورت فعال بودن فایل/تصویر | تصاویر کاتالوگ، مدارک و assets |
| OSRM-compatible routing | برای محاسبه مسیر | فاصله جاده‌ای و برآورد لجستیک؛ fallback باید شفاف باشد |
| Redis/Cache | اختیاری/نیازمند تصمیم | cache، rate limit یا هماهنگی |
| Message Broker | مرحله بعد | event delivery و پردازش ناهمزمان |
| dehaat-contracts | ضروری | OpenAPI و event schemaهای منتشرشده |

## وابستگی‌های بین مخزنی

| مصرف‌کننده | نیاز |
|---|---|
| dehaat-b2c | هویت، کاتالوگ، بازار، سفارش، پرداخت/تحویل و Tracking |
| dehaat-business | tenant resolve، تأیید کسب‌وکار و کاتالوگ مرجع |
| dehaat-trade | هویت، سازمان، کاتالوگ و reference سفارش/لجستیک |
| dehaat-core-panel | APIهای مدیریت مرکزی |
| dehaat-trade-panel | فقط هویت/داده مرجع لازم؛ عملیات Trade از Trade API |
| dehaat-website | API عمومی directory/content در صورت نیاز |
| dehaat-contracts | انتشار قراردادهای provider متعلق به Core |

## نیازمندی‌های معماری

- NestJS modular architecture و DTO validation در صورت حفظ پشته فعلی.
- APIهای public و internal از نظر auth, rate limit و audience تفکیک شوند.
- service tokenها فقط server-side و با rotation نگهداری شوند.
- endpoint داخلی برای resolve tenant و catalog باید audit و محدودسازی دسترسی داشته باشد.
- tenant descriptor از منبع معتبر و با امضای/اعتبارسنجی مناسب پذیرفته شود.
- عملیات حساس با idempotency و correlation ID همراه باشند.
- MongoDB standalone باید برای مسیرهای پایه پشتیبانی شود.
- لاگ‌ها نباید token، password، service secret یا اطلاعات شخصی غیرضروری ثبت کنند.

## مسیرهای داخلی تأییدشده در منبع فعلی

بازبینی src/main.ts نشان می‌دهد global prefix با setGlobalPrefix تنظیم نشده است. Controllerهای Core از مسیرهای زیر استفاده می‌کنند:
- POST /internal/business-tenants/resolve
- GET /internal/business-tenants/active
- GET /internal/business-catalog/:collection و مسیرهای جزئی مرتبط

در Business Backend نیز CoreIntegrationService درخواست resolve را به baseUrl + /internal/business-tenants/resolve می‌فرستد. بنابراین در منبع فعلی نباید /api به این مسیرها اضافه شود. این مسیرها هنوز باید به‌صورت OpenAPI رسمی در dehaat-contracts استخراج و منتشر شوند؛ وضعیتشان در این سند «تأییدشده در source فعلی، منتشرنشده در registry» است.

## ترتیب وابستگی

Identity/Organization → Tenant Registry → Catalog & Market APIs → Orders → Logistics/Payments. هیچ ماژول نباید به UI یا repo کانال وابسته شود.
