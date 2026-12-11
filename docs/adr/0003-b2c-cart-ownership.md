# ADR-0003: مالکیت سبد مصرف‌کننده در B2C

- وضعیت: Accepted
- دامنه: Core و B2C

## زمینه

سبد خرید به تجربه مصرف‌کننده، نگهداری سبد مهمان/کاربر، انتخاب ردیف‌ها و همگام‌سازی UI وابسته است. این مسئولیت بخشی از هسته مشترک پلتفرم نیست.

## تصمیم

- مالک aggregate سبد مصرف‌کننده، persistence، merge سبد مهمان و کاربر، mutation و APIهای Cart، مخزن dehaat-b2c است.
- Core مالک کاتالوگ مرجع، offer projection، quote و اعتبارسنجی authoritative قیمت/موجودی در checkout و ثبت سفارش رسمی بازار است.
- B2C قبل از commit سفارش، Core را برای اعتبارسنجی نهایی فراخوانی می‌کند؛ snapshot سمت client مرجع قیمت و موجودی نیست.
- API Cart در مسیر وب B2C قرار می‌گیرد و نمونه /api/web/cart در مستندات صرفاً نشان‌دهنده convention مسیریابی است.

## پیامدها

- Core برای Cart collection یا controller ایجاد نمی‌کند.
- Core و B2C از طریق قراردادهای نسخه‌بندی‌شده checkout ارتباط دارند.
- Cart و Order دو aggregate مستقل باقی می‌مانند.
- هیچ data migration یا compatibility adapter برای legacy در شروع Greenfield لازم نیست.
