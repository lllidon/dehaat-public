# ADR-0003: انتقال مالکیت سبد مصرف‌کننده به B2C

- وضعیت: Accepted
- منبع تصمیم: بررسی sarichain-back/src/modules/cart و collection web_carts
- دامنه: Core و B2C

## زمینه

در پیاده‌سازی legacy، CartService و collection وبی web_carts داخل sarichain-back قرار دارند؛ این مدل شامل merge سبد مهمان، mutation، revision و اعتبارسنجی انتخاب‌هاست. این منطق به تجربه مصرف‌کننده وابسته است و نباید مرز Core را با جزئیات B2C مخلوط کند.

## تصمیم

- مالک aggregate سبد مصرف‌کننده، persistence، merge مهمان/حساب و APIهای cart، dehaat-b2c است.
- Core مالک کاتالوگ مرجع، offer projection، quote و اعتبارسنجی authoritative قیمت/موجودی در checkout، ثبت سفارش رسمی و workflow بازار است.
- B2C قبل از commit سفارش، Core را برای اعتبارسنجی نهایی فراخوانی می‌کند؛ client price/stock snapshot مرجع نیست.
- داده web_carts باید با برنامه مهاجرت و بدون dual-writer به storage مالک B2C منتقل شود.

## پیامدها

- cart API باید در dehaat-contracts تعریف شود.
- endpointهای قدیمی تا پایان cutover با adapter/compatibility plan مدیریت شوند.
- تست merge مهمان، همزمانی revision، retry و سفارش تکراری الزامی است.
- cart و order دو aggregate متفاوت باقی می‌مانند.
