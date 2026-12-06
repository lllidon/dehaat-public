# Business Boundaries and Authority

## ماتریس مالکیت

| حوزه | مالک | مرز اتصال |
|---|---|---|
| هویت مرکزی، تأیید کسب‌وکار | Core | Core session/resolve API |
| Tenant Registry و routing | Core | descriptor مورد اعتماد |
| کاتالوگ عمومی | Core | import/reference از API |
| کاربران داخلی و نقش‌ها | Business | tenant-local |
| مشتری و تأمین‌کننده خصوصی | Business | tenant-local |
| محصول محلی، قیمت و واحد | Business | tenant-local؛ ارجاع اختیاری به Core |
| شرایط عرضه و منبع قیمت/موجودی بازار | Business | انتشار projection از طریق Core API؛ Core منبع داده tenant نیست |
| انبار، موجودی و گردش | Business | tenant-local |
| سبد، فاکتور، دریافت وجه | Business | tenant-local |
| دفتر کل و مطالبات | Business | tenant-local |
| سفارش بازار مرکزی | Core | reference و همگام‌سازی قراردادی |
| Marketplace Offer Projection | Core | Business منبع شرایط عرضه؛ Core نگهدارنده projection بازار |
| فرصت و کمیسیون واسطه | Trade | تعامل از API در صورت نیاز |
| حمل بازار مرکزی | Core Logistics | مصرف API |
| پنل Business | همین محصول، در apps/panel | فقط Business API |

## اختیارهای Tenant

- Core کسب‌وکار را تأیید و tenant descriptor را صادر می‌کند.
- Business descriptor را اعتبارسنجی و اتصال دیتابیس را سمت سرور resolve می‌کند.
- کلاینت نمی‌تواند databaseName، clusterId، tenantId یا Mongo URI تعیین کند.
- هر عملیات با tenant احراز‌شده و user membership اجرا می‌شود.
- هیچ دسترسی بین دو Tenant با تغییر شناسه URL یا body مجاز نیست.

## مرز مالی

دفتر کل، فاکتور، دریافت/پرداخت داخلی و مانده مشتری در Business ثبت می‌شود. در معامله‌ای که از بازار مرکزی آغاز شده، مرجع سفارش/پرداخت پلتفرم جداست و Business باید از قرارداد تطبیق و تسویه استفاده کند. هیچ سندی صرفاً به‌دلیل نمایش در پنل دیگر، سند حسابداری معتبر محسوب نمی‌شود.

## سیاست تغییرات

- اسناد صادرشده و گردش موجودی با ویرایش خام تغییر نمی‌کنند.
- اصلاح از مسیر reversal، adjustment یا سند مکمل انجام می‌شود.
- عملیات مالی و انبار idempotent و قابل reconciliation هستند.
- owner سیستم از مسیر ایجاد کاربر عادی قابل اعطا نیست.
