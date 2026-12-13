# مدل هویت و مجوز Core

## اصل

مجوز در سرویس مالک داده enforce می‌شود. مدل هدف RBAC + ABAC است: شخص + عضویت + نقش + capability + سازمان/tenant + scope منبع + وضعیت + اعتبار زمانی.

## مفاهیم

| مفهوم | معنا |
|---|---|
| Person / Principal | هویت انسانی مرکزی با شناسه پایدار |
| Organization | شخصیت حقیقی/حقوقی یا سازمان |
| Membership | رابطه شخص با سازمان و وضعیت آن |
| Role Assignment | نقش فرد در سازمان یا حوزه خدمت |
| Capability Grant | مجوز مشخص، همراه scope و بازه اعتبار |
| Service Profile | صلاحیت تخصصی، مهارت، مدارک و محدوده خدمت؛ نه هویت مستقل |
| Service Principal | هویت فنی server-to-server، مستقل از شخص انسانی |

## نقش‌های مفهومی

- Platform Admin: مدیریت مرکزی بر اساس permission.
- Business Owner/Representative: عملیات سازمان Business تأییدشده.
- Business Staff: نقش‌های tenant-local در Business.
- Service Provider: انجام خدمت در scope مجاز.
- Driver / Inspector / Harvester / Warehouse Operator: تخصص یا role assignment محدود به حوزه خدمت.
- Catalog Contributor: پیشنهاد/ثبت داده محصول در scope مجاز.
- Logistics Operator و Support Operator: دسترسی محدود، زمان‌دار و audit شده.
- Service Principal: endpointهای داخلی مشخص.

## مجوز محصول

مجوزهای نمونه و پیشنهادی:
- catalog.product.create: ایجاد محصول محلی در کاتالوگ Tenant.
- catalog.product.propose: پیشنهاد محصول مرجع جدید به Core.
- marketplace.offer.publish: انتشار عرضه در کانال پلتفرمی، فقط در صورت فعال بودن آن کانال.

این مجوزها مستقل از service.provider، driver، inspector یا هر نقش خدماتی هستند. هر عملیات باید سازمان و scope مورد تأیید را بررسی کند.

## SSO و نشست

- وضعیت فعلی: ورود پنل با JWT audience=panel پیاده‌سازی شده است.
- وضعیت هدف: OIDC Authorization Code + PKCE برای Business Panel و Service Workspace، با audience و scope جدا.
- توکن یک برنامه نباید برای API برنامه دیگر پذیرفته شود.
- refresh rotation، revoke، redirect allowlist، CSRF و audit لازم‌اند.
- شماره تماس شناسه پایدار بین‌سرویسی نیست.
- دسترسی cross-organization و cross-tenant به صورت پیش‌فرض ممنوع است.

## قواعد

- UI فقط برای navigation و نمایش affordance از permission استفاده می‌کند؛ Backend در هر درخواست دوباره بررسی می‌کند.
- عضویت غیرفعال یا سازمان suspended هیچ capability اجرایی ندارد.
- مجوزهای زمان‌دار پس از انقضا بی‌اعتبارند.
- grantهای حساس، تغییر نقش و اتصال هویت باید audit شوند.
- service principal از کاربر انسانی جداست.
