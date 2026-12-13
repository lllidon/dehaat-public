# Service Authorization Model

## اصل

مجوز نهایی در Service API enforce می‌شود. نقش کاربر صرفاً مبنای navigation نیست؛ هر درخواست بر اساس subject، membership، capability، resource scope، وضعیت تأیید و اعتبار زمانی ارزیابی می‌شود.

## نقش‌های مفهومی

| نقش | اختیار نمونه |
|---|---|
| service_provider | مدیریت پروفایل خدماتی خود |
| service_manager | مدیریت اعضا و خدمات سازمان ارائه‌دهنده |
| driver | مشاهده و پذیرش مأموریت حمل در scope مجاز |
| inspector | انجام بازرسی و ثبت گزارش |
| harvester | مشاهده و اجرای مأموریت برداشت |
| warehouse_operator | عملیات خدمت انبارداری در scope |
| service_dispatcher | تخصیص مأموریت در محدوده مجاز |
| service_reviewer | بررسی صلاحیت و مدارک |
| service_support | پشتیبانی محدود و audit شده |

این‌ها نقش‌های مفهومی‌اند؛ نقش نهایی باید به capabilityهای مشخص تبدیل شود.

## Capabilityهای پیشنهادی

- service.profile.read / service.profile.manage
- service.credentials.submit
- service.credentials.review
- service.listing.read / service.listing.manage
- service.request.read
- service.assignment.accept / service.assignment.decline
- service.job.update
- service.proof.upload
- service.review.submit
- service.organization.manage
- service.dispatch.manage
- service.dispute.review

## جداسازی مجوز محصول

مجوزهای محصول متعلق به Business/Core هستند و در Service اعطا نمی‌شوند:
- catalog.product.create
- catalog.product.propose
- marketplace.offer.publish

ارائه‌دهنده خدمت فقط در صورت داشتن عضویت و capability مستقل در سازمان فروشنده/تولیدکننده می‌تواند وارد ماژول محصول شود. نقش driver یا inspector یا harvester این دسترسی را ایجاد نمی‌کند.

## قواعد امنیتی

- service profile باید به subject مرکزی معتبر متصل باشد.
- مدارک و صلاحیت‌های منقضی یا ردشده اجازه پذیرش مأموریت‌های محدودشده را نمی‌دهند.
- هر assignment فقط برای provider و organization مجاز قابل مشاهده است.
- شناسه رکورد در URL جایگزین authorization نیست.
- عملیات حساس، تغییر نقش، تأیید صلاحیت و دسترسی به مدرک audit می‌شوند.
- Service token برای APIهای دیگر قابل استفاده نیست.
