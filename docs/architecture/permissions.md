# مدل دسترسی پنل Business

## اصل

Business API مرجع نهایی مجوز است. پنل permissionهای موثر را برای navigation، route guard و کنترل affordance مصرف می‌کند؛ مخفی‌کردن دکمه جایگزین guard سمت سرور نیست.

## دو لایه دسترسی

### مجوزهای داخلی Business
- dashboard.read
- customers.read / customers.write
- catalog.read / catalog.write
- products.read
- pricing.read / pricing.manage
- carts.manage
- invoices.read / invoices.create / invoices.issue
- payments.create
- warehouses.read / warehouses.manage
- inventory.read / inventory.write
- accounting.read / accounting.write
- procurement.manage
- suppliers.read / suppliers.write
- users.manage / roles.manage / settings.manage

منبع قطعی permissionهای فعلی، access catalog در Business API است.

### Capabilityهای پلتفرمی در حالت اتصال
نمونه‌های پیشنهادی:
- catalog.product.propose: پیشنهاد محصول مرجع به Core.
- marketplace.offer.publish: انتشار عرضه در کانال پلتفرمی، در صورت فعال بودن.
- service.workspace.access: ورود به Service Workspace.
- service.assignment.accept: پذیرش مأموریت خدمت در scope مجاز.

این capabilityها تا زمان انتشار قرارداد و پیاده‌سازی در Core نباید به‌عنوان permission موجود فرض شوند.

## قواعد نمایش

- صفحه و عملیات فقط با permission مربوط نمایش داده شوند.
- capabilityهای Core و permissionهای محلی Business از هم تفکیک شوند.
- داشتن service.workspace.access فقط ورود به Service را مجاز می‌کند و مجوز محصول نمی‌دهد.
- داشتن catalog.write محصول محلی Business را مجاز می‌کند؛ انتشار عرضه پلتفرمی نیازمند مجوز جداست.
- سازمان/عضویت فعال و scope باید در هر درخواست سمت سرور بررسی شود.
- نقش owner از فرم ساخت کاربر عادی قابل اعطا نیست.
