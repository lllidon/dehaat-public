# نقشه بازنویسی از sarichain-panel-business

## منبع و مقصد

- Source: `lllidon/sarichain-panel-business`
- Target: `lllidon/dehaat-business-panel`
- Backend contract: `lllidon/dehaat-business`

هدف انتقال کورکورانه کد نیست؛ ساختار، اجزای UI و workflowهای معتبر حفظ می‌شوند و قرارداد API و امنیت با نسخه فعلی Backend تطبیق داده می‌شود.

## قابلیت‌های قابل حفظ و بازنویسی

| Source | مقصد | تغییر الزامی |
|---|---|---|
| AuthContext / LoginPage | features/auth | بررسی businessCode، core-session، token rotation و me |
| AppShell / Sidebar / Topbar | app shell | permission-based navigation، theme، mobile drawer |
| DashboardPage | dashboard | عدم نمایش KPI کل بر اساس sample محدود |
| CustomersPage | customers | تطبیق CustomerDto و pagination |
| ProductsPage | catalog | tier price array و attribute array |
| WarehouseLocationPicker | inventory | حفظ Leaflet و الزام مختصات دقیق |
| InventoryPage | inventory | idempotency و endpoint contract |
| InvoicesPage | sales/procurement | cart conversion و header idempotency |
| AccountingPage | accounting | فقط endpointهای read-only موجود |
| UsersPage | users/roles | role list از API، password min 12، owner protection |
| SettingsPage | settings | storeCode و change-password |
| shared table/modal/form | shared UI | accessibility، error/loading/empty states |
| CSS files | styles | tokenized design، responsive, RTL, theme |

## گام‌های اجرایی

### مرحله A — مستندات و قرارداد (انجام شد)
- نیازمندی‌ها و خارج از محدوده.
- راهنمای اجرا و توسعه.
- گراف دانش و مرزهای مالکیت.
- فهرست permissionها و API contract.

### مرحله B — Bootstrap مخزن — وضعیت: تکمیل
- package.json، Vite config، HTML RTL، env example.
- React Router، AuthProvider و API client مهاجرت داده شدند.
- CI build روی Node 22 فعال شد.
- design tokens و AppShell از نسخه آماده منتقل شدند؛ تم روشن/تیره با localStorage افزوده شد.

### مرحله C — ماژول‌های پایه — وضعیت: پیاده‌سازی UI
- ورود با حساب داخلی و Core session، businessCode اختیاری و نشست refreshable.
- داشبورد با برچسب‌گذاری محدودیت داده‌های صفحه‌ای.
- مشتریان و کاتالوگ؛ ویرایش دسته، برند، واحد و ویژگی.
- انبار، نقشه و عملیات موجودی از نسخه آماده منتقل شدند؛ آزمون زنده با Tenant واقعی همچنان لازم است.

### مرحله D — ماژول‌های مالی و عملیاتی <badge>پیاده‌سازی UI</badge>
- فروش، سبد و فاکتور با Idempotency-Key.
- خرید و دریافت انبار.
- سفارش‌های بازارگاه در حد endpoint موجود.
- حسابداری read-only.

### مرحله E — مدیریت و تکمیل — وضعیت: پیاده‌سازی اولیه
- کاربران با نقش‌های خوانده‌شده از API و نقش‌های سفارشی با permission matrix.
- تنظیمات پروفایل (برای users.manage)، تغییر رمز و تم.
- permission guards و جدول‌های صفحه‌بندی‌شده در UI.
- CI build فعال و موفق؛ آزمون‌های end-to-end با Tenant واقعی و بازبینی کامل موبایل/دسترس‌پذیری در گام اعتبارسنجی نهایی باقی است.

## ریسک‌های مهاجرت که باید رفع شوند

1. **قیمت محصول:** نسخه آماده از فیلدهای retailPriceMinor/wholesalePriceMinor استفاده می‌کند؛ Backend فعلی آرایه prices می‌خواهد.
2. **ویژگی محصول:** UI قبلی object map می‌سازد؛ Backend فعلی آرایه code/value می‌خواهد.
3. **ورود مرکزی:** Core session می‌تواند businessCode اختیاری داشته باشد؛ رفتار انتخاب کسب‌وکار باید با پاسخ واقعی تطبیق یابد.
4. **نقش‌ها:** role labelهای ثابت در پنل قبلی کافی نیست؛ custom role و permission list از API دریافت شود.
5. **انبار:** نقطه جغرافیایی در UI الزامی است؛ GeoJSON ترتیب longitude/latitude دارد.
6. **KPI:** فهرست‌های صفحه‌بندی‌شده منبع آمار کامل نیستند.
7. **تأمین‌کنندگان/شعب:** API CRUD مستقل در OpenAPI فعلی نیست؛ UI ساختگی حذف شود.
8. **سفارش بازارگاه:** Business فقط accepted/preparing/ready را مدیریت می‌کند؛ تحویل نهایی و تسویه در حوزه سرویس‌های پلتفرم است.
9. **حسابداری:** فهرست و گزارش read-only؛ سند دستی یا ویرایش سند نباید نمایش داده شود.

## Definition of Done

- تمام endpointها و payloadها با OpenAPI فعلی سازگار باشند.
- هیچ مسیر یا دکمه بی‌عمل باقی نماند.
- هیچ mock data در production وجود نداشته باشد.
- route guard و action permission پیاده باشد.
- خطا و loading و empty state برای هر feature.
- build و CI موفق.
- اجرای موبایل و دسکتاپ بررسی شود.
- README و گراف دانش بعد از تغییرات معماری به‌روز باشند.

## وضعیت آخرین پیاده‌سازی

کد پنل از مخزن منبع به مخزن مستقل منتقل و با قرارداد فعلی Business API تطبیق داده شده است. Build خودکار GitHub Actions برای Commitهای اصلی اجرا می‌شود. سبز بودن build به معنی تکمیل آزمون‌های زنده ورود، permission و عملیات مالی در محیط واقعی نیست؛ این آزمون‌ها باید با Tenant آزمایشی انجام شوند.
