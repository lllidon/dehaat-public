# Website Knowledge Graph

~~~mermaid
flowchart TD
  VISITOR[Public Visitor]
  VISITOR --> HOME[Home / Landing]
  VISITOR --> CONTENT[Editorial Content]
  VISITOR --> GUIDE[Guides / FAQ]
  VISITOR --> SEO[SEO / Sitemap]
  VISITOR --> DIRECTORY[Public Directory View]
  HOME --> ROUTE[Channel Entry Points]
  ROUTE --> B2C[B2C Storefront]
  ROUTE --> BUSINESS[Business Workspace]
  ROUTE --> TRADE[Trade Partner Workspace]
  DIRECTORY --> API[Public Core Directory API]
  CONTENT --> CMS[Content Source]
~~~

## مالکیت

Website مالک محتوای عمومی، صفحات معرفی، SEO و مسیرهای ورود به کانال‌هاست. پروفایل خصوصی، خرید، سفارش، اطلاعات حساب و workspace تجاری در این دامنه نیست. فهرست عمومی کسب‌وکارها فقط با API عمومی و داده‌ای که مجاز به انتشار است نمایش داده می‌شود.
