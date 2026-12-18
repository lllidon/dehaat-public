# Service Provider and Producer Knowledge Graph

> آخرین بازبینی: 2026-12-17 — مبنا: سورس شاخه main. Service دو حوزه مرتبط اما متفاوت دارد: ارائه خدمت و عرضه کالای تولیدکننده.

## گراف عملیاتی

~~~mermaid
flowchart TB
  CORE[Core Identity / Organization / Catalog / Orders]
  PERSON[Core Member / Organization]
  CORE --> PERSON
  PERSON --> PROVIDER[Service Provider Profile]
  PROVIDER --> QUAL[Skills / Qualifications / Documents]
  PROVIDER --> AREA[Service Area / Capacity / Availability]
  PROVIDER --> LISTING[Service Listings]
  CUSTOMER[Service Requester] --> REQUEST[Service Request]
  LISTING --> MATCH[Eligibility / Matching]
  REQUEST --> MATCH
  MATCH --> ASSIGN[Offer / Assignment]
  ASSIGN --> JOB[Service Job]
  JOB --> EXEC[Execution / Proof / Review]
  PERSON --> PRODUCER[Producer Workspace]
  PRODUCER --> AUTH[Producer Approval + Category Scope]
  AUTH --> CATALOG[Core Reference Products]
  PRODUCER --> OFFER[Producer Product Offers]
  OFFER --> PRICE[Quality-specific Price / Bulk Discount / Unit]
  OFFER --> STOCK[Physical / Reserved / Available Stock]
  STOCK --> MOVEMENT[Idempotent Stock Movements]
  CORE --> ORDER[Canonical Seller Orders]
  ORDER --> PRODUCER
  PRODUCER --> RESERVATION[Order-line Reservations]
  CORE --> LOGISTICS[Shipment / Carrier Handover]
  LOGISTICS -->|verified handover| MOVEMENT
  WEBSITE[Website Storefront] -->|public offers| OFFER
~~~

## حوزه تولیدکننده

| موجودیت | مالک | تعریف |
|---|---|---|
| Producer organization approval | Core | سازمان، عضویت و تأیید تولیدکنندگی |
| Approved product category scope | Core | دسته‌بندی‌های مجاز تولیدکننده |
| Producer offer | Service | قیمت و عرضه یک محصول مرجع برای سازمان تولیدکننده |
| Quality stock | Service | موجودی و قیمت تفکیک‌شده برای کیفیت |
| Price batch | Service | تغییر گروهی قیمت با سابقه |
| Inventory movement | Service | گردش تغییرناپذیر و idempotent موجودی |
| Order reservation | Service | رزرو موجودی به تفکیک سفارش و ردیف |
| Canonical marketplace order | Core | سفارش رسمی و وضعیت بین‌سرویسی |
| Shipment and handover state | Core Logistics | مرجع تأیید تحویل به راننده |

## جریان فعلی فروش تولیدکننده

1. Member با audience سرویس احراز هویت می‌شود؛ Service مجوز \`service.workspace.access\` را بررسی می‌کند.
2. ProducerOfferService برای سازمان، \`service.producer.access\` و تأیید پروفایل/دسته‌بندی مجاز را بررسی می‌کند.
3. فهرست محصولات منتشرشده Core در محدوده دسته‌بندی مجاز دریافت می‌شود.
4. تولیدکننده قیمت هر کیفیت، تخفیف عمده، واحد دوم اختیاری و موجودی افتتاحیه را ثبت می‌کند.
5. تغییرات بعدی موجودی از endpoint گردش انبار ثبت می‌شوند؛ موجودی افتتاحیه تنها در ایجاد اولیه کیفیت پذیرفته می‌شود.
6. Website عرضه‌های فعال با قیمت معتبر و موجودی آزاد را از \`GET /integration/marketplace/producer-offers/:coreProductId\` می‌خواند.
7. سفارش رسمی در Core ایجاد می‌شود؛ Service آن را در فضای کاری تولیدکننده نمایش می‌دهد.
8. تأیید سفارش، موجودی هر ردیف را رزرو می‌کند؛ رد/لغو، رزرو را آزاد می‌کند.
9. کسر فیزیکی موجودی فقط پس از تأیید وضعیت handover در Core Logistics انجام می‌شود.

## قواعد موجودی و قیمت

- کیفیت‌های قابل خرید فعلی: ۱ تا ۴؛ سبدهای قدیمی طبقه‌بندی‌نشده ممکن است برای audit باقی بمانند.
- تخفیف عمده برای آستانه‌های ۱۰۰ و ۱۰۰۰ کیلو در منطق فعلی محاسبه می‌شود؛ تبدیل واحد بر اساس واحد پایه/واحد دوم انجام می‌شود.
- موجودی فیزیکی، رزروشده و آزاد از هم جدا هستند.
- عملیات موجودی و رزرو سفارش باید idempotent باشند؛ تغییر مستقیم عدد موجودی برای عملیات روزمره مجاز نیست.
- Service مالک دفتر مالی نهایی و پرداخت مشتری نیست؛ Wallet و سفارش پلتفرمی در Core باقی می‌مانند.

## وضعیت هویت و دسترسی

- Service token را با audience اختصاصی از Core introspect می‌کند.
- بررسی capability در درخواست‌های حساس به Core وابسته است؛ در حالت فعلی fallback آفلاین برای این بررسی وجود ندارد.
- تأیید تولیدکننده و مجوز دسته‌بندی، مجوز مستقل از نقش عمومی service provider است.
- Resource scope در endpoint بررسی Capability فعلی Core کامل اعمال نمی‌شود؛ تا اصلاح آن، این مورد مانع اعلام تکمیل مرحله هویت و دسترسی است.

## حوزه ارائه خدمات

پروفایل خدمات‌دهنده، مهارت/گواهی، محدوده خدمت، ظرفیت، listing، درخواست، matching، assignment، اجرای کار، مدرک انجام و review در Service باقی می‌مانند. این حوزه با Producer Offer یکی نیست؛ یک شخص یا سازمان می‌تواند هر دو قابلیت را داشته باشد، ولی مجوز و داده‌های آن‌ها مستقل‌اند.

## Producer catalog workflow — phase 1 (2026-12-17)
- Producer Workspace > Products and offers now includes category creation, product request form, root-inherited master attributes, upload of JPG/PNG/WebP images to Core, review history and manual catalog refresh.
- The panel calls Core member catalog endpoints with the existing service-audience token. Core uses the same account upgrade authorization as Service offer registration; existing products still use the original offer/pricing/inventory API. No unapproved proposal is an offer.
- The producer prepaid order acceptance button and Service stock-reservation path reject unpaid orders. Preparing and ready-for-dispatch remain existing lifecycle states; driver workflow is deferred to phase 2.
- CI has not executed test steps; runtime verification and concurrency/partial reservation recovery are outstanding.
