# Dehaat Business Panel

پنل مستقل مدیریت و عملیات کسب‌وکارهای دهات؛ ساخته‌شده با React و Vite و متصل به Business API.

## مستندات

- [نیازمندی‌های محصول](docs/requirements/business-panel-requirements.md)
- [راهنمای توسعه و اجرا](docs/development/implementation-guide.md)
- [گراف دانش](docs/architecture/knowledge-graph.md)
- [مرزهای معماری](docs/architecture/boundaries.md)
- [مدل نقش‌ها و دسترسی‌ها](docs/architecture/permissions.md)
- [قرارداد Business API](docs/api/integration-contract.md)
- [نقشه مهاجرت](docs/architecture/migration-plan.md)

## پیش‌نیاز

- Node.js 22+
- npm
- Business API فعال از مخزن [dehaat-business](https://github.com/lllidon/dehaat-business)

## اجرای محلی

```bash
npm install
cp .env.example .env
npm run dev
```

پنل به‌صورت پیش‌فرض روی `http://localhost:3002` اجرا می‌شود.

## Environment

```env
VITE_PORT=3002
VITE_API_URL=http://localhost:3101/api
```

در Business API، origin پنل باید در `CORS_ORIGINS` مجاز شده باشد؛ برای اجرای محلی:
`http://localhost:3002`.

هیچ secret، JWT secret، password، Core service token یا اطلاعات اتصال MongoDB را در متغیرهای `VITE_*` قرار ندهید؛ این متغیرها در bundle مرورگر قابل مشاهده‌اند.

## اسکریپت‌ها

```bash
npm run dev
npm run build
npm run preview
```

## قابلیت‌ها

- ورود کسب‌وکار و نشست امن با refresh token چرخشی
- داشبورد و مشتریان
- کاتالوگ، محصولات، قیمت‌ها، ویژگی‌ها و واحدها
- فروش، سبد خرید، فاکتور و دریافت وجه
- تدارکات و فاکتور خرید
- انبار، موقعیت جغرافیایی، رسید، اصلاح و انتقال موجودی
- سفارش‌های بازارگاه در محدوده قرارداد Business API
- حسابداری و گزارش‌های read-only
- کاربران، نقش‌های سیستمی و نقش‌های سفارشی
- تنظیمات پروفایل، تغییر رمز و تم روشن/تیره

پنل فقط از Business API استفاده می‌کند. کنترل نهایی مجوز، اعتبارسنجی، محاسبات مالی و عملیات Tenant در Backend انجام می‌شود.
