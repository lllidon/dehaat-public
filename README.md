# Dehaat Core

هسته مرکزی پلتفرم دهات؛ Modular Monolith برای هویت مرکزی، سازمان و عضویت، capabilityهای پلتفرمی، کاتالوگ مرجع و سرویس‌های مشترک.

## اصول معماری فعال

1. **استقلال سامانه‌ها:** Website، Business، Service و پنل‌ها فقط از APIهای قراردادی ارتباط می‌گیرند؛ دسترسی مستقیم به دیتابیس یا import کد داخلی یکدیگر ممنوع است.
2. **Core ماژولار:** مرز مالکیت هر دامنه روشن است و استخراج سرویس مستقل فقط با ADR انجام می‌شود.
3. **هویت یکپارچه:** Core مرجع حساب اعضا و مجوزهای پلتفرمی است؛ ورود اعضا با کد یک‌بارمصرف و PKCE انجام می‌شود و هر برنامه audience مستقل دارد.
4. **Business مستقل:** فروش، انبار، فاکتور و حسابداری محلی Business بدون اتصال Core کار می‌کنند.
5. **مالکیت داده:** Core مالک هویت، سازمان، مجوزهای پلتفرمی و داده‌های مرجع است؛ Business مالک داده عملیاتی کسب‌وکار؛ Service مالک داده عملیاتی خدمات.

## ساختار کد فعلی

~~~text
src/
  platform/
    configuration/
    database/
    http/
  core/
    identity/          # panel IAM, member identity, PKCE token exchange and capability grants
    customer/          # panel customer administration
    organization/      # member organizations, membership and tenant resolution
    catalog/           # canonical catalog administration
    geography/         # province/city persistence and seed
    audit/             # audit persistence schema
    visitor-tracking/  # visitor session/event persistence
    directory/         # public directory persistence
    orders/             # canonical platform order records; channel activation governed separately
    logistics/          # dispatch, trips and delivery confirmation
    analytics/          # sales facts and read models
    wallet/             # multi-currency wallet and financial journal
    producer/           # producer profile, review and product capabilities
    health/             # liveness/readiness
~~~

## سامانه‌های متصل

- dehaat-website: ویترین عمومی و ورودی ثبت‌نام/ورود مشتری؛ مصرف API عمومی و customer-auth مجاز.
- dehaat-business: نرم‌افزار مستقل؛ در حالت connected از هویت/سازمان/کاتالوگ Core استفاده می‌کند.
- dehaat-service: سامانه ارائه‌دهندگان خدمات؛ متصل به هویت مرکزی و عضویت.
- dehaat-business-panel: رابط Business.
- dehaat-core-panel: مدیریت مرکزی.
- dehaat-trade و trade-panel: مناقصات و تأمین مواد اولیه در آینده؛ فعلاً deferred.

فروشگاه B2C، سبد خرید و checkout مصرف‌کننده در این مرحله فعال نیستند. مشتری می‌تواند یک درخواست ارتقای حساب ثبت کند؛ تأیید مدیریت کل در Core سازمان و نقش پایه فضای کاری دهات را فعال می‌کند. نقش‌های تخصصی همچنان scope-based هستند.

## مسیرهای واقعی API

- /api/panel/*: عملیات مدیریتی با JWT و مجوزهای پنل.
- /api/customer/auth/*: ثبت‌نام آزاد مشتری، درخواست/تأیید OTP، ورود با رمز یا OTP، دریافت پروفایل و خروج.
- /api/customer/account-upgrade: ثبت و پیگیری درخواست واحد ارتقای حساب با هویت مشتق‌شده از نشست HttpOnly.
- /api/panel/account-upgrade-requests: صف بررسی مدیریت کل و تأیید/رد درخواست ارتقای حساب.
- /api/integration/*: ارتباط server-to-server.
- /api/health/*: liveness و readiness.

ورود مدیران پنل از JWT مدیریتی جداست. اعضای عادی از /api/identity/member/login و /api/identity/token استفاده می‌کنند؛ کدها یک‌بارمصرف، کوتاه‌عمر و مقید به PKCE S256 هستند. این پیاده‌سازی فعلاً authorization-code exchange داخلی است و هنوز OIDC discovery، id_token، refresh token یا صفحه ورود میزبانی‌شده ندارد.

## وضعیت ماژول‌ها

- Identity / IAM: ورود پنل، حساب اعضا، تبادل کد PKCE، introspection و capability grants پیاده‌سازی پایه دارند. Account Upgrade در Organization Module درخواست واحد مشتری، بررسی مدیریت و تخصیص نقش/مجوز پایه فضای کاری را اضافه می‌کند.
- Organization: ایجاد سازمان توسط عضو، عضویت و ارسال برای بررسی، فهرست سازمان‌های عضو و resolve Tenant برای Business متصل اضافه شده‌اند.
- Producer: پروفایل تولیدکننده، محل‌های تولید، ظرفیت، گواهی‌ها و صف بررسی اضافه شده است؛ مجوز ایجاد محصول جداگانه با capability catalog.product.create کنترل می‌شود.
- Orders / Logistics / Wallet / Analytics: نسخه‌های اولیه پلتفرمی موجودند؛ استفاده کانالی باید با contract و فعال‌سازی صریح انجام شود.
- Audit، Visitor Tracking، Directory و Geography: بخش‌هایی از persistence/seed موجودند؛ سرویس‌ها و APIهای عملیاتی نیازمند تکمیل‌اند.

OTP فعلی فقط برای توسعه محلی است: کد پیش‌فرض 123456 و autofill قابل تنظیم‌اند. کد به‌صورت hash و با زمان انقضا، سقف تلاش و cooldown ذخیره می‌شود. در NODE_ENV=production حالت آزمایشی عمداً غیرفعال است؛ پیش از انتشار عمومی باید درگاه پیامکی واقعی به محل ارسال OTP متصل شود.

## قواعد حیاتی

- Business در حالت standalone باید بدون دسترس‌پذیری Core کار کند.
- Service از Core Identity استفاده می‌کند اما داده عملیاتی خودش را مالک است.
- نقش خدماتی به‌تنهایی مجوز محصول ایجاد نمی‌کند.
- capabilityها به سازمان، scope و بازه اعتبار متصل‌اند.
- هیچ فرانت‌اندی به MongoDB Core متصل نمی‌شود.
- MongoDB standalone برای مسیر پایه پشتیبانی می‌شود؛ Replica Set اختیاری است.
- وجود schema یا نام ماژول به معنی تکمیل API نیست.



## پورت‌های استاندارد توسعه محلی

| سامانه | پورت |
|---|---:|
| Dehaat Core API | 6030 |
| Dehaat Core Panel | 6035 |
| Dehaat Website | 3000 |
| Dehaat Business API | 4030 |
| Dehaat Business Panel | 4035 |
| Dehaat Service API | 5030 |
| Dehaat Service Panel | 5035 |

Core API در پورت 6030 و با پیشوند `/api` اجرا می‌شود. در توسعه محلی، `CORS_ORIGINS` باید origin وب‌سایت (3000) و در صورت اجرای مستقیم پنل‌ها originهای 6035، 4035 و 5035 را مجاز کند. آدرس‌های callback در `CORE_OIDC_CLIENTS` باید دقیقاً با `VITE_CORE_OIDC_REDIRECT_URI` پنل مربوط یکسان باشند. آدرس داخلی provisioning کسب‌وکار به Business API روی پورت 4030 و اتصال بررسی سرویس‌دهنده به Service API روی پورت 5030 اشاره می‌کند.


## کلیدهای تستی و JWT در توسعه محلی

برای جلوگیری از ناهماهنگی کلیدها، سه کلید Integration آزمایشی بر اساس پورت مقصد ساخته می‌شوند. مقدار پایه فقط برای محیط development/test است و پسوند پورت به آن اضافه می‌شود:

- Core API مقصد 6030: مقدار CORE_INTEGRATION_API_KEY؛ در Core، Business و Service یکسان است.
- Business API مقصد 4030: مقدار CORE_PROVISIONING_TOKEN؛ در Core و Business یکسان است.
- Service API مقصد 5030: مقدار SERVICE_INTEGRATION_API_KEY؛ در Core، Business و Service یکسان است.

JWT_SECRET برای JWT پنل Core و MEMBER_ACCESS_TOKEN_SECRET برای توکن اعضا دو مقدار تستی مستقل دارند. در development/test، اگر مقدارشان خالی باشد validator مقدار محلی را اعمال می‌کند.

**هشدار:** این مقادیر عمومی و فقط برای توسعه محلی هستند. در NODE_ENV=production استفاده از هر مقدار تستی رد می‌شود و باید همه کلیدهای Integration و JWT با secret تصادفی مستقل و امن جایگزین شوند. هیچ کلید سمت سروری را در متغیرهای VITE_* یا کد مرورگر قرار ندهید.
