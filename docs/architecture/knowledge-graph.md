# گراف دانش پنل کسب‌وکار دهات

این گراف مرز UI، سرویس Business و سرویس Core را از مالکیت داده تفکیک می‌کند. فرانت‌اند فقط مصرف‌کننده Business API است.

## 1. گراف سامانه

```mermaid
flowchart TB
  USER[کاربر کسب‌وکار]
  PANEL[Dehaat Business Panel<br/>React + Vite]
  API[Dehaat Business API<br/>NestJS]
  AUTH[Authentication / Sessions]
  PERM[Permission Guards]
  TENANT[Tenant Context Resolver]
  DB[(Tenant Business Database)]
  CORE[Dehaat Core API]
  COREID[Business Identity / Tenant Registry]
  COREC[Reference Catalog]
  MARKET[Marketplace Order / Offer Projection]

  USER --> PANEL
  PANEL -->|HTTPS JSON + Bearer| API
  API --> AUTH
  API --> PERM
  AUTH --> TENANT
  PERM --> TENANT
  TENANT --> DB
  API <-->|Server-to-server contract| CORE
  CORE --> COREID
  CORE --> COREC
  CORE --> MARKET
```

## 2. گراف دامنه Business

```mermaid
flowchart TD
  TENANT[Resolved Tenant]
  TENANT --> STAFF[Business Users]
  STAFF --> ROLE[System / Custom Roles]
  ROLE --> PERM[Permission Catalog]

  TENANT --> PROFILE[Business Profile]
  TENANT --> CUSTOMER[Customers]
  TENANT --> CATALOG[Business Catalog]
  CATALOG --> CATEGORY[Categories]
  CATALOG --> BRAND[Brands]
  CATALOG --> PRODUCT[Products]
  PRODUCT --> ATTR[Attribute Values]
  PRODUCT --> PRICE[Price Tiers]
  PRODUCT --> UNIT[Base / Secondary Unit]
  UNIT --> CONV[Exact Rational Conversion]

  TENANT --> WH[Warehouses]
  WH --> GEO[Province / City / Geo Point]
  WH --> BAL[Stock Balance]
  PRODUCT --> BAL
  BAL --> LEDGER[Inventory Movement Ledger]

  CUSTOMER --> CART[Sales Cart]
  WH --> CART
  PRODUCT --> CART
  CART --> INVOICE[Draft Invoice]
  INVOICE --> ISSUED[Issued Invoice]
  ISSUED --> PAYMENT[Payments]
  ISSUED --> JOURNAL[Double-entry Journal]

  TENANT --> PURCHASE[Purchase Invoice]
  PURCHASE --> SUPPLIER_NAME[Supplier Snapshot]
  PURCHASE --> RECEIVE[Purchase Receipt]
  RECEIVE --> LEDGER

  CORECAT[Core Reference Catalog] -->|Import/reference| CATALOG
  MARKETORDER[Core Marketplace Order] -->|Order diagnostics / fulfillment API| API
  PRODUCT --> OFFER[Business Offer Source]
  WH --> OFFER
  OFFER -->|Server-side sync| COREMARKET[Core Marketplace Projection]
```

## 3. مالکیت داده و جریان

| مفهوم | مرجع قطعی | پنل چه می‌کند؟ |
|---|---|---|
| هویت مدیر و تأیید کسب‌وکار | Core | business lookup و core session را فراخوانی می‌کند |
| Tenant descriptor و database routing | Core + Business resolver | هیچ‌گاه در Browser نگهداری/انتخاب نمی‌شود |
| کاربر داخلی و نقش | Business | CRUD از Business API |
| permissionهای actor | Business | منو و route را فیلتر می‌کند؛ امنیت در API enforce می‌شود |
| مشتری | Business | CRUD و جستجو |
| محصول محلی، قیمت، ویژگی و واحد | Business | CRUD و import مرجع از Core |
| دسته‌بندی/برند مرجع | Core | فقط از API خوانده و در صورت نیاز import می‌شود |
| انبار و نقطه جغرافیایی | Business | انتخاب شهر و مختصات و ثبت از API |
| مانده و گردش موجودی | Business | فقط از API خوانده و mutationهای رسمی ثبت می‌شوند |
| سبد و فاکتور داخلی | Business | workflow فروش را اجرا می‌کند |
| فاکتور خرید | Business | ایجاد و دریافت؛ دریافت موجودی از Backend |
| دفتر کل Business | Business | فقط خواندن گزارش‌ها در نسخه اول |
| سفارش بازارگاه و تسویه پلتفرم | Core / سرویس‌های پلتفرم | از API Business قابل مشاهده/به‌روزرسانی در محدوده مجاز |
| ترجیح تم و زبان | Browser localStorage | فقط preference غیرحساس |

## 4. روابط حیاتی

- یک Tenant شامل چند کاربر داخلی، مشتری، محصول، انبار و سند مالی است.
- هر کاربر یک role فعال و مجموعه permissionهای موثر دارد.
- محصول به یک دسته‌بندی فعال، برند اختیاری، واحد پایه و حداکثر سه price tier مرتبط است.
- تبدیل واحد با numerator/denominator صحیح انجام می‌شود.
- موجودی به ترکیب محصول و انبار تعلق دارد؛ تغییر موجودی از طریق movement ثبت می‌شود.
- سبد خرید به مشتری و انبار مربوط است؛ تبدیل سبد به فاکتور idempotent است.
- فاکتور صادرشده منبع ایجاد پرداخت و سند حسابداری دوبل است.
- فاکتور خرید پس از receive، movement ورودی موجودی ایجاد می‌کند.
- Core catalog با محصول محلی یکی نیست؛ import باید reference و داده کسب‌وکار را از هم جدا نگه دارد.

## 5. قیود ضدالگو

- Browser به MongoDB یا Core internal API متصل نمی‌شود.
- tenantId یا databaseName از query/body برای انتخاب دیتابیس پذیرفته نمی‌شود.
- UI وضعیت مالی، delivery یا موجودی را با محاسبه محلی جایگزین منبع سرور نمی‌کند.
- سند صادرشده یا movement خام ویرایش مستقیم نمی‌شود.
- wallet platform با دفتر کل Business یکی نیست.
- نبود endpoint به معنی مجوز ساخت داده mock یا دکمه بی‌عمل نیست.
