# Core Panel Knowledge Graph

~~~mermaid
flowchart TD
  STAFF[Platform Administrator / Operator]
  STAFF --> REACT[React + TypeScript Admin Panel]
  REACT --> AUTH[Core Panel Authentication]
  AUTH --> LOGIN[POST /api/panel/auth/login]
  REACT --> NAV[Dashboard and permission-aware navigation]
  REACT --> EXPLORER[Interactive API Explorer]
  EXPLORER --> OPENAPI[Live OpenAPI document from Core]
  OPENAPI --> PANELSPEC[Panel operations and DTO schemas]
  OPENAPI --> INTEGRATIONSPEC[Integration contracts: read-only]
  REACT --> PANELAPI[Core Panel API /api/panel/*]
  PANELAPI --> GUARD[JWT + PanelAccessGuard + roles/access]
  GUARD --> IAM[Users / Roles / Permissions]
  GUARD --> ORG[Organization Review]
  GUARD --> CATALOG[Master Catalog]
  GUARD --> ORDERS[Marketplace Orders]
  GUARD --> WALLET[Platform Wallet & Finance]
  GUARD --> LOGISTICS[Logistics Operations]
  GUARD --> ANALYTICS[Sales Analytics]
  GUARD --> CUSTOMERS[Platform Customers]
  REACT --> HEALTH[System Health API]
  CORE[Dehaat Core] --> OPENAPI
  CORE --> AUDIT[Audit persistence: API pending]
  CORE --> VISITOR[Visitor Tracking persistence: API pending]
  CORE --> DIRECTORY[Directory persistence: API pending]
  CORE --> INSPECTION[Inspection: module/API pending]
~~~

## مالکیت

Core Panel مالک رابط و workflow مدیریتی است؛ مالک داده دامنه نیست. تمام عملیات از APIهای Core انجام می‌شوند. تصمیم‌های مجوز، وضعیت واقعی سازمان، تغییر کاتالوگ و سیاست لجستیک در سرویس Core enforce و ثبت می‌شوند. پنل با React و TypeScript ساخته می‌شود؛ API Explorer سند OpenAPI زنده Core را مصرف می‌کند و منبع موازی برای endpointها ایجاد نمی‌کند.

## API Explorer

- OpenAPI منبع حقیقت برای method، path، tag، parameters، request/response schema و Bearer security است.
- نمایش پیش‌فرض روی گروه‌های Panel و System / Health فیلتر می‌شود.
- گروه‌های Integration برای مستندسازی قابل مشاهده‌اند، اما دکمه اجرای درخواست ندارند؛ این endpointها برای ارتباط service-to-service هستند.
- Try it out فقط برای عملیات Panel و با access token معتبر فعال می‌شود؛ mutationها باید confirmation و نمایش payload داشته باشند.
- برای هر عملیات، کد وضعیت، مدت درخواست، response body و خطاهای استاندارد قابل مشاهده باشند؛ دکمه Copy cURL نیز در نظر گرفته شود.
- Core در حال حاضر role/access را در PanelAccessGuard enforce می‌کند؛ decoratorهای RequireAccess به‌تنهایی در OpenAPI به شکل permission metadata ظاهر نمی‌شوند. اضافه‌کردن x-required-permissions به سند یا رجیستری مجوز نسخه‌بندی‌شده پیش‌نیاز نمایش دقیق permission در Explorer است.
- API Explorer جایگزین Swagger UI و ابزار توسعه نیست؛ تجربه مدیریتی یکپارچه و قابل فهمی برای مشاهده و آزمون کنترل‌شده APIهاست.

## وضعیت فعلی APIهای Core

گروه‌های Panel که در Swagger ثبت شده‌اند: Authentication، Customers، Customer Addresses، Users، IAM، Catalog، Organization Review، Logistics، Sales Analytics، Marketplace Orders و Wallet & Finance؛ همچنین System / Health.

وجود schema یا module به معنی وجود endpoint نیست. Audit، Visitor Tracking و Directory در وضعیت persistence-only هستند؛ Geography فعلاً endpoint پنلی ندارد و Inspection هنوز ماژول عملیاتی Core ندارد. برای این حوزه‌ها تا زمان ایجاد API واقعی نباید صفحه عملیاتی ساختگی در پنل نمایش داده شود.

## مفاهیم خارج از این گراف

فاکتور و دفتر کل کسب‌وکار، موجودی انبار Tenant، مشتریان خصوصی بنکدار و کمیسیون شریک Trade در پنل مرکزی مدیریت نمی‌شوند؛ فقط در صورت نیاز و با scope پشتیبانی محدود، نمای خلاصه و ممیزی‌شده مجاز است.
