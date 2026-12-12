# API Explorer — رفتار و قرارداد

## هدف

یک محیط یکپارچه در پنل React برای فهمیدن و آزمودن APIهای واقعی Dehaat Core؛ بدون ساختن endpoint catalog یا DTO موازی در فرانت‌اند.

## منبع سند

- Swagger UI هسته: /api/docs
- OpenAPI JSON پیش‌فرض Nest Swagger: /api/docs-json
- نسخه و سرورهای API از سند خوانده می‌شوند؛ URLها در محیط توسعه/production از configuration می‌آیند.

## تجربه پیشنهادی (بدون تعیین visual design)

1. گروه‌بندی بر اساس OpenAPI tags.
2. جستجو بر اساس operationId، summary، path و tag.
3. نمایش method، path، شرح، Bearer security، path/query/header parameters.
4. نمایش request body، DTO و schema با امکان باز/بسته‌کردن properties و enumها.
5. نمایش response schemas و status codes.
6. نمونه payload و دکمه Copy cURL.
7. Try it out کنترل‌شده برای Panel endpoints با token مدیر؛ نمایش duration، status، headers مجاز، response body و خطا.
8. تاریخچه محلی محدود درخواست‌های اجراشده، بدون ذخیره token یا اطلاعات حساس.
9. نشان دادن موارد بدون endpoint واقعی به‌عنوان «در دست توسعه» و نه API قابل اجرا.

## سیاست اجرا

- Panel و System / Health: قابل مشاهده؛ Try it out بر اساس مجوز و تأیید عملیات.
- Integration: قابل مشاهده به‌عنوان قرارداد فنی، بدون ارسال درخواست از مرورگر.
- endpointهای auth، مالی، review، publish، archive، delete و تغییر وضعیت باید تأیید صریح و نمایش payload قبل از ارسال داشته باشند.
- درخواست‌ها از origin پنل و proxy کنترل‌شده عبور می‌کنند؛ هیچ service credential در browser وجود ندارد.
- خطاهای 401، 403، 404، 409، 422 و 5xx با پیام قابل فهم و response خام قابل مشاهده باشند.

## محدودیت OpenAPI فعلی

Core برای endpointها Bearer auth و schemaهای DTO را منتشر می‌کند. اما permissionهای runtime که با decoratorهای RequireAccess و RequireRoles تعریف شده‌اند، در حال حاضر به‌صورت خودکار به OpenAPI extension تبدیل نمی‌شوند. برای نمایش دقیق دسترسی لازم است Core در مرحله بعد x-required-permissions و x-required-roles را از همان metadataها به OpenAPI اضافه کند. تا آن زمان، Explorer نباید مجوز را حدس بزند.

## آزمون پذیرش

- سند OpenAPI از URL پیکربندی‌شده دریافت شود و در نبود دسترسی/خطا، خطای قابل فهم نشان داده شود.
- تعداد operationهای نمایشی با سند جاری تطبیق داشته باشد.
- schemaهای nested، enum، nullable، array، path/query parameters و pagination درست نمایش داده شوند.
- Integration operationها هرگز از UI اجرا نشوند.
- 401/403 و token منقضی مدیریت شوند.
- mutation بدون confirmation ارسال نشود.
- هیچ دسترسی مستقیم به دیتابیس یا secret داخل bundle وجود نداشته باشد.
