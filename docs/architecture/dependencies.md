# Core Panel Dependencies

## وابستگی‌ها

- dehaat-core: تنها backend اصلی برای مدیریت هویت، سازمان، کاتالوگ، سیاست‌ها و عملیات مرکزی.
- dehaat-contracts: schema و typeهای API.
- Authentication provider/Core session: نشست مدیر و refresh.
- Audit API: ثبت و مشاهده تاریخچه عملیات.
- Monitoring/Health API: سلامت سرویس‌ها.
- Object Storage: نمایش فایل/تصویر از طریق URL یا API مجاز.

## نیازمندی‌های فرانت‌اند

- API client واحد، timeout، cancellation و خطای استاندارد.
- permission-aware navigation با enforce سمت سرور.
- ثبت correlation ID برای عملیات مدیریتی.
- تأیید مجدد برای عملیات مخرب یا پرخطر.
- pagination، filter و export کنترل‌شده.
- عدم ذخیره service token یا secret در bundle مرورگر.

## ممنوعیت‌ها

- اتصال مستقیم به Core MongoDB.
- استفاده از Business DB برای گزارش‌گیری مستقیم.
- فراخوانی endpointهای داخلی service-to-service از browser.
- وابستگی به implementation داخلی B2C یا Trade Panel.
