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
2. فقط فایل `.env.example` در ریشه مخزن را به `.env` کپی کنید و مقادیر کلیدها را با secretهای تصادفی مستقل جایگزین کنید. تمام تنظیمات API و پنل از همین فایل ریشه خوانده می‌شوند؛ داخل `apps/api` یا `apps/panel` فایل env جداگانه نسازید.
3. در Core، کلاینت service-panel را با audience برابر dehaat-service-api و redirect URI مندرج در .env.example ثبت کنید.
4. برای عضو، capabilityهای service.workspace.access و service.profile.manage را اعطا کنید؛ برای ثبت خدمت، service.listing.manage و برای پذیرش مأموریت، service.assignment.accept نیز لازم است.
5. از ریشه مخزن `npm install` و سپس `npm run dev` را اجرا کنید؛ این دستور API و پنل را هم‌زمان بالا می‌آورد. برای بیلد هر دو برنامه `npm run build` و برای اجرای نسخه Production پس از بیلد `npm start` را اجرا کنید.

## API و Swagger

API روی پورت پیش‌فرض 5030 و با پیشوند /api اجرا می‌شود. بک‌اند و Vite هر دو فایل `.env` ریشه را می‌خوانند. متغیرهای قابل استفاده در مرورگر فقط متغیرهای دارای پیشوند `VITE_` هستند؛ کلیدهای محرمانه سمت سرور را هرگز با این پیشوند تعریف نکنید.

- Swagger UI: http://localhost:5030/api/docs
- OpenAPI JSON: http://localhost:5030/api/docs-json
- Health: GET /api/health

برای اجرای API به‌تنهایی از ریشه مخزن:

~~~bash
npm run dev:api
~~~

Swagger در محیط development به‌صورت پیش‌فرض فعال است. در محیط production به‌صورت پیش‌فرض غیرفعال می‌ماند؛ برای فعال‌سازی آگاهانه آن، مقدار زیر را در env تنظیم کنید:

~~~env
SWAGGER_ENABLED=true
~~~

### گروه‌های مستندشده

- **Provider Workspace** — مشاهده و ویرایش پروفایل، ارسال برای بررسی و مدیریت خدمات قابل ارائه.
- **Administration / Providers** — مشاهده پروفایل‌های در انتظار بررسی و تأیید یا رد آن‌ها.
- **Provider Assignments** — مشاهده پیشنهادها، پذیرش یا رد مأموریت و ثبت وضعیت اجرا و مدارک.
- **Integration / Provider Review** — API داخلی Core برای مشاهده و بررسی پروفایل ارائه‌دهنده.
- **Integration / Service Requests** — ثبت درخواست خدمت از Business و دریافت وضعیت درخواست.
- **System** — سلامت سرویس.

### روش احراز هویت در Swagger

1. برای مسیرهای عضو و ارائه‌دهنده، گزینه Authorize را باز کنید و Core access token با audience برابر dehaat-service-api را به‌عنوان Bearer token وارد کنید.
2. برای مسیرهای Integration فقط از کلید سمت سرور در هدر x-service-integration-key استفاده کنید.
3. کلید Integration را هرگز در مرورگر، پنل React یا کد سمت مشتری قرار ندهید. مسیرهای Integration صرفاً برای ارتباط Backend-to-Backend هستند.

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


## مسیر یکپارچه فضای کاری دهات

- پنل Service با Vite base برابر /workspace/services/ ساخته می‌شود.
- Website مسیر /workspace/services را به‌صورت server-side proxy ارائه می‌کند.
- PKCE callback روی /workspace/services/sso/callback و شروع ورود روی /member-login وب‌سایت انجام می‌شود.
- سرویس‌دهنده پس از ورود می‌تواند از داخل پنل به /workspace بازگردد؛ هیچ دامنه پنل مستقلی در UI لازم نیست.



## پورت‌های استاندارد توسعه محلی

| سامانه | پورت |
|---|---:|
| Core API / Panel | 6030 / 6035 |
| Website | 3000 |
| Business API / Panel | 4030 / 4035 |
| Service API (این مخزن) | 5030 |
| Service Panel | 5035 |

Service API با `PORT=5030` و پنل با `VITE_PORT=5035` اجرا می‌شوند. Core API روی 6030 است. callback استاندارد از طریق وب‌سایت `http://localhost:3000/workspace/services/sso/callback` انجام می‌شود؛ اجرای مستقیم پنل باید از callback دارای base path یعنی `/workspace/services/sso/callback` و origin پورت 5035 استفاده کند. CORS سرویس باید originهای 3000 و 5035 را مجاز کند.


## کلیدهای تستی در توسعه محلی

در development/test، اگر کلیدها تنظیم نشده باشند، validator مقادیر تستی را بر اساس پورت مقصد تأمین می‌کند:

- CORE_INTEGRATION_API_KEY: کلید مقصد Core API پورت 6030؛ باید با Core و Business یکسان باشد.
- SERVICE_INTEGRATION_API_KEY: کلید مقصد Service API پورت 5030؛ باید با Core و Business یکسان باشد.

Service توکن JWT محلی صادر نمی‌کند؛ access token اعضا توسط Core صادر و از طریق Core introspection اعتبارسنجی می‌شود.

**هشدار:** کلیدهای ثابت فقط برای توسعه و تست هستند. در NODE_ENV=production استفاده از مقادیر تستی رد می‌شود و باید secretهای مستقل و امن تنظیم شوند.
