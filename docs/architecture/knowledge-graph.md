# Business Knowledge Graph

## گراف دامنه

~~~mermaid
flowchart TD
  CORE[Core Identity / Tenant / Catalog]
  CORE --> TEN[Tenant Descriptor]
  TEN --> BIZ[Business Workspace]

  BIZ --> USERS[Business Users]
  USERS --> ROLES[Roles / Permissions]
  BIZ --> CUSTOMER[Customers]
  BIZ --> SUPPLIER[Suppliers]
  BIZ --> BRANCH[Branches]
  BRANCH --> WH[Warehouses]

  BIZ --> CAT[Local Catalog]
  CAT --> BP[Business Product]
  BP --> PRICE[Price Tiers]
  BP --> UNIT[Units / Conversion]
  BP --> PUB[Published Offer Terms]
  PUB --> SYNC[Core Marketplace Offer Projection]
  WH --> STOCK[Stock Balance]
  STOCK --> MOV[Stock Movement Ledger]

  BIZ --> CART[Sales Cart]
  CART --> INV[Draft Invoice]
  INV --> ISSUE[Issued Invoice]
  ISSUE --> JOURNAL[Double-entry Journal]
  ISSUE --> PAYMENT[Receipts / Payments]
  BIZ --> PURCHASE[Procurement]
  PURCHASE --> RECEIPT[Purchase Receipt]
  RECEIPT --> MOV
~~~

## مالکیت داده

| موجودیت | مالک | نکته |
|---|---|---|
| User Identity / Approved Business | Core | ورود و تأیید اولیه |
| Tenant Descriptor | Core | منبع معتبر مسیر Tenant |
| Business User / Role | Business | کاربر داخلی و دسترسی عملیاتی |
| Customer / Supplier | Business | دفترچه طرف حساب اختصاصی |
| Local Product / Price | Business | مستقل یا متصل به محصول Core |
| Marketplace Offer Source | Business | شرایط، قیمت و موجودی منبع قبل از انتشار؛ Core فقط projection بازار را نگه می‌دارد |
| Unit / Conversion | Business | نسبت صحیح صورت/مخرج |
| Warehouse / Stock | Business | tenant-scoped |
| Cart / Invoice | Business | گردش فروش داخلی |
| Journal / Receivable | Business | دفتر حسابداری داخلی |
| Platform Payment / Settlement | سرویس مالی پلتفرم | فقط در صورت ارتباط با معامله پلتفرمی |

## قواعد سازگاری و حسابداری

- tenant database فقط با descriptor معتبر resolve می‌شود.
- Business هیچ اتصال مستقیمی به MongoDB Core ندارد.
- انتشار عرضه در بازار مرکزی از مسیر API قراردادی انجام می‌شود؛ Core projection بازار را نگه می‌دارد و Business منبع داده عملیاتی/قیمت tenant-local باقی می‌ماند.
- مبلغ به‌صورت integer minor unit با currency code ذخیره می‌شود.
- تبدیل واحد از numerator/denominator صحیح استفاده می‌کند.
- موجودی با ledger حرکت append-only و عملیات idempotent کنترل می‌شود.
- فاکتور صادرشده و سند حسابداری با ویرایش خام تغییر نمی‌کنند؛ اصلاح با reversal/adjustment انجام می‌شود.
- برای MongoDB standalone، workflow چندمرحله‌ای باید pending/applied، قفل یا optimistic concurrency و reconciliation داشته باشد.
- دفتر کل Business با کیف پول یا تسویه پلتفرم یکی نیست.
