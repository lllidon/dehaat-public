# Business Dependencies and Requirements

## وابستگی‌های ضروری برای حالت مستقل

| وابستگی | کاربرد | الزام |
|---|---|---|
| MongoDB Tenant DB | داده هر کسب‌وکار | ضروری |
| Business local Identity/Auth | ورود و نشست کاربران داخلی | ضروری در standalone |
| Object Storage | تصویر/فاکتور/پیوست | بسته به قابلیت |
| Secret Manager / Env | کلیدها و JWT محلی | ضروری |
| dehaat-contracts | قراردادهای منتشرشده | هنگام فعال‌سازی integration |

## وابستگی‌های اختیاری در حالت Core-connected

| وابستگی | کاربرد | قاعده |
|---|---|---|
| Core Identity / SSO | ورود یکپارچه اعضای متصل | اختیاری |
| Core Organization / Membership | سازمان و عضویت پلتفرمی | اختیاری |
| Core Tenant Resolve | descriptor معتبر در معماری tenant مرکزی | فقط connected |
| Core Reference Catalog | محصول/دسته/برند مرجع | فقط connected |
| Core Offer/Order/Logistics | قابلیت‌های بازار و عملیات مشترک | فقط با contract و feature flag |
| Service API | مصرف یا ارجاع به خدمت | در صورت نیاز محصول |

## پیکربندی

- CORE_INTEGRATION_ENABLED=false باید Business را در حالت مستقل نگه دارد.
- تمام schedulerها و background syncهای Core باید در حالت خاموش اجرا نشوند.
- تغییر mode فقط با configuration سمت سرور و rollout کنترل‌شده مجاز است.
- Core service token و Business internal token فقط server-side هستند و نباید در VITE_* قرار گیرند.
- در حالت connected، ورود SSO باید با قرارداد OIDC و audience اختصاصی انجام شود؛ Core session token مستقیماً به Business API ارسال نشود مگر contract صریح و تست‌شده آن را تعریف کند.

## الزامات استقلال

- MongoDB standalone پشتیبانی شود.
- عملیات فروش، انبار، پرداخت داخلی و حسابداری با قطع Core ادامه یابند.
- syncهای پلتفرمی دارای idempotency، retry/backoff، dead-letter یا وضعیت خطا و reconciliation باشند.
- اتصال مجدد نباید سفارش/عرضه/موجودی تکراری بسازد.
- حساب محلی با هویت مرکزی صرفاً از طریق account-linking صریح و audit پیوند بخورد؛ تطبیق خودکار شماره تلفن ممنوع است.

## قواعد قرارداد

Endpointهای فعلی در source باید جداگانه audit شوند. مسیرهای پیشنهادی SSO یا قابلیت جدید تا زمان انتشار در dehaat-contracts نباید موجود فرض شوند.
