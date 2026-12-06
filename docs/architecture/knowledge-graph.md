# Core Panel Knowledge Graph

~~~mermaid
flowchart TD
  ADMIN[Platform Administrator]
  ADMIN --> AUTH[Core Admin Session]
  AUTH --> POLICY[Role / Permission]
  ADMIN --> MEMBER[Member Review]
  ADMIN --> ORG[Organization Review]
  ORG --> TEN[Tenant Registry View]
  ADMIN --> CATALOG[Catalog Management]
  CATALOG --> PRODUCT[Products]
  CATALOG --> CATEGORY[Categories]
  CATALOG --> BRAND[Brands]
  ADMIN --> DIRECTORY[Directory Moderation]
  ADMIN --> INSPECTION[Inspection Policies]
  ADMIN --> LOGISTICS[Logistics Policies]
  ADMIN --> TRACKING[Visitor Analytics]
  ADMIN --> AUDIT[Audit Trail]
  ADMIN --> HEALTH[Platform Health]
~~~

## مالکیت

Core Panel مالک رابط و workflow مدیریتی است؛ مالک داده دامنه نیست. تمام عملیات از APIهای Core انجام می‌شوند. تصمیم‌های مجوز، وضعیت واقعی سازمان، تغییر کاتالوگ و سیاست لجستیک در سرویس Core enforce و ثبت می‌شوند.

## مفاهیم خارج از این گراف

فاکتور و دفتر کل کسب‌وکار، موجودی انبار Tenant، مشتریان خصوصی بنکدار و کمیسیون شریک Trade در پنل مرکزی مدیریت نمی‌شوند؛ فقط در صورت نیاز و با scope پشتیبانی محدود، نمای خلاصه و ممیزی‌شده مجاز است.
