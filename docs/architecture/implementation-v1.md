# Core Implementation v1

## محدوده نسخه اول

نسخه اول فقط زیرساخت اجرای Core، اتصال دیتابیس جدید، Health، احراز هویت پنل و مدیریت پایه Customer را پیاده می‌کند.

## قرارداد مسیرها

| Audience | Base path | کاربرد |
|---|---|---|
| Web | /api/web | APIهای عمومی وب که مالک آن‌ها Core است |
| Panel | /api/panel | عملیات مدیریتی با JWT و RBAC |
| Internal | /api/internal | ارتباط سرویس به سرویس با هویت سرویس |
| System | /api/health | Liveness و Readiness |

هر controller باید در مسیر audience خودش قرار گیرد. نام route با نام ماژول و مالکیت دامنه یکسان نیست؛ دامنه مالک تعیین می‌کند endpoint در کدام repository پیاده شود.

## ساختار ماژول

هر دامنه از چهار لایه تشکیل می‌شود:

- domain: موجودیت‌ها، value normalization، قواعد و خطاهای دامنه
- application: use caseها و portهای مورد نیاز
- infrastructure: Mongo schema، repository و اتصال‌های بیرونی
- presentation: controller، DTO، guard و serializer

وابستگی فقط به سمت داخل است. Domain به NestJS، Mongoose، HTTP یا سرویس خارجی وابسته نمی‌شود.

## عملیات فعلی Customer

- ایجاد
- فهرست صفحه‌بندی‌شده و جستجو
- مشاهده جزئیات
- ویرایش
- بایگانی نرم

شماره موبایل در سطح پلتفرم یکتا است. حذف فیزیکی در API وجود ندارد.

## Identity پنل

- رمز عبور با bcryptjs و cost factor 12 هش می‌شود.
- JWT پنل با audience=panel، issuer=dehaat-core و عمر ۱۵ دقیقه صادر می‌شود.
- نقش‌های اولیه: platform_admin و customer_manager.
- حساب مدیر اولیه فقط با دو متغیر محیطی BOOTSTRAP_ADMIN_EMAIL و BOOTSTRAP_ADMIN_PASSWORD ساخته می‌شود.
- اگر حساب موجود باشد، bootstrap رمز یا نقش آن را بازنویسی نمی‌کند.

## دیتابیس

- database name: dehaat_core
- collections: platform_users، customers
- MongoDB standalone پشتیبانی می‌شود.
- در نسخه اول از transaction چندسندی استفاده نمی‌شود.

## لجستیک و استخراج سرویس

ماژول Logistics در آینده داخل Core قرار می‌گیرد اما Use Caseها به interfaceهای application وابسته خواهند بود. قراردادهای ورودی/خروجی logistics مستقل از HTTP و Mongoose نگه داشته می‌شوند تا adapter آن در صورت نیاز به process یا سرویس جداگانه منتقل شود.

## موارد خارج از نسخه اول

Cart، سفارش بازار، پرداخت، حسابداری، انبار Business، Trade، Visitor Analytics و سرویس مستقل Logistics.
