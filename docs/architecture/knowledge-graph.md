# Website Knowledge Graph

~~~mermaid
flowchart TD
  VISITOR[Public Visitor]
  VISITOR --> HOME[Home / Landing]
  VISITOR --> CONTENT[Editorial Content]
  VISITOR --> GUIDE[Guides / FAQ]
  VISITOR --> SEO[SEO / Sitemap]
  VISITOR --> DIRECTORY[Public Business and Service Directory]
  HOME --> ABOUT[Platform / Value Proposition]
  HOME --> ROUTE[Official Entry Links]
  ROUTE --> BUSINESS[Business Workspace]
  ROUTE --> SERVICE[Service Workspace]
  DIRECTORY --> PUBLICAPI[Approved Public API]
  CONTENT --> CMS[Content Source]
  IDENTITY[Core Identity] -. Login only in target SSO flow .-> BUSINESS
  IDENTITY -. Login only in target SSO flow .-> SERVICE
~~~

## مالکیت

Website مالک محتوای عمومی، صفحات معرفی، SEO و مسیرهای ورود است. پروفایل خصوصی، خرید، سفارش، حسابداری، مأموریت خدمات و workspace تجاری در این دامنه نیست.

## قواعد

- Website صرفاً ویترین عمومی است؛ تراکنش و عملیات کاربر در آن انجام نمی‌شود.
- لینک Business و Service به سامانه مستقل مربوط هدایت می‌کند.
- Website رمز، session یا token مرکزی نگهداری نمی‌کند.
- دایرکتوری عمومی فقط از API مجاز و با consent/visibility policy تغذیه می‌شود.
- Trade در فاز فعلی از navigation و CTA عمومی حذف است.
