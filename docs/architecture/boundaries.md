# مرزهای معماری و مالکیت داده

## مخازن و مسئولیت‌ها

| مخزن | مسئولیت | مصرف‌کننده |
|---|---|---|
| `dehaat-business-panel` | رابط کاربری Business، session client، navigation و فرم‌ها | Browser |
| `dehaat-business` | Business API، قواعد دامنه، permission، Tenant context و دیتابیس کسب‌وکار | Panel |
| Dehaat Core | هویت مرکزی، registry کسب‌وکار، کاتالوگ مرجع و marketplace | Business API از سمت سرور |
| Sarichain Business Panel | منبع مهاجرت UI؛ پس از انتقال مرجع انتشار نیست | فقط migration source |

## قوانین مرزی

1. پنل فقط به `VITE_API_URL` متصل می‌شود که باید Business API باشد.
2. Core API، endpointهای داخلی provisioning و Core service token هرگز در bundle فرانت‌اند قرار نمی‌گیرند.
3. انتخاب Tenant و اتصال database کاملاً سمت سرور انجام می‌شود.
4. مدل‌های DTO و status از OpenAPI Business API استخراج می‌شوند؛ UI schema مستقلی که با Backend تعارض داشته باشد ممنوع است.
5. permissionها در UI برای navigation و نمایش عملیات هستند؛ Nest guards مرجع امنیت‌اند.
6. قیمت، موجودی، تبدیل واحد، شماره‌گذاری اسناد، مالیات و مانده حساب در Backend authoritative هستند.
7. localStorage فقط برای theme/language و ترجیحات غیرحساس مجاز است.
8. refresh token و access token در sessionStorage و حافظه نگهداری می‌شوند؛ log یا URL ممنوع.
9. خطاها و پیام‌های UI نباید اسرار یا stack trace را نمایش دهند.

## مرزهای قابلیت در نسخه فعلی API

- مشتری: CRUD کامل؛ جغرافیای نقطه‌ای در DTO فعلی نیست.
- کاتالوگ: محصول، دسته، برند، ویژگی، واحد؛ قیمت‌ها در آرایه tier-based.
- انبار: CRUD انبار، موجودی، movement، receipt، adjustment و transfer.
- فروش: cart، invoice، issue، payment، void.
- بازارگاه: diagnostics و fulfillment تا وضعیت ready.
- خرید: purchase invoice و receive؛ تأمین‌کننده فعلاً snapshot نام در فاکتور خرید است.
- حسابداری: summary، accounts، journals، trial balance و customer balances؛ عملیات نوشتن دستی سند در دسترس نیست.
- کاربران و نقش‌ها: CRUD و custom role.
- شعب: مدل و DTO تخصیص کاربر وجود دارد، اما endpoint عمومی مدیریت شعب در OpenAPI فعلی نیست.

هر قابلیت جدید باید پس از افزودن endpoint و permission معتبر به این جدول اضافه شود.
