# مدل دسترسی پنل Business

## اصل امنیت

مجوز نهایی در Backend اعمال می‌شود. پنل permissionهای موثر actor را از `GET /api/auth/me` دریافت می‌کند و صرفاً برای نمایش منو، route guard و کنترل affordance استفاده می‌کند. مخفی‌کردن دکمه جایگزین guard سمت سرور نیست.

## Permission catalog فعلی

| حوزه | Permission key |
|---|---|
| داشبورد | `dashboard.read` |
| مشتریان | `customers.read`, `customers.write` |
| کاتالوگ | `catalog.read`, `products.read`, `catalog.write` |
| قیمت | `pricing.read`, `pricing.manage` |
| فروش | `carts.manage`, `invoices.read`, `invoices.create`, `invoices.issue`, `payments.create` |
| انبار | `warehouses.read`, `warehouses.manage`, `inventory.read`, `inventory.write` |
| حسابداری | `accounting.read`, `accounting.write`, `reports.read` |
| تدارکات | `procurement.manage`, `suppliers.read`, `suppliers.write` |
| مدیریت | `users.manage`, `roles.manage`, `settings.manage` |

منبع قطعی: `apps/api/src/modules/auth/access.ts` در مخزن Business.

## نقش‌های سیستمی فعلی

- owner
- management
- sales
- inventory
- finance
- procurement
- cashier

مجوزهای هر نقش از API خوانده می‌شوند؛ پنل نباید دسترسی‌ها را فقط بر اساس نام نقش حدس بزند.

## راهنمای نمایش

- صفحه‌ای که read permission ندارد نباید در navigation نمایش داده شود و route آن باید به صفحه عدم دسترسی برود.
- عملیات نوشتن مستقل از read permission کنترل شود.
- `catalog.write` برای mutationهای کاتالوگ و `pricing.manage` برای مدیریت قیمت اعمال شود.
- `warehouses.manage` از `inventory.write` مستقل است.
- نقش‌های سفارشی از `GET /roles` با permission list پشتیبانی می‌شوند.
- owner را نمی‌توان از فرم ساخت کاربر معمولی ایجاد یا به کاربر دیگر اعطا کرد.
- تغییر نقش و permission باید پس از موفقیت، داده actor/roles را refresh کند.
