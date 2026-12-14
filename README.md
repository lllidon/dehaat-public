# Dehaat Business Panel

رابط کاربری نرم‌افزار مدیریت و حسابداری کسب‌وکارهای دهات؛ متصل به Dehaat Business API.

Business Panel برای فروشگاه‌ها، بنکداران، عمده‌فروشان، تولیدکنندگان و سایر کسب‌وکارهاست. این پنل فروشگاه مشتری نهایی یا پنل مدیریت سرویس‌دهندگان نیست.

## ورود و تجربه عضو

- در حالت Core-connected، کاربر با هویت مرکزی دهات وارد می‌شود و می‌تواند بدون ثبت‌نام مجدد به Service Workspace برود.
- هر برنامه نشست و مجوز audience-specific خودش را دارد؛ SSO به معنی اشتراک مستقیم token یا permission بین برنامه‌ها نیست.
- یک شخص می‌تواند هم‌زمان عضو یک کسب‌وکار و ارائه‌دهنده خدمت باشد.
- ماژول‌ها بر اساس capabilityهای موثر و عضویت فعال نمایش داده می‌شوند.
- در حالت Business standalone، ورود محلی Business حفظ می‌شود و عملیات حسابداری/فروش مستقل است.

## قابلیت‌ها

- داشبورد و مشتریان
- کاتالوگ، محصولات، قیمت‌ها، ویژگی‌ها و واحدها
- فروش، سبد خرید، فاکتور و دریافت وجه
- تدارکات و فاکتور خرید
- انبار، موقعیت جغرافیایی، رسید، اصلاح و انتقال موجودی
- سفارش‌های پلتفرمی در محدوده قرارداد فعال
- حسابداری و گزارش‌های read-only
- کاربران، نقش‌های سیستمی و سفارشی
- تنظیمات پروفایل، تغییر رمز و تم روشن/تیره
- ماژول عرضه محصول فقط برای اعضای دارای مجوز مربوط

## مرزهای امنیت

- پنل فقط Business API را فراخوانی می‌کند.
- Core API و service token هرگز در bundle مرورگر قرار نمی‌گیرند.
- permissionهای UI فقط navigation و affordance را کنترل می‌کنند؛ Backend مرجع نهایی است.
- داشتن نقش service_provider یا driver به‌تنهایی مجوز افزودن محصول نیست.
- در حالت متصل، capability افزودن محصول و انتشار عرضه باید از API معتبر دریافت و سمت سرور بررسی شود.

## مستندات

- docs/architecture/knowledge-graph.md
- docs/architecture/boundaries.md
- docs/architecture/permissions.md
- docs/architecture/member-access.md
- docs/adr/README.md


## مسیر یکپارچه در وب‌سایت دهات

- برنامه با Vite base برابر /workspace/business/ ساخته می‌شود.
- مسیر عمومی ورود از وب‌سایت دهات /workspace/business است؛ وب‌سایت درخواست‌ها را server-side به این برنامه rewrite می‌کند.
- آدرس بازگشت PKCE ابتدا از `VITE_CORE_OIDC_REDIRECT_URI` خوانده می‌شود؛ اگر تنظیم نشده باشد، از origin فعلی پنل و base path ساخته می‌شود.
- برای ورود از طریق وب‌سایت، callback برابر `http://localhost:3000/workspace/business/sso/callback` و برای ورود مستقیم به پنل روی پورت 4035، برابر `http://localhost:4035/workspace/business/sso/callback` تنظیم شود.
- ورود مرکزی از `VITE_CORE_MEMBER_LOGIN_URL` وب‌سایت عبور می‌کند؛ در هر دو حالت می‌تواند `http://localhost:3000/member-login` باشد. توکن هویت مرکزی در URL یا localStorage مشترک ذخیره نمی‌شود.
- مقدار `VITE_CORE_OIDC_REDIRECT_URI` باید دقیقاً در `CORE_OIDC_CLIENTS` هسته ثبت شده باشد.
- آدرس پنل مستقل نباید در رابط مشتری نمایش داده شود.



## پورت‌های استاندارد توسعه محلی

| سامانه | پورت |
|---|---:|
| Core API / Panel | 6030 / 6035 |
| Website | 3000 |
| Business API | 4030 |
| Business Panel (این مخزن) | 4035 |
| Service API / Panel | 5030 / 5035 |

پنل با `VITE_PORT=4035` اجرا می‌شود؛ API کسب‌وکار روی 4030 و API هویت مرکزی روی 6030 است. callback به origin فعلی پنل وابسته است: وب‌سایت `localhost:3000` یا اجرای مستقیم `localhost:4035`. هر دو redirect URI باید در `CORE_OIDC_CLIENTS` هسته مجاز باشند.
