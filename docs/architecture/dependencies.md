# Service Dependencies and Requirements

## وابستگی‌های اصلی

| وابستگی | کاربرد | وضعیت |
|---|---|---|
| Core Identity / SSO | احراز هویت اعضا | ضروری؛ SSO کامل در Core هنوز نیازمند پیاده‌سازی است |
| Core Organization / Membership | سازمان و عضویت پلتفرمی | ضروری |
| Core Capability API | مجوز و scope پلتفرمی | قرارداد/پیاده‌سازی نیازمند تکمیل |
| dehaat-contracts | API/event/schema versioned | ضروری |
| Service Database | پروفایل و عملیات خدمت | ضروری |
| Object Storage | مدارک و proof of service | بر اساس قابلیت |
| Notification Provider | اعلان پیشنهاد/تخصیص | adapter؛ provider قابل تعویض |
| Maps / Routing | محدوده و مسیر | اختیاری و پشت interface |
| Core Wallet/Finance | تسویه پلتفرمی در صورت قرارداد | مرحله بعد |
| Business API | reference سفارش/سازمان در سناریوی مجاز | اختیاری |

## الزامات فنی

- NestJS API و frontend workspace در apps/api و apps/panel؛ build و deploy مستقل.
- تمام ارتباطات از API قراردادشده؛ بدون DB sharing.
- OIDC Authorization Code + PKCE برای ورود مرورگری، پس از پیاده‌سازی در Core.
- token audience و scope اختصاصی Service.
- pagination، filtering، validation، rate limiting و audit.
- idempotency برای پذیرش مأموریت، تغییر وضعیت، بارگذاری proof و callbackها.
- ذخیره فایل با storage key و دسترسی امضاشده/زمان‌دار؛ نه URL عمومی برای مدارک خصوصی.
- workflowها با state transition مجاز و concurrency control.
- لاگ‌ها بدون password، token، secret یا مدارک حساس.

## قابلیت‌های فاز نخست

1. ثبت‌نام/ورود از هویت مرکزی و تکمیل پروفایل ارائه‌دهنده.
2. ثبت مهارت، گواهی، محدوده جغرافیایی و ظرفیت.
3. بررسی و تأیید صلاحیت خدمت.
4. فهرست خدمات و شرایط ارائه.
5. مشاهده درخواست‌های واجد شرایط و پذیرش/رد.
6. اجرای مأموریت، ثبت وضعیت و proof of service.
7. تاریخچه، ارزیابی و گزارش عملیاتی پایه.

## خارج از فاز نخست

- تسویه مالی خودکار و دفتر کل.
- مناقصات و تأمین مواد اولیه Trade.
- موتور تطبیق هوشمند غیرقابل توضیح.
- موقعیت‌یابی لحظه‌ای و ردیابی دائمی کارکنان.
- ثبت محصول یا موجودی Business داخل دیتابیس Service.

## استقلال و توسعه

Service یک bounded context مستقل است. integrationها پشت adapter و contract باشند تا provider نقشه، اعلان یا مالی قابل تعویض باشد. MongoDB standalone باید برای عملیات پایه کافی باشد؛ transaction multi-document نباید پیش‌نیاز راه‌اندازی باشد.
