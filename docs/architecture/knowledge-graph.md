# Core Knowledge Graph

> این گراف دو سطح را از هم جدا می‌کند: مدل هدف دامنه و وضعیت واقعی پیاده‌سازی. حضور یک موجودیت در نمودار به‌تنهایی به معنی وجود API یا سرویس عملیاتی نیست؛ ماتریس وضعیت در انتهای سند مرجع تشخیص است.

## دامنه مفهومی

~~~mermaid
flowchart TD
  PLATFORM[Dehaat Platform]
  PLATFORM --> ID[Identity]
  ID --> USER[User / Principal]
  USER --> MEM[Membership]
  MEM --> ORG[Organization]
  ORG --> BIZ[Business Approval]
  BIZ --> TEN[Tenant Registry]

  PLATFORM --> CAT[Reference Catalog]
  CAT --> PROD[Product]
  CAT --> BRAND[Brand]
  CAT --> CATEGORY[Category]
  PROD --> ATTR[Product Attributes]
  PROD --> OFFER[Marketplace Offer Reference]

  PLATFORM --> MARKET[Marketplace]
  MARKET --> OFFERPROJ[Marketplace Offer Projection]
  OFFERPROJ --> PROD
  OFFERPROJ --> SOURCE[Business Offer Sync Reference]
  MARKET --> ORDER[Marketplace Order]
  ORDER --> LINE[order_items + line fulfillment counters]
  ORDER --> META[orderMeta state + events]
  META --> PAY[Payment Status]
  META --> FUL[Fulfillment Status]
  META --> SHIPSTATUS[Shipment Status]
  META --> REFUND[Refund Status]
  ORDER --> PAYDOC[Wallet Documents + Transactions by orderCode]
  ORDER --> FUL[Fulfillment]
  FUL --> SHIP[Shipment]
  SHIP --> VEH[Vehicle / Driver]
  SHIP --> POD[Proof of Delivery]

  PLATFORM --> LOC[Location Services]
  PLATFORM --> DIR[Public Directory]
  PLATFORM --> INS[Inspection]
  PLATFORM --> VIS[Visitor Tracking]
  PLATFORM --> INT[Internal Integrations]
  INT --> BT[Business Tenant Resolve]
  INT --> BC[Business Catalog Read]
~~~

## موجودیت‌ها و مالکیت

| موجودیت | تعریف | مالک |
|---|---|---|
| User / Principal | هویت ورود مرکزی | Core |
| Membership | عضویت شخص در سازمان | Core |
| Organization | سازمان/کسب‌وکار ثبت‌شده | Core |
| Tenant Registry | نگاشت سازمان تأییدشده به tenant descriptor | Core |
| Product / Category / Brand | کاتالوگ مرجع عمومی | Core |
| Marketplace Offer Projection | نمایش/عرضه منتشرشده در بازار مرکزی با ارجاع به محصول و منبع فروشنده | Core؛ داده منبع قیمت/موجودی در Business یا عرضه‌دهنده |
| Marketplace Order | سفارش ثبت‌شده در بازار مرکزی با orderCode سراسری و ردیف‌های مستقل | Core |
| Order Item | snapshot مستقل هر قلم سفارش، قیمت/واحد و پیشرفت آماده‌سازی/تحویل؛ اتصال با orderCode و orderId | Core |
| Order Meta | وضعیت جاری و رویدادهای تغییرناپذیر سفارش/پرداخت/آماده‌سازی/حمل/بازپرداخت | Core |
| Business Order Code | شماره داخلی سفارش در tenant؛ همراه با orderCode دهات نگهداری می‌شود | Business (شماره محلی) + Core (نگاشت) |
| Shipment / Dispatch | اجرای لجستیک مشترک | Core Logistics |
| Visitor Session / Event | رویداد بازدید و تعامل | Core Tracking |
| B2C Cart | سبد پایدار مصرف‌کننده | خارج از Core؛ B2C (استخراج از web_carts) |
| Business Invoice / Ledger | فاکتور و دفتر کل داخلی کسب‌وکار | خارج از Core؛ Business |
| Trade Opportunity / Commission | فرصت و کمیسیون شبکه تجاری | خارج از Core؛ Trade |

## گراف وابستگی درون Core

- Identity و Organization هیچ وابستگی به کاتالوگ یا کانال‌های فرانت‌اند ندارند.
- Tenant Registry از وضعیت تأیید سازمان استفاده می‌کند و فقط descriptor معتبر ارائه می‌دهد.
- Catalog مالک مشخصات مرجع است؛ قیمت/موجودی محلی فروشنده به‌صورت منبع مستقل نگهداری می‌شود.
- Order از ارجاع‌های کاتالوگ، طرفین معامله و snapshot قیمت/تحویل استفاده می‌کند.
- Logistics سفارش/محموله را مصرف می‌کند؛ منطق انتخاب ماشین و dispatch نباید به UI وابسته باشد.
- Visitor Tracking فقط رویدادهای مجاز را می‌پذیرد و به‌تنهایی اثبات هویت شخص نیست.

## قواعد هویت و ارجاع

شناسه‌های Core در API به‌عنوان reference منتشر می‌شوند. سرویس مصرف‌کننده نباید مدل Mongoose یا جزئیات persistence را import کند. برای snapshot سفارش، داده‌های ضروری معامله در زمان ثبت نگهداری می‌شوند تا تغییر کاتالوگ بعدی سابقه سفارش را تغییر ندهد.

## Marketplace Order — موجودیت‌ها و روابط

~~~mermaid
flowchart TD
  SOURCE[B2C / Business / Trade] -->|idempotent create| ORDER[orders]
  COUNTER[order_counters: Jalali year + month] -->|atomic increment| ORDER
  ORDER -->|orderCode + orderId| ITEM[order_items]
  ORDER -->|one state record + many event records| META[orderMeta]
  META --> ORDERSTATE[Order lifecycle]
  META --> PAYMENT[Payment lifecycle]
  META --> FULFILL[Fulfillment lifecycle]
  META --> SHIPMENT[Shipment lifecycle]
  META --> REFUND[Refund lifecycle]
  ORDER -->|referenceId = orderCode| WALLET[Wallet financial documents and transactions]
  BUSINESS[Business tenant] -->|businessOrderCode / businessSourceOrderId| ORDER
  CHECKOUT[Multi-seller checkoutGroupId] -. groups seller-specific orders .-> ORDER
~~~

- `orderCode` نمونه: `D0509000001`؛ D + سال دو رقمی شمسی + ماه دو رقمی شمسی + شمارنده شش رقمی ماهانه.
- شماره‌گذاری با ساعت تهران و شمارنده اتمیک MongoDB انجام می‌شود؛ شماره تخصیص‌یافته هرگز بازیافت نمی‌شود.
- `orderMeta` هم snapshot وضعیت جاری و هم eventهای مستقل append-only را در همان collection نگهداری می‌کند؛ آرایه تاریخچه نامحدود داخل سند سفارش وجود ندارد.
- برای کار با MongoDB standalone، ایجاد چندسندی با job پایدار و idempotent قابل بازیابی است و به replica set/transaction وابسته نیست.

## Wallet & Finance — موجودیت‌ها و روابط

~~~mermaid
flowchart TD
  PLATFORM[Dehaat Platform] --> WALLET[Wallet & Finance]
  WALLET --> OWNER[Wallet Owner]
  OWNER --> CUSTOMER[Customer]
  OWNER --> ORG[Organization]
  OWNER --> DRIVER[Driver]
  OWNER --> PLATFORMACCOUNT[Platform Account]
  WALLET --> CURRENCY[Financial Unit]
  WALLET --> SNAPSHOT[Wallet Snapshot]
  SNAPSHOT --> AVAILABLE[Available Balance]
  SNAPSHOT --> RESERVED[Reserved Balance]
  SNAPSHOT --> CREDIT[Credit Limit]
  WALLET --> OP[Idempotent Wallet Operation]
  OP --> TX[Wallet Transaction]
  OP --> DOC[Immutable Financial Document]
  DOC --> JOURNAL[Double-entry Journal Lines]
  JOURNAL --> ACCOUNT[Ledger Account]
  WALLET --> FX[Exchange Rate]
  WALLET --> WITHDRAWAL[Withdrawal Request]
  ORDER[Marketplace Order] -. referenceType=marketplace_order; referenceId=orderCode .-> WALLET
  LOGISTICS[Logistics Trip] -. carrier settlement fact .-> WALLET
  PAYMENT[External Payment/Payout Provider] -. verified confirmation .-> WALLET
~~~

### مالکیت و مرز مالی

- Core Wallet مالک مانده‌های اعتباری/مالی پلتفرم و اسناد تسویه پلتفرمی است.
- Business همچنان مالک فاکتور، حساب مشتریان خصوصی، دریافت/پرداخت داخلی و دفتر کل کسب‌وکار خودش است.
- B2C مالک سبد خرید پایدار است؛ Core فقط قرارداد سفارش و orchestration بازار مرکزی را مالک می‌شود.
- Wallet deposit فقط پس از تأیید پرداخت بیرونی مجاز است؛ withdrawal فقط پس از تأیید پرداخت بیرونی نهایی می‌شود.
- رزرو، آزادسازی و capture باید به شناسه سفارش/تعهد دامنه‌ای ارجاع داده شوند.
- هر سند مالی به تفکیک واحد مالی باید تراز باشد؛ انتقال بین واحدها نرخ، مقدار مبدا و مقدار مقصد را ثبت می‌کند.

## وضعیت واقعی پیاده‌سازی در Core — 2026-12-12

| حوزه | وضعیت در سورس main | جمع‌بندی |
|---|---|---|
| Identity / Panel IAM | پیاده‌سازی اولیه | ورود پنل، JWT، کاربران و جداول نقش/مجوز موجود؛ محاسبه permission از role_permissions و ABAC کامل نیست. |
| Customer | پیاده‌سازی عملیاتی پنل | CRUD، بایگانی نرم و مدیریت آدرس پنلی موجود است. |
| Organization | پیاده‌سازی ناقص | درخواست و بررسی سازمان موجود؛ چرخه کامل Tenant Registry و resolve API هنوز موجود نیست. |
| Catalog | پیاده‌سازی مدیریت پنل | CRUD مدیریت کاتالوگ موجود؛ API عمومی و trusted read/sync کامل نیست. |
| Logistics | پیاده‌سازی نسخه اول | درخواست آماده حمل، ناوگان، تجمیع، تخصیص کرایه و کد تحویل موجود؛ هویت راننده، GPS و بازیابی کامل نیازمند توسعه است. |
| Sales Analytics | پیاده‌سازی نسخه اول | ورود رویداد و گزارش فروش موجود؛ کنترل کیفیت و reconciliation کامل‌تر لازم است. |
| Wallet & Finance | پیاده‌سازی نسخه اول | کیف پول چندواحدی، دفتر کل دوطرفه، سند مالی، رزرو/تسویه، برداشت، انتقال، FX و تطبیق موجود؛ درگاه پرداخت و تسویه بانکی بیرونی موجود نیست. |
| Health | پایه عملیاتی | liveness و readiness اتصال MongoDB موجود است. |
| Audit | فقط persistence | schema و index موجود؛ writer/interceptor سراسری وجود ندارد. |
| Visitor Tracking | فقط persistence | schema نشست و رویداد و TTL موجود؛ ingestion API و consent enforcement وجود ندارد. |
| Directory | فقط persistence | schema فهرست عمومی موجود؛ API و moderation وجود ندارد. |
| Geography | فقط persistence و seed | داده استان/شهر موجود؛ API خواندن عمومی/داخلی وجود ندارد. |
| Marketplace Order | نسخه اول عملیاتی | ماژول orders، header و line جدا، شماره‌گذاری شمسی، orderMeta state/event، API ایجاد و پیگیری و recovery job موجود؛ اتصال سه کانال، Logistics و settlement کامل‌تر لازم است. |
| Inspection | پیاده‌سازی نشده در Core | تعدادی permission seed شده؛ ماژول عملیاتی بازرسی وجود ندارد. |
| Payment Provider | پیاده‌سازی نشده | Wallet به تأیید بیرونی نیاز دارد؛ adapter و webhook provider وجود ندارد. |

### گراف وابستگی و اولویت تکمیل

1. Security foundation: service principal مستقل، permission resolution، scope enforcement، rate limiting و محدودسازی Swagger داخلی.
2. Audit و observability سراسری.
3. Tenant Registry lifecycle و APIهای خواندن/همگام‌سازی کاتالوگ.
4. Marketplace Order و event/outbox contract.
5. اتصال سفارش به Wallet با posting idempotent و تراز.
6. تکمیل امنیت و بازیابی Logistics.
7. عملیاتی‌کردن Visitor Tracking، Directory، Geography و Inspection.
8. Payment provider، notification، settlement و analytics پیشرفته.

برای جزئیات، معیارهای پذیرش و تفکیک P0/P1/P2 به docs/architecture/core-gap-analysis-v1.md مراجعه شود.
