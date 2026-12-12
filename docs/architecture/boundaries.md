# Core Domain Boundaries and Authority

## مالکیت

Core تنها مالک داده‌ها و invariantهایی است که ماهیت پلتفرمی/مشترک دارند: هویت مرکزی، سازمان و عضویت، تأیید کسب‌وکار، Tenant Registry، کاتالوگ مرجع، APIهای بازار مرکزی، خدمات لجستیک مشترک و قابلیت‌های پلتفرمی.

## ماتریس اختیار

| حوزه | مالک | اختیار Core |
|---|---|---|
| هویت و نشست مرکزی | Core | کامل |
| عضویت و سازمان | Core | کامل |
| تأیید کسب‌وکار و Tenant Registry | Core | کامل |
| کاتالوگ مرجع | Core | کامل |
| قیمت محلی و سطوح قیمت فروشگاه | Business | فقط reference/مصرف API |
| Marketplace Offer Projection | Core | انتشار/نمایش در بازار بر اساس sync معتبر از Business |
| Marketplace Order / orderCode | Core | هویت سراسری و lifecycle بین‌کانالی سفارش |
| Business local order / businessOrderCode / businessSourceOrderId | Business | شماره داخلی و عملیات سفارش tenant؛ Core فقط شماره محلی را به orderCode متصل می‌کند؛ sourceBuyerId نیز برای مشتری محلی tenant حفظ می‌شود |
| Order Items snapshot | Core | snapshot اقلام معامله در زمان ثبت؛ تغییرات بعدی کاتالوگ نباید سفارش را تغییر دهد |
| Order payment/shipment state | Core orderMeta | وضعیت تجمیعی و تاریخچه؛ منبع رخداد پرداخت/حمل، سرویس مجاز و provider است |
| B2C Cart و Cart Persistence | B2C | Core فقط quote/availability و checkout validation ارائه می‌کند |
| مشتریان خصوصی فروشگاه | Business | بدون مالکیت |
| موجودی انبار کسب‌وکار | Business | بدون مالکیت |
| فاکتور و دفتر کل داخلی | Business | بدون مالکیت |
| فرصت و کمیسیون Trade | Trade | بدون مالکیت |
| رابط فروشگاه مصرف‌کننده | B2C | بدون مالکیت |
| محتوای معرفی عمومی | Website | بدون مالکیت |
| سیاست و رابط مدیریت | Core Panel | سرویس Core مالک داده است |

## قواعد مرزی

1. هیچ فرانت‌اندی به MongoDB Core متصل نمی‌شود.
2. Business برای resolve کردن Tenant و خواندن کاتالوگ از API داخلی احرازشده استفاده می‌کند.
3. tenant descriptor از درخواست مرورگر پذیرفته نمی‌شود؛ Core آن را از هویت/عضویت معتبر resolve می‌کند.
4. Core حق نوشتن در دیتابیس Business را ندارد.
5. API داخلی فقط برای service identity مجاز است؛ توکن داخلی هرگز به مرورگر ارسال نمی‌شود.
6. سرویس‌های Core از import مستقیم مدل persistence یکدیگر پرهیز می‌کنند؛ ارتباط از interface یا contract انجام می‌شود.
7. B2C-specific UI behavior در Core قرار نمی‌گیرد؛ وجود ماژول cart یا web controller در منبع قدیمی به‌تنهایی دلیل مالکیت Core نیست.
8. ماژول cart فعلی و collection وبی web_carts در Core منبع legacy هستند؛ مالکیت هدف cart به B2C منتقل می‌شود. Core همچنان قیمت/موجودی و شرایط سفارش را سمت سرور اعتبارسنجی می‌کند و سفارش رسمی بازار را ثبت می‌کند.
9. Core می‌تواند projection عرضه کسب‌وکار را برای بازار نگهداری کند، اما منبع قیمت/موجودی tenant-local در Business باقی می‌ماند.
10. هیچ workflow مالی Business یا Trade در Core بازسازی نمی‌شود.
11. Business برای هر سفارش هم businessOrderCode محلی خود را حفظ می‌کند و هم orderCode یکتای دهات را از Core دریافت می‌کند.
12. تمام ردیف‌های سفارش در order_items به‌صورت سند مستقل و با orderCode متصل می‌شوند؛ orderCode شناسه تجاری بین‌سرویسی است و _id صرفاً شناسه داخلی MongoDB.
13. وضعیت جاری و event history در orderMeta است؛ Wallet document/transaction با referenceType=marketplace_order و referenceId=orderCode به سفارش وصل می‌شود.

## مرزهای باز برای ADR

- قرارداد نهایی cart API در B2C و مرز آن با Core checkout validation
- مالکیت و snapshot نشانی‌های تحویل مشتری
- مرز Offer/Marketplace Listing در برابر Business Product
- مرز Visitor Tracking خام و Analytics تجمیعی
- سیاست سرویس پرداخت و تسویه پلتفرمی در برابر دفتر کل Business

تا زمان تصویب ADR، انتقال این موارد باید متوقف یا با adapter موقت و قرارداد صریح انجام شود.
