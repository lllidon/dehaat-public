# Business Dependencies and Requirements

## وابستگی‌های ضروری

| وابستگی | کاربرد | قاعده |
|---|---|---|
| Core Identity API | احراز هویت مالک/عضویت کسب‌وکار | server-to-server |
| Core Tenant Resolve API | tenant descriptor معتبر | کلاینت tenant را انتخاب نمی‌کند |
| Core Catalog API | import/read محصول، دسته و برند مرجع | بدون DB sharing |
| MongoDB Tenant DB | داده خصوصی هر کسب‌وکار | اتصال server-side |
| dehaat-contracts | قراردادهای Core/Business | versioned |
| Secret Manager / Env | کلیدهای داخلی و JWT | هرگز در مرورگر |
| Object Storage | تصاویر/فاکتور/پیوست | tenant scope |
| Message Broker | رویدادهای async | فاز بعد، نه الزام راه‌اندازی اولیه |

## وابستگی‌های فعلی منبع

مستندات sarichain-back-business موارد زیر را ثبت کرده‌اند:
- CORE_API_URL برای اتصال به Core
- CORE_SERVICE_TOKEN و BUSINESS_INTERNAL_TOKEN به‌صورت secret مشترک server-side
- BUSINESS_JWT_SECRET و refresh session
- TENANT_MONGODB_URI و TenantConnectionManager
- tenant descriptor شامل tenantId، businessId، clusterId و databaseName
- cluster credentials provider برای امکان چندکلاستری در آینده

در بررسی مستقیم source فعلی، Core در src/main.ts global prefix با مقدار /api تنظیم نکرده و Business CoreIntegrationService مسیر POST /internal/business-tenants/resolve را فراخوانی می‌کند. پس مسیر صحیح فعلی بدون /api است. مستندات قدیمی Business در بخشی از متن prefix متفاوتی ذکر کرده‌اند؛ کد اجرایی بر متن ناسازگار اولویت دارد. endpointهای نهایی همچنان باید در dehaat-contracts ثبت و منتشر شوند.

نام متغیرها و مسیرهای endpoint در کد جدید باید از contract و configuration schema رسمی گرفته شوند؛ این فهرست توصیف منبع فعلی است، نه الزام نام‌گذاری نهایی.

## نیازمندی‌های سازگاری

- MongoDB standalone باید پشتیبانی شود.
- transaction چندسندی replica set شرط راه‌اندازی پایه نیست.
- workflow چندمرحله‌ای باید idempotency، pending/applied، concurrency control و reconciliation داشته باشد.
- مبالغ integer minor units و currency code هستند.
- تبدیل واحد با numerator/denominator صحیح انجام می‌شود.
- پنل فقط Business API را صدا می‌زند؛ API برای هر request مجوز و tenant را بررسی می‌کند.

## وابستگی‌های اختیاری/مرحله بعد

Procurement کامل، گزارش‌گیری مالی پیشرفته، event bus، چندکلاستری واقعی، دوره مالی و صورت‌های مالی کامل باید با ADR و برنامه rollout اضافه شوند.
