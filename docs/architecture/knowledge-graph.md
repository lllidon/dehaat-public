# گراف دانش پنل کسب‌وکار دهات

## گراف تجربه عضو

~~~mermaid
flowchart TB
  MEMBER[یک حساب عضو دهات]
  MEMBER --> LOGIN[ورود Business Panel]
  LOGIN --> PANEL[Business Workspace]
  MEMBER --> SSO[Core Identity SSO در حالت connected]
  SSO --> APPS[عضویت‌ها و capabilityهای موثر]
  APPS --> BIZ[Business Workspace]
  APPS --> SERVICE[Service Workspace]
  BIZ --> API[Business API]
  API --> AUTH[Local Auth یا SSO Adapter]
  API --> TENANT[Tenant Context]
  TENANT --> DB[(Tenant Business DB)]
  API -. Optional .-> CORE[Core APIs]
  SERVICE --> SVCAPI[dehaat-service]
~~~

## اصل تجربه کاربر

- یک شخص می‌تواند چند نقش داشته باشد، بدون آنکه چند حساب بسازد.
- Business و Service دو فضای کاری مستقل هستند؛ ورود مجدد لازم نیست وقتی SSO مرکزی فعال است.
- در حالت Business standalone، ورود محلی و قابلیت‌های محلی در دسترس می‌مانند.
- پنل فقط ماژول‌هایی را نشان می‌دهد که کاربر مجوز دارد.

## جریان دامنه Business

Business مالک کاربران داخلی، مشتریان، تأمین‌کنندگان، محصول محلی، قیمت، واحد، انبار، موجودی، سبد، فاکتور، خرید و حسابداری است. Core فقط هویت/کاتالوگ/قابلیت‌های پلتفرمی را در حالت connected ارائه می‌کند.

## مجوز محصول

catalog.write برای محصول محلی است. پیشنهاد محصول مرجع یا انتشار عرضه پلتفرمی نیازمند capabilityهای مستقل است. نقش سرویس‌دهنده به‌تنهایی هیچ‌یک از این مجوزها را اعطا نمی‌کند.
