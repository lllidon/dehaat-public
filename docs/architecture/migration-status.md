# وضعیت مهاجرت ماژول‌های Business

## دامنه انتقال

۸۲ فایل TypeScript از شاخه اصلی `sarichain-back-business` به `apps/api/src` منتقل شده‌اند. ساختار شامل ۲۱ ماژول دامنه‌ای به‌همراه لایه‌های `common` و `config` است.

## ماژول‌های دارای منطق اجرایی منتقل‌شده

| ماژول | اجزای منتقل‌شده |
|---|---|
| auth | ورود، نشست، refresh، نقش و مجوز |
| tenancy | resolve descriptor، اتصال tenant، provisioning و bootstrap |
| core-integration | اتصال server-to-server به Core، کاتالوگ، سفارش و موقعیت‌ها |
| business-profile | کنترلر، DTO و سرویس |
| customers | schema، کنترلر، DTO و سرویس |
| catalog | کنترلر، DTO، schema و سرویس |
| units | schema، کنترلر، DTO و سرویس |
| inventory | کنترلر، DTO، schema، سرویس و sync scheduler |
| sales | کنترلر، DTO، schema، سرویس و order sync scheduler |
| accounting | کنترلر و سرویس |
| users | کنترلر و سرویس |
| roles | کنترلر و سرویس |
| procurement | کنترلر، DTO، schema و سرویس |
| health | health endpoint |

انتقال کد به معنی تأیید کامل صحت عملیاتی آن نیست؛ build، تست‌های دامنه و آزمون اتصال به نسخه فعلی Core باید پیش از بهره‌برداری اجرا شوند.

## ماژول‌های منتقل‌شده به‌صورت اسکلت توسعه

ماژول‌های `audit`، `branches`، `integrations`، `reports`، `settings`، `suppliers` و `warehouses` در منبع قبلی فقط فایل Module یا ساختار حداقلی داشتند. این اسکلت‌ها حفظ شده‌اند تا قابلیت‌ها در جای درست توسعه پیدا کنند؛ نباید آن‌ها را قابلیت عملیاتی کامل تلقی کرد.

## قواعد سازگاری و توسعه

- هر دامنه در پوشه مستقل `modules/<domain>` نگهداری می‌شود.
- Controller فقط ورودی/خروجی HTTP را مدیریت می‌کند؛ منطق دامنه در Service می‌ماند.
- DTOها مرز اعتبارسنجی ورودی هستند و schemaها مدل ذخیره‌سازی tenant-local را تعریف می‌کنند.
- دسترسی دیتابیس tenant فقط از `TenantConnectionManager` و `TenantContextService` انجام می‌شود.
- هیچ شناسه یا نام دیتابیس ارسالی از مرورگر برای انتخاب دیتابیس معتبر نیست؛ descriptor باید از Core resolve شود.
- اتصال Core فقط server-to-server و با توکن داخلی انجام می‌شود.
- هر Tenant دیتابیس مستقل دارد؛ راه‌اندازی پایه به MongoDB standalone محدود نشده و به replica set وابسته نیست.
- برای قابلیت‌های جدید، قرارداد API، permission key، audit و تست tenant isolation باید هم‌زمان اضافه شوند.

## اعتبارسنجی

Workflow مربوط به typecheck و build در GitHub Actions اضافه شده است. در زمان این ثبت، اجرای موفق workflow هنوز از GitHub دریافت نشده؛ بنابراین build را تأییدشده اعلام نمی‌کنیم.
