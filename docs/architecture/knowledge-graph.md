# Core Knowledge Graph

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
  OFFERPROJ --> PRODUCT
  OFFERPROJ --> SOURCE[Business Offer Sync Reference]
  MARKET --> ORDER[Marketplace Order]
  ORDER --> LINE[Order Line]
  ORDER --> PAY[Payment Reference]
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
| Marketplace Order | سفارش ثبت‌شده در بازار مرکزی | Core |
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
