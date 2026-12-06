# Business Migration Map

## منابع بررسی‌شده

- sarichain-back-business: NestJS modules و docs/ARCHITECTURE.md، business-roles-and-provisioning.md
- sarichain-panel-business: React/Vite، صفحات Dashboard، Customers، Inventory، Invoices، Accounting، Products، Settings و Users

## نگاشت Backend

| ماژول منبع | مقصد |
|---|---|
| auth, roles, users | Business API |
| tenancy | Business API؛ با Core Tenant Resolve |
| core-integration | Business API adapter به Core |
| business-profile, branches | Business API |
| customers, suppliers | Business API |
| catalog, units | Business API |
| warehouses, inventory | Business API |
| sales, procurement | Business API |
| accounting | Business API |
| audit | Business API |
| reports, settings, integrations | Business API پس از تکمیل |

ماژول‌هایی که در README منبع به‌عنوان رزرو/ناتمام ذکر شده‌اند، نباید به‌عنوان قابلیت کامل منتقل یا تبلیغ شوند.

## نگاشت Frontend

| صفحه منبع | مقصد |
|---|---|
| DashboardPage | apps/panel |
| CustomersPage | apps/panel |
| ProductsPage | apps/panel |
| InventoryPage | apps/panel |
| InvoicesPage | apps/panel |
| AccountingPage | apps/panel |
| UsersPage | apps/panel |
| SettingsPage | apps/panel |
| LoginPage | apps/panel با Core/Business auth contract |

## قواعد مهاجرت

- API و UI در مخزن می‌توانند جداگانه build/deploy شوند.
- UI فقط Business API را فراخوانی می‌کند.
- Core integration فقط server-to-server است.
- دیتابیس tenant و secrets در مخزن یا bundle قرار نمی‌گیرند.
- قبل از انتقال، migration scripts و indexها با data compatibility بررسی شوند.
- endpoint path و contract Core از کد واقعی استخراج شوند؛ اسناد legacy درباره prefix /api یکدست نیستند.
- حفظ standalone MongoDB و پروتکل pending/applied برای workflow چندمرحله‌ای الزامی است.
