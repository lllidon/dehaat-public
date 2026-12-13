# مرزهای معماری پنل Business

## مخازن و مسئولیت‌ها

| مخزن | مسئولیت | مصرف‌کننده |
|---|---|---|
| dehaat-business-panel | رابط Business، navigation، فرم‌ها و session client | Browser |
| dehaat-business | منطق دامنه، auth محلی/adapter SSO، permission، Tenant و دیتابیس | Panel |
| dehaat-core | هویت مرکزی، سازمان و capability برای حالت connected | Business API و SSO redirect |
| dehaat-service | سامانه مستقل سرویس‌دهندگان | از طریق SSO و لینک workspace |
| dehaat-website | ویترین عمومی دهات | بازدیدکننده |
| dehaat-trade / trade-panel | مناقصات و تأمین آینده | Deferred |

## قوانین مرزی

1. پنل فقط Business API را صدا می‌زند؛ اتصال مستقیم به Core یا MongoDB ممنوع است.
2. در حالت Core-connected، ورود یکپارچه از مسیر Identity مرکزی انجام می‌شود؛ پنل نباید اعتبارنامه یا token Service را دریافت یا نگهداری کند.
3. در حالت standalone، Business local auth کار می‌کند و UI نباید اتصال Core را شرط ورود قرار دهد.
4. عضویت و capabilityهای پلتفرمی برای Business از API معتبر خوانده می‌شوند؛ نقش‌ها و permissionهای داخلی Tenant در Business باقی می‌مانند.
5. لینک به Service Workspace با همان حساب SSO انجام می‌شود؛ ساخت حساب دوم یا ارسال token در URL ممنوع است.
6. permissionها در UI فقط برای نمایش منو و route guard هستند؛ Business API مرجع امنیت است.
7. localStorage فقط برای theme/language و preference غیرحساس مجاز است.
8. tokenهای مرکزی یا refresh token در localStorage ذخیره نشوند؛ callback، session و cookie باید مطابق ADR امنیتی پیاده شوند.
9. tenant، organization، databaseName یا scope از query/body مرورگر برای انتخاب دیتابیس پذیرفته نمی‌شود.
10. خطاها و پیام‌های UI نباید secret یا stack trace را نمایش دهند.

## ماژول عرضه محصول

- محصول محلی در کاتالوگ Business و با permission مربوط مدیریت می‌شود.
- پیشنهاد محصول مرجع و انتشار عرضه پلتفرمی دو عملیات مجزا هستند.
- ماژول فقط در صورت داشتن capability و scope معتبر نمایش داده می‌شود.
- عضویت سرویس‌دهنده به‌تنهایی مجوز ساخت یا انتشار محصول نیست.
