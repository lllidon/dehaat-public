# Website Knowledge Graph

> آخرین بازبینی: 2026-12-17 — مبنا: سورس شاخه main. Website فقط ویترین عمومی نیست؛ تجربه خرید خانوار، سبد و Checkout نیز در این ریپو پیاده‌سازی شده‌اند.

## گراف عملیاتی

~~~mermaid
flowchart TD
  VISITOR[Public Visitor]
  VISITOR --> HOME[Home / Editorial / SEO]
  VISITOR --> CATALOG[Product Catalog and Detail]
  CATALOG --> OFFERS[Live Seller Offer Aggregator]
  OFFERS --> SERVICE[Service Producer Offers]
  OFFERS --> BUSINESS[Business Offers]
  CUSTOMER[Household Customer]
  CUSTOMER --> AUTH[Customer Registration / Login]
  AUTH --> COREID[Core Member Identity]
  CUSTOMER --> ACCOUNT[Profile / Addresses / Wallet / Orders]
  ACCOUNT --> CORE[Core Customer APIs]
  CUSTOMER --> CART[Store Cart]
  CART --> CORECART[Core Persistent Customer Cart]
  CART --> CHECKOUT[Checkout API]
  CHECKOUT --> REVALIDATE[Revalidate live seller prices and stock]
  REVALIDATE --> GROUP[Split by seller]
  GROUP --> COREORDER[Core Canonical Orders]
  COREORDER --> PAYMENT[Wallet or Online Gateway]
  COREORDER --> FULFILL[Seller Fulfillment]
  FULFILL --> SERVICE
  FULFILL --> BUSINESS
  COREORDER --> LOGISTICS[Core Logistics]
  VISITOR --> ROUTE[Official Workspace Links]
  ROUTE --> BUSINESSPANEL[Business Workspace]
  ROUTE --> SERVICEPANEL[Service Workspace]
~~~

## مالکیت

| حوزه | مالک | Website چه می‌کند |
|---|---|---|
| Public content / SEO | Website | نمایش و مسیرهای عمومی |
| Reference product catalog | Core | دریافت و نمایش محصول مرجع |
| Producer offers / inventory | Service | دریافت زنده قیمت و موجودی عرضه‌کننده |
| Business offers / inventory | Business | دریافت عرضه‌های Tenantهای فعال |
| Customer identity / profile | Core | ورود، ثبت‌نام و مدیریت حساب از طریق API |
| Customer addresses / persistent cart | Core | UI و درخواست API |
| Canonical order / payment / wallet | Core | ارسال Checkout و نمایش نتیجه |
| Seller fulfillment | Service یا Business | هدایت فروشنده به Workspace خودش |
| Accounting / seller inventory ledger | Business یا Service | Website دفتر مالی یا انبار فروشنده نیست |

## جریان خرید خانوار در main

1. کاتالوگ و جزئیات محصول از Core خوانده می‌شود.
2. برای هر محصول، API واسط Website عرضه تولیدکنندگان را از Service و عرضه کسب‌وکارها را از Business می‌گیرد؛ اگر یکی از منابع در دسترس نباشد، پاسخ منبع سالم همراه با warning قابل نمایش است.
3. مشتری کیفیت، فروشنده، مقدار و واحد را انتخاب می‌کند؛ قیمت و موجودی در سبد دوباره محاسبه می‌شوند.
4. در Checkout، نشست مشتری، نشانی، روش تحویل، محصول، عرضه، کیفیت، واحد، قیمت و موجودی دوباره اعتبارسنجی می‌شوند.
5. سبد بر اساس sellerType و sellerId به سفارش‌های جداگانه تقسیم می‌شود و checkoutGroupId ارتباط آن‌ها را حفظ می‌کند.
6. Core سفارش رسمی و snapshot قیمت/فروشنده/تحویل را ثبت می‌کند.
7. پرداخت از کیف پول یا مسیر درگاه انجام می‌شود؛ مسیر درگاه ابتدا سفارش قابل پرداخت ایجاد می‌کند، کیف پول را شارژ می‌کند و سپس سفارش‌های گروه را تسویه می‌کند.
8. مشتری سفارش‌ها و وضعیت پرداخت/تحویل را در حساب کاربری پیگیری می‌کند.

## روش تحویل و هزینه حمل

- روش‌های موجود در UI شامل دریافت حضوری، تحویل فوری، تحویل اشتراکی و تحویل فروشنده است.
- برای تحویل غیرحضوری، نشانی دارای استان و موقعیت نقشه لازم است.
- Checkout فعلی سفارش را با \`shippingMinor=0\` و \`shippingCostPending=true\` می‌سازد؛ کرایه قطعی در لحظه Checkout در مبلغ سفارش لحاظ نشده است و باید در مرحله logistics/quote نهایی شود.
- انتخاب گزینه تحویل به‌تنهایی تضمین زمان تحویل نیست.

## وضعیت و شکاف‌ها

- مسیر خرید خانوار، customer cart، checkout چندفروشنده‌ای و پرداخت کیف پول/درگاه در سورس main وجود دارند؛ تست end-to-end تولیدی در این بازبینی اجرا نشده است.
- سفارش‌های تولیدکننده به Core و Service متصل‌اند؛ مسیر fulfillment فروشنده Business در main با endpointهای مورد انتظار Core هم‌تراز نیست.
- در صورت پرداخت موفق و رد سفارش یا مرجوعی، وضعیت Refund در UI قابل نمایش است؛ اما گردش کامل و خودکار بازپرداخت باید جداگانه تکمیل و تست شود.
- Website مرجع نهایی قیمت و موجودی نیست؛ Checkout باید همیشه از API فروشنده اعتبارسنجی مجدد بگیرد.

## Producer purchase phase 1 (2026-12-17)
- Existing marketplace offer discovery and seller-specific household checkout remain. Producer product proposals become visible through the published master catalog and an active offer; the Website does not publish proposals directly.
- Checkout now sums requested producer base-unit quantities per seller/offer/quality across cart lines and rejects combined demand exceeding live available stock; it rejects mismatched base units. This is a checkout validation, not a reservation across customers.
- Business purchase behavior is unchanged. Shipping quotes, driver assignment and final financial settlement remain deferred; prepaid rejection/refund and concurrent checkout/reservation need end-to-end verification. CI runner has not executed build or tests.
