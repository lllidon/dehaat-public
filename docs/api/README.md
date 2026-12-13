# مستندات API زیرسیستم Business

## دسترسی به Swagger

در محیط توسعه با تنظیم `SWAGGER_ENABLED=true` و پس از اجرای API:

- Swagger UI: `http://localhost:3101/docs`
- OpenAPI JSON زنده: `http://localhost:3101/docs/openapi.json`
- API base path: `http://localhost:3101/api`
- Health: `http://localhost:3101/api/health`

مستندات Swagger مستقل از API هسته دهات است. پورت آن از متغیر `PORT` خوانده می‌شود؛ در پیکربندی محلی پیش‌فرض Business برابر 3101 است.

## احراز هویت

1. ابتدا از یکی از مسیرهای ورود متناسب با حساب استفاده کنید:
   - `POST /api/auth/login`: ورود کاربر داخلی Business.
   - `POST /api/auth/core-session`: ورود مدیر کسب‌وکار با حساب مرکزی دهات.
2. مقدار `accessToken` پاسخ را در Swagger از طریق دکمه **Authorize** وارد کنید.
3. برای مسیرهای محافظت‌شده از طرح `Bearer JWT` استفاده می‌شود.
4. مسیرهای ورود، بازیابی نشست و health عمومی‌اند؛ سایر مسیرها بسته به کنترلر و مجوز دامنه‌ای به توکن معتبر نیاز دارند.

توکن نمونه یا اطلاعات واقعی کاربران را در فایل‌های مستندات یا Git قرار ندهید.

## قراردادهای امنیت و Tenant

- همه عملیات دامنه‌ای باید در context یک Tenant resolve‌شده از Core اجرا شوند.
- کلاینت نباید `tenantId`، `businessId`، `clusterId` یا `databaseName` را برای انتخاب دیتابیس به API تحمیل کند.
- کنترل نقش و permission در Backend اجرا می‌شود؛ مخفی‌کردن دکمه یا منو در پنل جایگزین مجوز سمت سرور نیست.
- مسیر داخلی Provisioning از مستندات عمومی Swagger حذف شده است.
- ارتباط Business با Core فقط server-to-server است و توکن داخلی آن نباید در مرورگر استفاده شود.
- عملیات حساس مالی و موجودی باید با idempotency key و قواعد ثبت/ابطال رسمی اجرا شوند.

## تولید و نگهداری OpenAPI

برای تولید فایل مستندات از کد فعلی:

```bash
npm install
npm run openapi:export
```

این فرمان API را build می‌کند و فایل `docs/api/openapi.json` را تولید می‌کند. فایل تولیدشده باید همراه تغییرات API در Git ثبت شود.

در Branch اصلی، Workflow مستقل GitHub Actions نیز پس از تغییر کد API فایل OpenAPI را تولید و در صورت تغییر به‌صورت commit مستندات به‌روزرسانی می‌کند. فایل snapshot صرفاً خروجی ماشینی است؛ این راهنما و فهرست endpointها قرارداد خوانای توسعه‌دهندگان هستند.

## محیط عملیاتی

- در Development مقدار `SWAGGER_ENABLED` به‌صورت پیش‌فرض `true` است.
- در Production مقدار پیش‌فرض `false` است. در صورت نیاز عملیاتی، آن را آگاهانه فعال کنید و دسترسی به Swagger را در reverse proxy یا شبکه داخلی محدود سازید.
- هیچ Secret، access token، refresh token یا داده شخصی واقعی نباید در مثال‌ها یا snapshot مستندات قرار گیرد.
