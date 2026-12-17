# Core Panel Knowledge Graph

~~~mermaid
flowchart TD
  STAFF[Platform Administrator / Operator]
  STAFF --> REACT[Core Panel]
  REACT --> AUTH[Current Panel Authentication]
  REACT --> NAV[Permission-aware Navigation]
  REACT --> PANELAPI[Core Panel API]
  PANELAPI --> IAM[Central Identity / IAM]
  PANELAPI --> ORG[Organizations / Membership Review]
  PANELAPI --> CAP[Capability Grants - target]
  PANELAPI --> CATALOG[Reference Catalog]
  PANELAPI --> LOGISTICS[Platform Logistics]
  PANELAPI --> WALLET[Platform Finance]
  PANELAPI --> ANALYTICS[Platform Analytics]
  PANELAPI --> HEALTH[Health / Operations]
  CORE[Dehaat Core] --> PANELAPI
  SERVICE[dehaat-service] -. Service provider review API when available .-> PANELAPI
  WEBSITE[dehaat-website] -. Public content is not administered here unless contract exists .-> PANELAPI
  TRADE[Trade future] -. deferred .-> PANELAPI
~~~

## مالکیت

Core Panel مالک رابط و workflow مدیریتی است؛ مالک داده دامنه نیست. تمام عملیات از APIهای مالک انجام می‌شوند. صفحه یا schema نمایشی به معنی وجود API عملیاتی نیست.

## محدوده مدیریت

- هویت مرکزی، کاربران، نقش‌ها و مجوزهای پلتفرم.
- سازمان‌ها، عضویت‌ها و تأیید کسب‌وکار/تولیدکننده.
- کاتالوگ مرجع و capabilityهای ایجاد/پیشنهاد محصول.
- عملیات لجستیک و مالی مشترک، در محدوده APIهای واقعی.
- در آینده: بررسی مدارک و صلاحیت سرویس‌دهندگان از طریق Service API؛ تا زمان آماده‌شدن contract صفحه عملیاتی ساخته نشود.

## موارد غیرفعال

- فروشگاه B2C و checkout مصرف‌کننده در فاز فعال نیست.
- Trade و مناقصات تا فاز آینده از navigation حذف‌اند.
- عملیات روزمره Business و Service در پنل مرکزی انجام نمی‌شود؛ هرکدام workspace خود را دارند.

## Producer product requests — phase 1 (2026-12-17)
- Catalog > Producer requests shows pending, approved and rejected requests, images and attributes. A manager can create a standard catalog draft or choose an existing master in the requested category, review the content, enter a note and approve/publish or reject. An approved request with pending publication can be retried. Existing catalog create permissions remain required; review requires product publish permission.
- The panel does not store catalog data. All decisions and publication state belong to Core. CI runner did not execute tests; integration is not verified in production.
