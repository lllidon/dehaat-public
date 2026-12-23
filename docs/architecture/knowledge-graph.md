# Business Knowledge Graph

> آخرین بازبینی: 2026-12-17 — مبنا: سورس شاخه main. Business یک ERP مستقل است و اتصال بازارگاه قابلیت اختیاری آن است.

## گراف عملیاتی

~~~mermaid
flowchart TB
  OWNER[Business Owner / Staff]
  PANEL[Business Panel]
  API[Business API]
  OWNER --> PANEL --> API
  API --> AUTH[Local Auth / Core SSO Adapter]
  API --> TENANT[Tenant Resolver]
  TENANT --> DB[(Tenant Database)]
  TENANT --> USERS[Users / Roles / Local Permissions]
  DB --> CUSTOMER[Private Customers / Suppliers]
  DB --> PRODUCT[Local Products / Core Product References]
  PRODUCT --> PRICE[Price Tiers / Units]
  PRODUCT --> STOCK[Warehouse / Inventory Ledger]
  CUSTOMER --> SALES[Sales Cart / Invoice / Payments]
  DB --> PURCHASE[Procurement / Purchase Receipts]
  SALES --> GL[Double-entry Accounting]
  PURCHASE --> GL
  API -. connected mode .-> CORE[Core Identity / Organization / Tenant / Catalog]
  API --> OFFER[Business Marketplace Offer Aggregator]
  OFFER --> TENANTS[Active Business Tenants]
  TENANTS --> DB
  API -. intended order bridge .-> COREORDER[Core Seller Orders]
~~~

## مالکیت و استقلال

| موجودیت | مالک | نکته |
|---|---|---|
| Local users, sessions, roles | Business | هویت و مجوز داخلی Tenant |
| Core member identity | Core | فقط در حالت SSO متصل |
| Tenant data and customer accounts | Business | مستقل و tenant-scoped |
| Local product, price, unit and stock | Business | منبع اصلی ERP |
| Imported Core product reference | Core reference + Business mapping | داده عملیاتی محلی در Business |
| Sales, purchase, invoice and journal | Business | مستقل از Core |
| Marketplace business offer projection | Website aggregation from Business API | قیمت و موجودی از دیتابیس Tenant خوانده می‌شود |
| Canonical marketplace order | Core | مرجع سفارش بین‌سرویسی |
| Local marketplace invoice and stock movement | Business | پس از دریافت سفارش معتبر |

## دو حالت اجرا

- Standalone: با غیرفعال بودن Core integration، Business از شناسه و دیتابیس مستقل استفاده می‌کند؛ ورود محلی، مشتریان، کالا، خرید، فروش، انبار، فاکتور و حسابداری در همان Tenant اجرا می‌شوند.
- Connected: سازمان و Tenant از Core resolve می‌شوند و SSO/کاتالوگ/عرضه بازارگاه فعال می‌شوند؛ مالکیت حسابداری و داده محلی تغییر نمی‌کند.
- Connected outage: Tenant resolver در حالت متصل به Core وابسته است و cache آن ۱۵ ثانیه است؛ پس از انقضای cache، fallback پایدار به descriptor محلی وجود ندارد. بنابراین استقلال Standalone پیاده‌سازی شده، اما تداوم عملیات در زمان قطع Core برای Tenant متصل تضمین نشده است.

## عرضه Business در بازارگاه

<<<<<<< HEAD
محصول محلی در Business با permissionهای catalog ایجاد می‌شود. انتشار عرضه در پلتفرم، در صورت فعال بودن کانال، مجوز جدا و قرارداد جدا می‌خواهد. نقش سرویس‌دهنده مجوز محصول ایجاد نمی‌کند.

## دفتر مشترک دانش

گراف بین دامنه‌ها و دفتر تصمیم‌ها در `F:/Dehaat/Dehaat-Business/docs/knowledge/README.md` نگهداری می‌شوند.
=======
- Website از \`GET /integration/marketplace/business-offers/:coreProductId\` در Business استفاده می‌کند.
- Business فهرست Tenantهای فعال را از Core می‌گیرد و قیمت خرده‌فروشی، موجودی آزاد و انبار دارای موقعیت معتبر را از دیتابیس هر Tenant می‌خواند.
- این مسیر aggregator زنده است؛ از یک projection ذخیره‌شده در Core تغذیه نمی‌شود.
- مسیر قدیمی \`syncBusinessMarketplaceOffer\` در Business به \`/internal/business-catalog/business-offers/sync\` اشاره می‌کند؛ چنین مسیر sync در Core main وجود ندارد و Header آن نیز با \`CoreIntegrationGuard\` فعلی هم‌خوان نیست. این مسیر نباید به‌عنوان اتصال عملیاتی تأییدشده تلقی شود.

## سفارش‌های بازارگاه Business — شکاف باز

- Scheduler کسب‌وکارها هر ۳۰ ثانیه تلاش می‌کند سفارش‌ها و تسویه‌های معلق را از \`/internal/business-orders\` بخواند.
- Business برای این درخواست از \`x-internal-service-token\` استفاده می‌کند؛ Core main فعلی \`x-core-integration-key\` را می‌پذیرد و مسیر seller order آن \`/integration/orders/seller/:organizationId\` است.
- Controller متناظر با مسیرهای \`/internal/business-orders\` در Core main پیدا نشد.
- بنابراین نمایش عرضه Business در بازارگاه موجود است، اما ورود سفارش، رزرو موجودی، صدور فاکتور و تسویه Business از مسیر Scheduler فعلی end-to-end تأیید نشده است.

## قواعد عملیاتی

- انتشار عرضه در بازارگاه نباید شرط استفاده از ERP باشد.
- موجودی فیزیکی، رزروشده و آزاد باید جداگانه محاسبه شوند.
- فروش مستقیم و فروش بازارگاه باید روی یک دفتر موجودی مشترک اثر بگذارند.
- فاکتور و دفتر کل Business فقط در Business ثبت می‌شوند؛ Core صرفاً سفارش رسمی و تعهدات پلتفرمی را نگهداری می‌کند.
>>>>>>> 064269a03e593452ea0fc80a6464d98011ee0693
