# Website Dependencies

## وابستگی‌ها

- Content source/CMS: مالک محتوای تحریریه؛ فناوری نیازمند تصمیم جداگانه.
- dehaat-contracts: قراردادهای API عمومی.
- dehaat-core Public API: اطلاعات عمومی مجاز، در صورت نیاز.
- dehaat-business-panel: مقصد ورود صاحبان کسب‌وکار.
- dehaat-service: مقصد ورود ارائه‌دهندگان خدمات.
- CDN/Object Storage: تصاویر و assets عمومی.

## خارج از وابستگی

- هیچ وابستگی به فروشگاه B2C یا checkout مصرف‌کننده وجود ندارد.
- Website برای نمایش محتوا به Business DB یا Service DB وصل نمی‌شود.
- Trade در فاز فعلی dependency یا entrypoint عمومی نیست.
- Website برای احراز هویت، token یا session مستقل ایجاد نمی‌کند.

## نیازمندی‌ها

- SSR/SSG و metadata مناسب SEO.
- sitemap، robots و canonical URL.
- performance budget و تصاویر بهینه.
- دسترس‌پذیری، RTL و localization فارسی.
- content review، تاریخ بازبینی و نسخه‌بندی محتوا.
- لینک‌های کانال با دامنه و محیط درست.
- عدم بارگذاری داده شخصی/محرمانه در صفحات عمومی.
