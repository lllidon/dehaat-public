# Core Migration Map

## منبع بررسی‌شده

sarichain-back روی main؛ README، package.json، src/modules و docs/architecture/hybrid-shipping.md بررسی شده‌اند. منبع فعلی NestJS/TypeScript/Mongoose است.

## نگاشت اولیه

| ماژول منبع | مقصد هدف | اقدام |
|---|---|---|
| auth | Core Identity | حفظ دامنه و بازبینی token/session |
| members | Core Membership | حفظ و شفاف‌سازی user/person |
| organization | Core Organization | حفظ |
| businesses | Business Approval / Registry | حفظ فقط هویت/وضعیت مرکزی کسب‌وکار |
| categories, brands, products, catalog, catalog-common | Core Catalog | حفظ مرجع کاتالوگ؛ جدا از Business Product |
| locations | Core Location | حفظ |
| directory | Core Directory | حفظ API و moderation عمومی |
| inspections | Core Inspection | حفظ policy و workflow مرکزی |
| logistics | Core Logistics | حفظ در Core modular boundary؛ جداسازی سرویس فقط با ADR |
| visitor-tracking | Core Tracking | حفظ ingestion و privacy controls |
| business-integration | Internal Integration | بازبینی auth و contract |
| cart و web_carts | dehaat-b2c | استخراج cart aggregate، persistence، merge و mutation؛ Core فقط quote/availability و checkout validation را ارائه می‌کند |
| home-slides | احتمالاً Website/B2C | تفکیک محتوای عمومی از merchandising |
| web-catalog.controller | API presentation | فقط endpointهای public catalog بمانند؛ منطق storefront منتقل شود |

## قواعد مهاجرت

1. ابتدا route، DTO، schema، service و consumerها inventory شوند.
2. هر collection یک owner رسمی داشته باشد؛ دو سرویس نباید writer هم‌زمان برای یک collection داشته باشند.
3. API قدیمی با adapter موقت پشت قرارداد نسخه‌بندی‌شده قرار گیرد.
4. مهاجرت data با dual-write بدون idempotency ممنوع است.
5. هر مرحله شامل contract test، regression test و rollback plan باشد.
6. هیچ‌کدام از ماژول‌ها تا زمان تصویب ADR صرفاً بر اساس نام پوشه منتقل نشوند.

## موارد نیازمند تصمیم

- قرارداد نهایی Cart API و migration داده web_carts به B2C
- مالک home slides و محتوای merchandising
- مرز Offer Projection در Core و Business Product/price/stock source در Business
- مرز payment/settlement پلتفرم
- retention و anonymization برای Visitor Tracking
- پیشوند واقعی endpointهای internal؛ اسناد legacy درباره /api اختلاف دارند.
