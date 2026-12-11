# Greenfield Implementation Roadmap

## تصمیم مبنا

این مخزن از صفر توسعه می‌یابد. هیچ دیتابیس یا collection قدیمی به Core جدید متصل نمی‌شود و هیچ داده‌ای از Sarichain مهاجرت نمی‌کند. کدهای قبلی فقط برای استخراج نیازمندی‌ها و سناریوهای کسب‌وکار قابل مطالعه‌اند.

## ترتیب پیاده‌سازی

| مرحله | دامنه | خروجی قابل تست |
|---|---|---|
| 1 | Platform Foundation | config، Mongo connection، HTTP pipeline، Swagger، health |
| 2 | Identity | panel login، JWT، roles و bootstrap admin |
| 3 | Customer | CRUD، pagination، validation و soft archive |
| 4 | Organization | organization و membership |
| 5 | Tenant Registry | tenant descriptor و secure resolve |
| 6 | Reference Catalog | product، category و brand |
| 7 | Marketplace | offer projection و marketplace order |
| 8 | Logistics | quote، shipment، dispatch و proof of delivery |
| 9 | Tracking / Directory / Inspection | قابلیت‌های مشترک پلتفرمی |

## قواعد توسعه

1. هر مرحله باید مستقل build و test شود.
2. API هر مرحله در Swagger و dehaat-contracts ثبت شود.
3. مدل داده فقط متعلق به یک bounded context است.
4. ماژول‌ها به repository داخلی یکدیگر دسترسی مستقیم ندارند.
5. از MongoDB standalone برای قابلیت‌های پایه پشتیبانی می‌شود.
6. عملیات چندمرحله‌ای باید idempotent، قابل audit و قابل بازیابی باشند.
7. انتقال به مرحله بعد فقط پس از عبور تست‌های مرحله جاری مجاز است.

## مرزهای مهم

- Cart و تجربه خرید مصرف‌کننده در dehaat-b2c ساخته می‌شود.
- Customer در Core به معنی پروفایل شخص/مشتری پلتفرم است؛ مشتریان اختصاصی هر فروشگاه در Business باقی می‌مانند.
- Logistics ابتدا یک ماژول مستقل درون Core است و در آینده می‌تواند به سرویس جداگانه استخراج شود.
