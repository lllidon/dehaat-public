# Business Boundaries and Authority

## مسئولیت

Business نرم‌افزار عملیاتی و حسابداری هر کسب‌وکار است. این محصول برای فروشگاه، بنکدار، عمده‌فروش، تولیدکننده و واحدهای تجاری قابل استفاده است. Business با پنل مشتری نهایی یا سامانه ارائه‌دهندگان خدمات یکی نیست.

## ماتریس مالکیت

| حوزه | مالک | مرز اتصال |
|---|---|---|
| مشتری و تأمین‌کننده خصوصی | Business | tenant-local |
| محصول محلی، قیمت و واحد | Business | tenant-local |
| دسته/برند/محصول مرجع | Core در حالت اتصال | API reference؛ بدون DB sharing |
| شعب، انبار، موجودی و movement | Business | tenant-local |
| سبد، فاکتور، خرید و دریافت وجه | Business | tenant-local |
| دفتر کل و مطالبات | Business | tenant-local |
| کاربران داخلی و permission | Business | tenant-local |
| هویت مرکزی و عضویت پلتفرمی | Core در حالت اتصال | SSO/API؛ اختیاری برای Business |
| Tenant descriptor پلتفرمی | Core در حالت اتصال | resolve امن سمت سرور |
| پروفایل تخصصی و مأموریت خدمات | Service | Business فقط در صورت قرارداد مصرف می‌کند |
| عرضه پلتفرمی | Business source + Core projection | فقط با اتصال، permission و contract |
| مناقصه و تأمین مواد اولیه آینده | Trade | خارج از فاز فعال |
| Website | Website | معرفی عمومی؛ بدون عملیات Business |

## حالت مستقل

- Business با احراز هویت محلی، Tenant و دیتابیس خودش کار می‌کند.
- هیچ عملیات فروش، انبار، فاکتور، خرید یا حسابداری نباید برای اجرا به Core وابسته باشد.
- نبود Core نباید باعث شکست bootstrap، login محلی، readiness پایه یا عملیات tenant شود.
- اتصال Core باید پشت adapter و feature flag سرور باشد.
- قابلیت‌های پلتفرمی در حالت خاموش پنهان و APIهای آن unavailable باشند؛ mock موفقیت‌آمیز ساخته نشود.

## حالت متصل

- Core identity/organization را فقط از API رسمی دریافت می‌کند.
- tenant descriptor از منبع معتبر و سمت سرور resolve می‌شود.
- Business هیچ اتصال مستقیم به MongoDB Core ندارد.
- کاتالوگ مرجع import/reference می‌شود؛ داده عملیاتی و قیمت محلی کپی‌برداری بی‌قاعده نمی‌شوند.
- انتشار عرضه به Core یک projection قراردادی و idempotent است؛ Business منبع شرایط قیمت/موجودی باقی می‌ماند.

## مجوزها

- نقش‌های owner، management، sales، inventory و finance در Business tenant-local هستند.
- مجوز ساخت محصول محلی مانند catalog.write/catalog.product.create است.
- مجوز پیشنهاد محصول مرجع و انتشار عرضه پلتفرمی جداگانه است.
- service_provider، driver، inspector یا harvester به‌تنهایی مجوز محصول نمی‌دهند.
- در صورت داشتن چند عضویت، scope فعال باید صریح باشد و هر درخواست در Backend مجدداً authorize شود.

## قواعد امنیت و مالی

- tenantId، databaseName، clusterId و Mongo URI از Browser پذیرفته نمی‌شود.
- tenant isolation در هر درخواست enforce می‌شود.
- سند صادرشده و movement خام ویرایش نمی‌شوند؛ reversal/adjustment رسمی لازم است.
- مبالغ integer minor units و currency code هستند.
- دفتر کل Business با Wallet/Settlement پلتفرم یکی نیست.
