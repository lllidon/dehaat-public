# Dehaat Core

هسته مرکزی پلتفرم دهات؛ Modular Monolith برای هویت مرکزی، سازمان و عضویت، capabilityهای پلتفرمی، کاتالوگ مرجع و سرویس‌های مشترک.

## اصول معماری فعال

1. **استقلال سامانه‌ها:** Website، Business، Service و پنل‌ها فقط از APIهای قراردادی ارتباط می‌گیرند؛ دسترسی مستقیم به دیتابیس یا import کد داخلی یکدیگر ممنوع است.
2. **Core ماژولار:** مرز مالکیت هر دامنه روشن است و استخراج سرویس مستقل فقط با ADR انجام می‌شود.
3. **هویت یکپارچه:** Core مرجع هویت مرکزی و عضویت اعضای متصل است؛ SSO چندبرنامه‌ای هدف معماری است و هنوز نباید تکمیل‌شده فرض شود.
4. **Business مستقل:** فروش، انبار، فاکتور و حسابداری محلی Business بدون اتصال Core کار می‌کنند.
5. **مالکیت داده:** Core مالک هویت، سازمان، مجوزهای پلتفرمی و داده‌های مرجع است؛ Business مالک داده عملیاتی کسب‌وکار؛ Service مالک داده عملیاتی خدمات.

## ساختار کد فعلی

~~~text
src/
  platform/
    configuration/
    database/
    http/
  core/
    identity/          # panel identity and IAM; SSO federation target
    customer/          # panel customer administration
    organization/      # organization applications and review
    catalog/           # canonical catalog administration
    geography/         # province/city persistence and seed
    audit/             # audit persistence schema
    visitor-tracking/  # visitor session/event persistence
    directory/         # public directory persistence
    orders/             # canonical platform order records; channel activation governed separately
    logistics/          # dispatch, trips and delivery confirmation
    analytics/          # sales facts and read models
    wallet/             # multi-currency wallet and financial journal
    health/             # liveness/readiness
~~~

## سامانه‌های متصل

- dehaat-website: ویترین عمومی؛ مصرف API عمومی مجاز.
- dehaat-business: نرم‌افزار مستقل؛ در حالت connected از هویت/سازمان/کاتالوگ Core استفاده می‌کند.
- dehaat-service: سامانه ارائه‌دهندگان خدمات؛ متصل به هویت مرکزی و عضویت.
- dehaat-business-panel: رابط Business.
- dehaat-core-panel: مدیریت مرکزی.
- dehaat-trade و trade-panel: مناقصات و تأمین مواد اولیه در آینده؛ فعلاً deferred.

B2C و checkout مصرف‌کننده در معماری فعال فعلی وجود ندارند.

## مسیرهای واقعی API

- /api/panel/*: عملیات مدیریتی با JWT و مجوزهای پنل.
- /api/integration/*: ارتباط server-to-server.
- /api/health/*: liveness و readiness.

ورود فعلی پنل به معنی وجود OIDC Provider یا SSO چندبرنامه‌ای نیست. Tenant Registry schema به‌تنهایی به معنی تکمیل lifecycle و resolve API نیست.

## وضعیت ماژول‌ها

- Identity / IAM: ورود پنل و مدیریت اولیه کاربران/مجوزها؛ SSO چندبرنامه‌ای و capability API نیازمند توسعه‌اند.
- Organization: درخواست و بررسی سازمان؛ چرخه کامل Tenant Registry نیازمند تکمیل است.
- Catalog: مدیریت مرجع دسته، برند، محصول، واحد و ویژگی؛ APIهای عمومی و trusted read/sync نیازمند تکمیل‌اند.
- Orders / Logistics / Wallet / Analytics: نسخه‌های اولیه پلتفرمی موجودند؛ استفاده کانالی باید با contract و فعال‌سازی صریح انجام شود.
- Audit، Visitor Tracking، Directory و Geography: بخش‌هایی از persistence/seed موجودند؛ سرویس‌ها و APIهای عملیاتی نیازمند تکمیل‌اند.

## قواعد حیاتی

- Business در حالت standalone باید بدون دسترس‌پذیری Core کار کند.
- Service از Core Identity استفاده می‌کند اما داده عملیاتی خودش را مالک است.
- نقش خدماتی به‌تنهایی مجوز محصول ایجاد نمی‌کند.
- capabilityها به سازمان، scope و بازه اعتبار متصل‌اند.
- هیچ فرانت‌اندی به MongoDB Core متصل نمی‌شود.
- MongoDB standalone برای مسیر پایه پشتیبانی می‌شود؛ Replica Set اختیاری است.
- وجود schema یا نام ماژول به معنی تکمیل API نیست.
