# Business Knowledge Graph

## گراف عملیاتی

~~~mermaid
flowchart TB
  OWNER[Business Owner / Staff]
  PANEL[Business Panel]
  API[Business API]
  OWNER --> PANEL --> API
  API --> AUTH[Local Auth or Core SSO Adapter]
  API --> TENANT[Tenant Context]
  TENANT --> DB[(Tenant Database)]
  TENANT --> USERS[Users / Roles / Permissions]
  TENANT --> CUSTOMER[Customers / Suppliers]
  TENANT --> PRODUCT[Products / Categories / Brands]
  PRODUCT --> PRICE[Price Tiers / Units]
  PRODUCT --> STOCK[Warehouse / Inventory Ledger]
  CUSTOMER --> SALES[Cart / Invoice / Payments]
  TENANT --> PURCHASE[Procurement / Purchase Receipts]
  SALES --> GL[Double-entry Accounting]
  PURCHASE --> GL
  API -. Optional integration .-> CORE[Core Identity / Catalog / Platform APIs]
  API -. Optional service link .-> SERVICE[Service API]
~~~

## مالکیت

| موجودیت | مالک | نکته |
|---|---|---|
| User identity | Business local auth یا Core identity در حالت connected | نگاشت با stable subject و audit |
| Tenant / business data | Business | tenant scoped |
| Customer / Supplier | Business | private |
| Product / Price / Unit | Business | local catalog |
| Core product reference | Core | optional import/reference |
| Warehouse / Stock / Movement | Business | ledger-based |
| Cart / Invoice / Procurement | Business | standalone capable |
| Journal / Receivable | Business | tenant-local |
| Service profile / job | Service | فقط از API رسمی |

## حالت اتصال

- Standalone: تمام جریان‌های اصلی در Business و بدون Core اجرا می‌شوند.
- Core-connected: SSO و قابلیت‌های پلتفرمی فعال می‌شوند؛ مالکیت داده عملیاتی تغییر نمی‌کند.
- قطع Core: فروش، انبار، فاکتور و حسابداری ادامه می‌یابند؛ فقط قابلیت‌های وابسته به پلتفرم متوقف یا در صف همگام‌سازی می‌مانند.

## مجوز عرضه محصول

محصول محلی در Business با permissionهای catalog ایجاد می‌شود. انتشار عرضه در پلتفرم، در صورت فعال بودن کانال، مجوز جدا و قرارداد جدا می‌خواهد. نقش سرویس‌دهنده مجوز محصول ایجاد نمی‌کند.

## دفتر مشترک دانش

گراف بین دامنه‌ها و دفتر تصمیم‌ها در `F:/Dehaat/Dehaat-Business/docs/knowledge/README.md` نگهداری می‌شوند.
