# Core Panel Dependencies

## وابستگی‌ها

- **dehaat-core:** تنها backend اصلی برای مدیریت هویت، سازمان، کاتالوگ، سفارش‌های بازارگاه، Wallet پلتفرم، سیاست‌ها و عملیات مرکزی.
- **Core OpenAPI:** منبع زنده API Explorer؛ Swagger UI در /api/docs و سند JSON پیش‌فرض در /api/docs-json.
- **dehaat-contracts:** schema و typeهای API؛ در صورت انتشار قراردادهای مستقل، typeها از آن تولید/همگام می‌شوند.
- **Authentication provider/Core session:** ورود مدیر از POST /api/panel/auth/login و access token مخصوص پنل.
- **Audit API:** ثبت و مشاهده تاریخچه عملیات؛ فعلاً در Core persistence موجود است و API سراسری هنوز تکمیل نشده.
- **Monitoring/Health API:** سلامت سرویس از /api/health/live و /api/health/ready.
- **Object Storage:** نمایش فایل/تصویر از طریق URL یا API مجاز.

## فرانت‌اند هدف

- React + TypeScript؛ Vite گزینه مناسب و هم‌راستا با مخزن React قدیمی sarichain-panel است.
- API client واحد برای مسیرهای /api/panel/*، timeout، cancellation و خطای استاندارد.
- OpenAPI client/renderer برای نمایش زنده endpointها و schemaها؛ از hardcode کردن API catalog خودداری شود.
- permission-aware navigation با enforce سمت سرور.
- ثبت correlation ID برای عملیات مدیریتی.
- تأیید مجدد برای عملیات مخرب یا پرخطر.
- pagination، filter و export کنترل‌شده.
- عدم ذخیره service token یا secret در bundle مرورگر.
- در توسعه Vite، proxy مسیر /api به Core؛ در production، reverse proxy هم‌مبدأ برای API و OpenAPI ترجیح دارد.

## جریان درخواست

1. مدیر با endpoint پنل Core وارد می‌شود.
2. فرانت‌اند با access token پنل، فقط endpointهای مجاز /api/panel/* را فراخوانی می‌کند.
3. API Explorer سند OpenAPI زنده را می‌خواند، operationها را بر اساس tag و نوع مصرف دسته‌بندی می‌کند.
4. برای اجرای درخواست، فقط operationهای Panel از همان origin و با Bearer token معتبر استفاده می‌شوند.
5. Core نقش و permission را مجدداً بررسی می‌کند؛ نتیجه UI قابل اعتماد امنیتی نیست.

## ممنوعیت‌ها

- اتصال مستقیم به Core MongoDB.
- استفاده از Business DB برای گزارش‌گیری مستقیم.
- فراخوانی endpointهای داخلی service-to-service از browser.
- وابستگی به implementation داخلی B2C یا Trade Panel.
- کپی‌کردن دستی OpenAPI schemaها در فرانت‌اند به‌عنوان منبع مستقل.
