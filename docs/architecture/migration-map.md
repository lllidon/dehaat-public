# Core Panel Migration Map

## منابع بررسی‌شده

- dehaat-core-panel روی main: مستندات معماری؛ در حال حاضر سورس اپلیکیشن و package.json ندارد.
- sarichain-panel روی main: React 19 + TypeScript + Vite؛ منبع مهاجرت انتخابی UI، نه backend contract.
- dehaat-core روی main: NestJS، Swagger/OpenAPI و endpointهای واقعی Panel و Integration.

## نگاشت و طبقه‌بندی

| Feature منبع | مقصد احتمالی | تصمیم |
|---|---|---|
| auth | Core Panel | انتقال UI؛ بازنویسی API به /api/panel/auth/login و session مطابق Core |
| catalog | Core Panel | مدیریت کاتالوگ مرجع از /api/panel/catalog/* |
| members | Core Panel | تفکیک کاربران پنل از مشتریان و اعضای دارای نقش؛ APIهای Users/IAM/Customers |
| organization | Core Panel | مدیریت درخواست و review از Organization Review API |
| directory | Core Panel | فعلاً صفحه عملیاتی منتقل نشود؛ API پنلی Core موجود نیست |
| inspections | Core Panel در آینده | API و ماژول عملیاتی Core موجود نیست |
| locations | Core Panel در آینده | Geography فعلاً API خواندن پنلی ندارد |
| transport | Core Panel | فقط عملیات و policyهای مرکزی از Logistics API؛ داده‌های مالکیت سایر کانال‌ها از طریق API |
| tracking | Core Panel در آینده | Visitor Tracking فعلاً persistence-only است؛ API/ingestion و policy حریم خصوصی تکمیل شود |
| financial | تفکیک‌شده | Wallet & Finance پلتفرم از Core؛ دفتر کل و حسابداری داخلی Business منتقل نشود |
| inventory | خارج از Core Panel | موجودی محصول/انبار Tenant متعلق به Business است؛ فقط نمای پلتفرمی مجاز در صورت API |
| home-slides | Website/B2C | انتقال به owner محتوای واقعی |
| weekly-baskets | B2C/Business | workflow کانال؛ در پنل مرکزی ساخته نشود مگر API و مالکیت مشخص شود |
| pilot | نیازمند بررسی | مالکیت بر اساس workflow واقعی |
| orders | Core Panel | صفحه سفارش‌های بازارگاه از Marketplace Orders API؛ نه سفارش/فاکتور داخلی Business |
| API Explorer | Core Panel، قابلیت جدید | مصرف OpenAPI زنده Core؛ گروه‌های Integration فقط مستندات و بدون اجرای مرورگری |

## تفاوت قراردادهای قدیمی و Core

endpointهای legacy را نباید بدون بررسی reuse کرد. نمونه: ورود قدیمی /api/auth/login است، در حالی که Core از POST /api/panel/auth/login استفاده می‌کند. مسیرهای catalog و users نیز در Core تحت /api/panel/* و با access token/permissionهای جدید قرار دارند. API client و typeها باید از قرارداد OpenAPI/Core بازسازی شوند.

## قانون مهاجرت

Feature folderهای legacy الزاماً معادل bounded context نیستند. هیچ feature به صورت کورکورانه منتقل نمی‌شود. ابتدا endpointهای مصرفی و owner داده مشخص، سپس UI به API جدید متصل می‌شود. در صورت نبود endpoint واقعی، وضعیت در نقشه به‌عنوان gap ثبت می‌شود و mock data در production نمایش داده نمی‌شود.
