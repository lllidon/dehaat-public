# وابستگی‌های Core

## وابستگی‌های فنی

| وابستگی | وضعیت | کاربرد |
|---|---|---|
| MongoDB | ضروری | هویت، سازمان، کاتالوگ و داده‌های پلتفرم |
| MongoDB Replica Set | اختیاری | قابلیت تراکنشی پیشرفته؛ مسیر پایه باید standalone را پشتیبانی کند |
| Object Storage | در صورت فعال بودن فایل/تصویر | مدارک و assets |
| OSRM-compatible routing | در صورت استفاده از لجستیک | مسیریابی؛ fallback شفاف |
| Redis/Cache | اختیاری | cache و rate limiting |
| Message Broker | مرحله بعد | رویدادهای ناهمزمان |
| dehaat-contracts | ضروری برای انتشار قرارداد | OpenAPI، AsyncAPI و schema |

## مصرف‌کنندگان و سطح وابستگی

| مصرف‌کننده | نیاز | الزام |
|---|---|---|
| dehaat-business | SSO/عضویت، Tenant Registry و کاتالوگ مرجع در حالت متصل | اختیاری برای اجرای Business |
| dehaat-business-panel | Business API؛ ورود مرکزی در حالت اتصال | به Core فقط در حالت متصل |
| dehaat-service | Identity، Organization، Membership و capability | ضروری برای سرویس پلتفرمی |
| dehaat-core-panel | APIهای مدیریت مرکزی | ضروری |
| dehaat-website | API عمومی directory/content در صورت نیاز | اختیاری |
| dehaat-trade | هویت، سازمان، کاتالوگ و سفارش در آینده | Deferred |
| dehaat-trade-panel | Trade API در آینده | Deferred |
| dehaat-contracts | انتشار قراردادهای Core | governance |

هیچ وابستگی فعالی به B2C تعریف نمی‌شود.

## نیازمندی‌های معماری

- NestJS modular architecture و DTO validation.
- تفکیک APIهای public، member-facing، panel و integration از نظر audience و permission.
- SSO هدف با Authorization Code + PKCE؛ تا زمان پیاده‌سازی، API موجود را OIDC provider فرض نکنید.
- service tokenهای کوتاه‌دامنه، قابل rotation و فقط server-side.
- tenant resolve و capability resolution باید audit شوند.
- عملیات حساس با idempotency و correlation ID همراه باشند.
- MongoDB standalone برای مسیر پایه پشتیبانی شود.
- log نباید token، password، service secret یا PII غیرضروری داشته باشد.

## وضعیت endpointها

در main فعلی ورود پنل و JWT پنل وجود دارد؛ SSO چند برنامه‌ای و OIDC provider کامل هنوز پیاده‌سازی‌شده محسوب نمی‌شوند. همچنین Tenant Registry schema به‌تنهایی به معنی وجود lifecycle/resolve API عملیاتی نیست. قرارداد یا endpoint تا زمان تأیید source و انتشار OpenAPI نباید موجود اعلام شود.

## ترتیب وابستگی هدف

Identity → Organization/Membership → Capability Grants → Tenant Registry و Reference Catalog → Business/Service integrations. هیچ ماژول Core نباید به UI یا repository کانال وابسته شود.
