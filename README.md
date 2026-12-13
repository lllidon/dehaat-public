# Dehaat Service

سامانه مستقل ارائه‌دهندگان خدمات دهات؛ شامل NestJS API و React workspace در یک monorepo. هر برنامه جداگانه build و deploy می‌شود.

## ساختار

~~~text
apps/
  api/
    src/core-identity/   # اعتبارسنجی SSO از طریق Core API
    src/providers/       # پروفایل، صلاحیت و خدمات قابل ارائه
    src/jobs/            # درخواست، تخصیص و چرخه مأموریت
    src/integrations/    # احراز هویت server-to-server
    src/health/
  panel/
    src/components/      # ورود مرکزی و workspace ارائه‌دهنده
    src/lib/             # PKCE و API client
~~~

## اجرای محلی

1. Node.js نسخه 22 یا بالاتر و MongoDB در دسترس باشد.
2. .env.example را به .env کپی و مقادیر کلیدها را با secretهای تصادفی مستقل جایگزین کنید.
3. در Core، کلاینت service-panel را با audience برابر dehaat-service-api و redirect URI مندرج در .env.example ثبت کنید.
4. برای عضو، capabilityهای service.workspace.access و service.profile.manage را اعطا کنید؛ برای ثبت خدمت، service.listing.manage و برای پذیرش مأموریت، service.assignment.accept نیز لازم است.
5. npm install و سپس npm run dev اجرا شود؛ این دستور API و پنل را هم‌زمان بالا می‌آورد. برای اجرای جداگانه نیز می‌توانید از npm run dev:api و npm run dev:panel استفاده کنید.

## API

- GET /api/health
- GET /api/providers/me
- PUT /api/providers/me
- POST /api/providers/me/:profileId/submit
- GET و POST /api/providers/me/listings
- GET /api/assignments
- POST /api/assignments/:id/accept
- POST /api/assignments/:id/decline
- PATCH /api/assignments/:id/status
- POST /api/integration/requests (server-to-server)

Swagger: /api/docs.

## هویت و مجوز

- رمز عبور فقط به Core ارسال می‌شود.
- پنل کد PKCE را مبادله و access token با audience اختصاصی Service دریافت می‌کند.
- API در هر درخواست توکن را با Core introspect می‌کند و capability را سمت سرور بررسی می‌کند.
- توکن و کلید integration در مرورگر به اشتراک گذاشته نمی‌شوند.
- دسترسی مستقیم به دیتابیس Core یا Business وجود ندارد.

## مرزهای فعلی

Service مالک پروفایل ارائه‌دهنده، مهارت‌ها، مدارک، محدوده، ظرفیت، فهرست خدمت، درخواست، assignment و مدرک انجام است. Business مالک کالا، قیمت، انبار و فاکتور باقی می‌ماند. تسویه مالی هنوز فقط از طریق مرجع مالی رسمی و قرارداد آینده انجام می‌شود.

## وضعیت تکمیل

API و پنل اولیه ایجاد شده‌اند؛ پیش از استقرار عملیاتی باید npm install، npm run build، تست‌های integration، بررسی تنظیمات Core، ذخیره امن فایل‌های مدارک و تست امنیتی end-to-end اجرا شوند.
