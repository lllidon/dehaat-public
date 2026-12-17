# Core Knowledge Graph

> آخرین بازبینی: 2026-12-17 — مبنا: سورس شاخه main. نمودار مدل هدف و قابلیت‌های واقعاً موجود را جدا می‌کند؛ وجود یک مفهوم در مدل به معنی کامل بودن گردش عملیاتی آن نیست.

## گراف دامنه و ارتباط سرویس‌ها

~~~mermaid
flowchart TD
  CORE[Core Platform]
  CORE --> ID[Member Identity]
  ID --> PRINCIPAL[Member Principal]
  ID --> SESSION[Browser Session and PKCE Code]
  PRINCIPAL --> ORG[Organization]
  ORG --> MEMBERSHIP[Membership and Roles]
  ORG --> TENANT[Tenant Registry]
  PRINCIPAL --> GRANTS[Capability Grants]
  GRANTS --> SCOPE[Global / Organization / Resource]
  CORE --> CATALOG[Reference Catalog]
  CATALOG --> PRODUCT[Product / Category / Brand]
  CORE --> CUSTOMER[Household Customer]
  CUSTOMER --> PROFILE[Profile and Addresses]
  CUSTOMER --> CART[Persistent Customer Cart]
  CORE --> MARKET[Marketplace Orders]
  MARKET --> ORDER[Canonical Seller-specific Order]
  ORDER --> ITEMS[Immutable Order Items]
  ORDER --> META[Order / Payment / Fulfillment / Shipment / Refund State]
  CUSTOMER --> CHECKOUT[B2C Wallet Checkout]
  CHECKOUT --> ORDER
  ORDER --> WALLET[Core Wallet and Platform Ledger]
  ORDER --> LOGISTICS[Core Logistics]
  SERVICE[Service Producer Catalog] -->|seller offers and inventory| MARKET
  BUSINESS[Business ERP] -->|business offers and seller orders| MARKET
  WEBSITE[Website Storefront] -->|catalog, cart, checkout| CUSTOMER
  WEBSITE --> MARKET
~~~

## موجودیت‌ها و مالکیت

| موجودیت | تعریف | مالک |
|---|---|---|
| Member Principal | هویت مرکزی و اعتبارنامه عضو | Core |
| Browser Session / Authorization Code | نشست مرکزی و کد یک‌بارمصرف PKCE | Core |
| Organization / Membership | سازمان، عضویت فعال و نقش پایه | Core |
| Tenant Registry | نگاشت سازمان تأییدشده به مشخصات Tenant | Core |
| Capability Grant | مجوز پلتفرمی با نوع Scope و بازه اعتبار | Core |
| Customer / Address | پروفایل خانوار و دفترچه نشانی | Core |
| Customer Cart | سبد پایدار مشتری واردشده | Core؛ UI و سبد مهمان در Website |
| Reference Catalog | محصول، دسته‌بندی، برند و واحد مرجع | Core |
| Producer Offer / Inventory | قیمت، کیفیت، موجودی و رزرو تولیدکننده | Service |
| Business Product / Inventory | محصول محلی، قیمت و موجودی کسب‌وکار | Business |
| Marketplace Order / Order Item | سفارش رسمی، snapshot معامله و ردیف‌ها | Core |
| Business Invoice / General Ledger | فاکتور و دفتر مالی داخلی فروشگاه | Business |
| Wallet / Platform Journal | کیف پول و اسناد مالی پلتفرم | Core |
| Shipment / Proof of Delivery | اجرای حمل مشترک | Core Logistics |

## جریان‌های عملیاتی موجود

### هویت و دسترسی
- ورود عضو با authorization code و PKCE S256، redirect URI مجاز و token با audience مشخص برای Business یا Service وجود دارد.
- نشست مرورگری مرکزی با cookie و امکان revoke از طریق tokenVersion وجود دارد.
- APIهای introspection، عضویت سازمان و Tenant resolve پیاده‌سازی شده‌اند.
- Capability Grant دارای scopeType و scopeId است؛ اما endpoint بررسی Capability فعلی scopeId را دریافت یا تطبیق نمی‌دهد. Resource-level enforcement کامل نیست.

### خرید خانوار
- Customer profile، address book، customer cart و order history در Core وجود دارند.
- Checkout چندفروشنده‌ای به سفارش‌های seller-specific تقسیم می‌شود و checkoutGroupId آن‌ها را به هم مرتبط می‌کند.
- پرداخت کیف پول و پرداخت درگاه از مسیر شارژ کیف پول و سپس تسویه سفارش وجود دارد.
- سفارش، ردیف‌ها و رویدادهای lifecycle به‌صورت snapshot و idempotent ثبت می‌شوند.

### فروشنده تولیدکننده
- Service از APIهای seller order در Core برای مشاهده سفارش، تغییر وضعیت و دریافت رویدادها استفاده می‌کند.
- Core وضعیت سفارش و لجستیک را مالک است؛ Service رزرو موجودی تولیدکننده و کسر فیزیکی هنگام تأیید handover را مدیریت می‌کند.

### فروشنده Business
- Business در main فعلی مسیرهای مصرف‌کننده \`/internal/business-orders\` و \`/internal/business-catalog/business-offers/sync\` را فراخوانی می‌کند.
- این مسیرها در Controllerهای Core main مشاهده نشدند؛ API موجود Core برای seller orders در حال حاضر \`/integration/orders/seller/:organizationId\` است.
- بنابراین همگام‌سازی سفارش Business را نباید عملیاتی و تکمیل‌شده فرض کرد.

## وضعیت پیاده‌سازی در main — 2026-12-17

| حوزه | وضعیت | نکته |
|---|---|---|
| Member Identity / PKCE | پیاده‌سازی پایه موجود | جریان اختصاصی PKCE؛ معادل OIDC کامل با discovery و ID token نیست |
| Browser Session / Revocation | موجود | tokenVersion نشست‌های مرکزی را باطل می‌کند |
| Organization / Membership | موجود | ایجاد، ارسال برای بررسی و فهرست عضویت‌ها |
| Tenant Registry / Resolve | موجود | resolve و resolve-for-member |
| Capability | ناقص | Resource scope در check endpoint اعمال نمی‌شود |
| Customer / Cart / Address | موجود | پروفایل، نشانی، سبد پایدار و سفارش‌های مشتری |
| B2C Checkout / Wallet | موجود | کیف پول و درگاه؛ نیازمند تست end-to-end |
| Canonical Order | موجود | شماره‌گذاری، order items، رویدادها و seller-scoped API |
| Refund / Return | ناقص | وضعیت‌ها تعریف شده‌اند؛ گردش کامل بازپرداخت کیف پول و API مشتری تأیید نشده |
| Business Order Bridge | ناقص | مسیرهای مورد انتظار Business در Core main وجود ندارند |
| Producer Settlement v1 | Draft PR | در PR شماره 1 است و هنوز جزو main نیست |

## قواعد ایمنی

- Core مرجع سفارش رسمی، هویت پلتفرمی و دفتر مالی پلتفرم است؛ مالک حسابداری داخلی Business نیست.
- قیمت و موجودی باید در زمان Checkout دوباره از مرجع فروشنده اعتبارسنجی شوند.
- سفارش چندفروشنده‌ای نباید به یک سفارش چندفروشنده‌ای در سطح فروشنده تبدیل شود؛ برای هر فروشنده یک سفارش مستقل ثبت می‌شود.
- پرداخت موفق پیش از پذیرش فروشنده، نیازمند مسیر صریح رد سفارش، لغو و بازپرداخت است؛ وضعیت Refund به‌تنهایی جایگزین عملیات مالی نیست.

## Producer catalog requests — phase 1 (2026-12-17)
- Producer category creation is limited to an active authorized root; the canonical hierarchy remains two levels. Member requests use the service audience, active global `service.producer.access`, and AccountUpgradeService authorization (same source as Service offers).
- `producer_catalog_requests` stores proposal, requesting member and organization, category, reviewer, review note, linked master product and publication status. Images are uploaded to existing product media storage (public URLs; do not upload private documents), validated for ownership, and referenced images are protected from deletion.
- The member API `/identity/member/producer-catalog/:organizationId` exposes categories, reference units/attributes, image upload and product requests. Core Panel creates a standard unpublished product draft or selects an equivalent existing product. `/panel/producer-catalog-requests/:id/review` records approval before publishing; `publicationPending` allows an explicit retry. Rejection does not publish.
- Master attributes use the same server-side rules as catalog administration. Producer prepaid B2C fulfillment cannot advance through seller status API until payment is marked paid. No Business seller rollout or financial settlement changes in this increment.
- CI runner provisioning is still failing; compilation, migration and end-to-end purchase must be validated before production release. Reservation across separate checkouts, rejected paid orders/refunds, logistics quotes and settlement remain open.
