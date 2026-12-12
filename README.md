# Dehaat Core

هسته مرکزی پلتفرم دهات؛ یک Modular Monolith برای قابلیت‌های مشترک، مرجع داده‌های مرکزی و قراردادهای بین سرویس‌ها.

## اصول معماری

1. **استقلال کانال‌ها:** B2C، Business، Trade و پنل‌ها فقط از APIهای قراردادی استفاده می‌کنند؛ دسترسی مستقیم به دیتابیس یا import کد داخلی یکدیگر ممنوع است.
2. **Core ماژولار:** مرز مالکیت هر دامنه مشخص است و ماژول‌ها باید قابلیت استخراج مستقل در آینده را حفظ کنند.
3. **مالکیت داده:** Core مالک داده‌های پلتفرمی و سفارش بازار مرکزی است؛ B2C مالک سبد خرید، Business مالک موجودی/قیمت/فاکتور و دفتر کل خصوصی خود، و Trade مالک فرصت‌ها و کمیسیون‌های تجاری خودش است.
4. **توسعه افزایشی:** وجود schema یا نام ماژول به معنی تکمیل API نیست. وضعیت عملیاتی هر دامنه در اسناد معماری مشخص می‌شود.

## ساختار کد فعلی

~~~text
src/
  platform/
    configuration/
    database/
    http/
  core/
    identity/          # panel identity, IAM and role requests
    customer/          # customer profile and panel address administration
    organization/      # organization applications and review
    catalog/           # canonical catalog administration
    geography/         # province/city persistence and seed
    audit/             # audit persistence schema
    visitor-tracking/  # visitor session/event persistence
    directory/         # public directory persistence
    orders/             # canonical marketplace order, items and orderMeta
    logistics/          # dispatch, trips and delivery confirmation
    analytics/          # sales facts and read models
    wallet/             # multi-currency wallet and financial journal
    health/             # liveness/readiness
~~~

## مسیرهای واقعی API

- /api/panel/*: عملیات مدیریتی با JWT و مجوزهای پنل.
- /api/integration/*: ارتباط server-to-server؛ در نسخه فعلی با CORE_INTEGRATION_API_KEY مشترک.
- /api/health/*: liveness و readiness.
- /: landing page.

گروه‌های /api/web/* و /api/internal/* در معماری هدف مطرح هستند، اما controller متناظر آن‌ها در نسخه فعلی Core ثبت نشده است. سبد خرید مصرف‌کننده و دفترچه نشانی‌های تحویل متعلق به dehaat-b2c است.

## وضعیت ماژول‌ها

- **Identity / IAM:** ورود پنل و مدیریت اولیه کاربران/مجوزها؛ effective RBAC/ABAC و service principalها نیازمند تکمیل‌اند.
- **Customer:** CRUD پنلی، بایگانی نرم و مدیریت آدرس.
- **Organization:** درخواست و بررسی ارتقای حساب؛ چرخه Tenant Registry و resolve API هنوز تکمیل نشده است.
- **Catalog:** مدیریت پنلی دسته‌بندی، برند، محصول، واحد و ویژگی‌ها؛ API عمومی و trusted read/sync نیازمند تکمیل است.
- **Marketplace Orders:** نسخه اول ثبت سفارش مرکزی، شماره‌گذاری شمسی ماهانه، سفارش مستقل برای هر فروشنده و checkoutGroupId برای سبد چندفروشنده، اتصال شماره محلی Business، جداسازی اقلام، snapshot پرداخت/تحویل، پیشرفت ردیف‌ها، وضعیت‌ها و تاریخچه رویدادها، و ردیابی اسناد و تراکنش‌های Wallet؛ اتصال کامل سه سامانه و تسویه خودکار هنوز نیازمند توسعه است.
- **Logistics:** نسخه اول درخواست حمل، ناوگان، تجمیع، تخصیص کرایه و تأیید تحویل.
- **Analytics:** ورود رویداد فروش و گزارش‌های مدیریتی نسخه اول.
- **Wallet & Finance:** کیف پول چندواحدی، دفتر کل دوطرفه، اسناد مالی، انتقال، رزرو، برداشت و تطبیق مالی.
- **Audit، Visitor Tracking، Directory و Geography:** فعلاً persistence/seed؛ سرویس‌ها و APIهای عملیاتی آن‌ها نیازمند تکمیل‌اند.
- **Inspection:** هنوز ماژول عملیاتی ندارد.

## مستندات معماری

- مدل داده: docs/architecture/database-model-v1.md
- مرزهای مالکیت دامنه: docs/architecture/boundaries.md
- گراف دانش: docs/architecture/knowledge-graph.md
- تحلیل شکاف و نقشه تکمیل هسته: docs/architecture/core-gap-analysis-v1.md
- سفارشات بازار مرکزی: docs/architecture/marketplace-orders-v1.md
- مسیرهای API: docs/architecture/api-routing.md
- کیف پول و امور مالی: docs/architecture/wallet-finance-v1.md
- لجستیک: docs/architecture/logistics-v1.md
- تحلیل فروش: docs/architecture/sales-analytics-v1.md

## راه‌اندازی محلی

پیش‌نیازها:
- Node.js 22+
- MongoDB 8+ (standalone برای شروع کافی است)

مراحل:
1. npm install
2. cp .env.example .env
3. در .env یک JWT_SECRET تصادفی با حداقل ۳۲ بایت قرار دهید.
4. در صورت نیاز برای اولین راه‌اندازی، BOOTSTRAP_ADMIN_EMAIL و BOOTSTRAP_ADMIN_PASSWORD را تنظیم کنید.
5. docker compose up -d mongodb
6. npm run seed:geography
7. npm run seed:core
8. npm run start:dev

API به‌صورت پیش‌فرض روی پورت 3124 اجرا می‌شود. در صورت نیاز می‌توان PORT را در env تغییر داد. برای محیط production، CORE_INTEGRATION_API_KEY باید یک مقدار تصادفی حداقل ۳۲ بایتی باشد و فقط در سرورهای مورد اعتماد نگهداری شود. این کلید در نسخه فعلی بین integration callerها مشترک است؛ استفاده گسترده production به service principal و مجوز مستقل هر سرویس نیاز دارد.

Swagger UI: http://localhost:3124/api/docs

## تست و Build

- npm test
- npm run typecheck
- npm run build
- npm run smoke
