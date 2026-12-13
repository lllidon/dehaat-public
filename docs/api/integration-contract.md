# قرارداد یکپارچگی پنل با Business API

## Base URL

Development:
`http://localhost:3101/api`

Swagger:
`http://localhost:3101/docs`

OpenAPI:
`http://localhost:3101/docs/openapi.json`

مرجع نهایی schema و operationها مخزن `lllidon/dehaat-business` است. این سند خلاصه قرارداد در زمان بازنویسی پنل است و در صورت اختلاف، OpenAPI و DTOهای Backend اولویت دارند.

## Authentication

| Method | Path | Auth | کاربرد |
|---|---|---|---|
| POST | `/auth/business-lookup` | Public | resolve کسب‌وکار با identifier |
| POST | `/auth/login` | Public | ورود کاربر داخلی با businessId یا businessCode |
| POST | `/auth/core-session` | Public | ورود با حساب مرکزی؛ businessCode اختیاری در صورت چند کسب‌وکار |
| POST | `/auth/refresh` | Refresh token | چرخش refresh token |
| GET | `/auth/me` | Bearer | actor و permissionها |
| POST | `/auth/logout` | Bearer | خروج |
| POST | `/auth/change-password` | Bearer | تغییر رمز |

## Business profile and master data

| Method | Path | کاربرد |
|---|---|---|
| GET/PATCH | `/business-profile` | پروفایل و storeCode |
| GET/POST | `/customers` | فهرست/ایجاد مشتری |
| GET/PATCH/DELETE | `/customers/{id}` | جزئیات/ویرایش/بایگانی مشتری |
| GET/POST | `/catalog/categories` | دسته‌بندی |
| PATCH/DELETE | `/catalog/categories/{id}` | ویرایش/بایگانی |
| GET/POST | `/catalog/brands` | برند |
| PATCH/DELETE | `/catalog/brands/{id}` | ویرایش/بایگانی |
| GET/POST | `/catalog/attributes` | تعریف ویژگی |
| PATCH/DELETE | `/catalog/attributes/{id}` | ویرایش/بایگانی ویژگی |
| GET/POST | `/catalog/products` | محصولات |
| PATCH/DELETE | `/catalog/products/{id}` | ویرایش/بایگانی محصول |
| GET | `/catalog/core/{collection}` | فهرست مرجع Core |
| POST | `/catalog/{categories|brands|products}/import-core/{id}` | import مرجع |
| GET/POST | `/units` | واحدها |
| PATCH/DELETE | `/units/{code}` | ویرایش/غیرفعال‌سازی واحد |

## Inventory

| Method | Path | کاربرد |
|---|---|---|
| GET/POST | `/warehouses` | فهرست/ایجاد انبار |
| PATCH/DELETE | `/warehouses/{id}` | ویرایش/بایگانی |
| GET | `/inventory/balances` | مانده موجودی |
| GET | `/inventory/movements` | گردش موجودی |
| POST | `/inventory/receipts` | رسید |
| POST | `/inventory/adjustments` | اصلاح |
| POST | `/inventory/transfers` | انتقال |
| GET | `/inventory/marketplace-sync/status` | وضعیت همگام‌سازی |
| POST | `/inventory/marketplace-sync/ensure` | اطمینان از همگام‌سازی |
| POST | `/inventory/marketplace-sync/run` | اجرای دستی |

## Sales and procurement

| Method | Path | کاربرد |
|---|---|---|
| POST | `/carts` | ایجاد سبد |
| GET | `/carts/{id}` | جزئیات سبد |
| POST | `/carts/{id}/items` | افزودن قلم |
| PATCH/DELETE | `/carts/{id}/items/{itemId}` | ویرایش/حذف قلم |
| POST | `/carts/{id}/convert` | تبدیل سبد به فاکتور؛ Idempotency-Key اجباری |
| GET | `/invoices` | فهرست فاکتورها |
| GET | `/invoices/{id}` | جزئیات |
| POST | `/invoices/{id}/issue` | صدور |
| POST | `/invoices/{id}/payments` | ثبت دریافت وجه |
| POST | `/invoices/{id}/void` | ابطال |
| GET | `/marketplace-orders/diagnostics` | عیب‌یابی سفارش بازارگاه |
| PATCH | `/marketplace-orders/{orderId}/fulfillment` | accepted/preparing/ready |
| GET/POST | `/procurement/purchase-invoices` | فهرست/ایجاد فاکتور خرید |
| GET | `/procurement/purchase-invoices/{id}` | جزئیات فاکتور خرید |
| POST | `/procurement/purchase-invoices/{id}/receive` | دریافت و ثبت موجودی |

## Accounting, users and roles

| Method | Path | کاربرد |
|---|---|---|
| GET | `/accounting/financial-summary` | خلاصه مالی |
| GET | `/accounting/accounts` | سرفصل‌ها |
| GET | `/accounting/journals` | اسناد روزنامه |
| GET | `/accounting/trial-balance` | تراز آزمایشی |
| GET | `/accounting/customer-balances` | مانده مشتریان |
| GET/POST | `/users` | فهرست/ایجاد کاربر |
| PATCH/DELETE | `/users/{id}` | ویرایش/غیرفعال‌سازی |
| GET/POST | `/roles` | فهرست/ایجاد نقش |
| PATCH/DELETE | `/roles/{code}` | ویرایش/حذف نقش |

## قراردادهای مهم payload

- `CustomerDto`: `type` یکی از person/company؛ سقف اعتبار integer.
- `ProductDto`: `categoryId`، `baseUnitCode`، `secondaryUnitCode` و نسبت تبدیل integer؛ قیمت‌ها در `prices: [{tierCode, amountMinor}]`؛ ویژگی‌ها در `attributes: [{code, value}]`.
- `WarehouseDto`: province/city code و مختصات latitude و longitude؛ UI ذخیره را تا انتخاب نقطه دقیق مسدود می‌کند.
- `InventoryReceiptDto`, `InventoryAdjustmentDto`, `InventoryTransferDto`: همگی idempotencyKey بین 8 تا 180 کاراکتر.
- `InvoicePaymentDto`: amountMinor، method و idempotencyKey.
- `CreatePurchaseInvoiceDto`: supplierName، warehouseId، items و idempotencyKey.
- `CreateBusinessUserDto`: password حداقل 12 کاراکتر و role code؛ owner از UI ایجاد نشود.
- `UpdateBusinessProfileDto`: فقط storeCode با 2 تا 6 حرف/رقم لاتین بزرگ.
- `UpdateMarketplaceFulfillmentDto`: status یکی از accepted/preparing/ready؛ برای accepted، loadingDate و loadingSlot لازم است.

## Pagination and errors

لیست‌ها query parameterهای page/limit/search و در برخی موارد status دارند. پاسخ صفحه‌بندی‌شده معمولاً `items`, `total`, `page`, `limit` دارد؛ شکل دقیق هر مسیر را از OpenAPI/runtime response بگیرید. Nest ValidationPipe فیلدهای ناشناخته را رد می‌کند. خطا ممکن است message آرایه یا رشته باشد.
