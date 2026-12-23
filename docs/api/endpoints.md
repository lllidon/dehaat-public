# فهرست مسیرهای Business API

تمام مسیرهای زیر نسبت به پیشوند `/api` هستند. جز مسیرهای ورود، سلامت و اطلاعات عمومی موقعیت که در کنترلر مربوطه مشخص شده‌اند، مسیرهای عملیاتی به احراز هویت، Tenant معتبر و permission متناسب نیاز دارند. مرجع نهایی schema درخواست/پاسخ، Swagger UI و فایل OpenAPI تولیدشده است.

## Auth — `/auth`

| Method | Path | شرح |
|---|---|---|
| POST | `/auth/business-lookup` | جستجوی کسب‌وکار |
| POST | `/auth/login` | ورود کاربر داخلی |
| POST | `/auth/core-session` | ورود با حساب مرکزی دهات |
| POST | `/auth/refresh` | نوسازی نشست |
| GET | `/auth/me` | اطلاعات نشست جاری |
| POST | `/auth/logout` | خروج |
| POST | `/auth/change-password` | تغییر رمز عبور |

## Health و موقعیت

| Method | Path | شرح |
|---|---|---|
| GET | `/health` | سلامت فرایند API |
| GET | `/locations/provinces` | فهرست استان‌ها |
| GET | `/locations/cities` | فهرست شهرهای یک استان؛ پارامتر `provinceCode` الزامی است |

## پروفایل، کاربران و نقش‌ها

| Method | Path | شرح |
|---|---|---|
| GET, PATCH | `/business-profile` | مشاهده و ویرایش پروفایل |
| GET, POST | `/users` | فهرست و ایجاد کاربر |
| PATCH, DELETE | `/users/{id}` | ویرایش و غیرفعال‌سازی کاربر |
| GET, POST | `/roles` | فهرست و ایجاد نقش |
| PATCH, DELETE | `/roles/{code}` | ویرایش و حذف/غیرفعال‌سازی نقش |

## مشتریان — `/customers`

| Method | Path | شرح |
|---|---|---|
| GET, POST | `/customers` | فهرست و ایجاد مشتری |
| GET, PATCH, DELETE | `/customers/{id}` | مشاهده، ویرایش و بایگانی مشتری |

## کاتالوگ — `/catalog`

| Method | Path | شرح |
|---|---|---|
| GET | `/catalog/core/{collection}` | دریافت صفحه‌ای از کاتالوگ Core |
| GET, POST | `/catalog/categories` | فهرست و ایجاد دسته‌بندی |
| POST | `/catalog/categories/import-core/{id}` | واردکردن دسته‌بندی از Core |
| PATCH, DELETE | `/catalog/categories/{id}` | ویرایش و بایگانی دسته‌بندی |
| GET, POST | `/catalog/attributes` | فهرست و ایجاد ویژگی محصول |
| PATCH, DELETE | `/catalog/attributes/{id}` | ویرایش و بایگانی ویژگی |
| GET, POST | `/catalog/brands` | فهرست و ایجاد برند |
| POST | `/catalog/brands/import-core/{id}` | واردکردن برند از Core |
| PATCH, DELETE | `/catalog/brands/{id}` | ویرایش و بایگانی برند |
| GET, POST | `/catalog/products` | فهرست و ایجاد محصول |
| POST | `/catalog/products/{id}/match-core/{coreId}` | تطابق محصول محلی با محصول دهات و کیفیت آن؛ بدنه: `qualityCode` یکی از `1` تا `4`، بدون کپی اطلاعات و قیمت |
| PATCH, DELETE | `/catalog/products/{id}` | ویرایش و بایگانی محصول |

## واحدها و انبار — `/units`، `/warehouses` و `/inventory`

وب‌سایت عرضه‌های معتبر کسب‌وکار را از `GET /integration/marketplace/business-offers/{coreProductId}` با کلید `x-service-integration-key` می‌خواند. پاسخ فقط تطابق‌های دارای کیفیت، قیمت خرده‌فروشی مثبت، موجودی آزاد و انبار فعال را شامل می‌شود. نبود مختصات انبار مانع نمایش فروشنده نیست؛ قابلیت تحویل باید جداگانه بررسی شود.

| Method | Path | شرح |
|---|---|---|
| GET, POST | `/units` | فهرست و ایجاد واحد |
| PATCH, DELETE | `/units/{code}` | ویرایش و غیرفعال‌سازی واحد |
| GET, POST | `/warehouses` | فهرست و ایجاد انبار |
| PATCH, DELETE | `/warehouses/{id}` | ویرایش و بایگانی انبار |
| GET | `/inventory/balances` | مانده موجودی |
| GET | `/inventory/movements` | گردش موجودی |
| POST | `/inventory/receipts` | رسید موجودی |
| POST | `/inventory/adjustments` | اصلاح موجودی |
| POST | `/inventory/transfers` | انتقال بین انبارها |
| POST | `/inventory/marketplace-sync/ensure` | اطمینان از همگام‌سازی پیشنهاد بازارگاه |
| POST | `/inventory/marketplace-sync/run` | اجرای دستی همگام‌سازی |
| GET | `/inventory/marketplace-sync/status` | وضعیت همگام‌سازی |

## فروش — `/carts`، `/invoices` و `/marketplace-orders`

سفارش‌های فعلی دهات مستقیماً از Core برای سازمان همین tenant خوانده می‌شوند: `GET /marketplace-orders/core` و `GET /marketplace-orders/core/{orderCode}`. مرحله فروشنده با `PATCH /marketplace-orders/core/{orderCode}/status` و بدنهٔ `toStatus` از میان `accepted`، `rejected`، `preparing` و `ready_for_dispatch` ثبت می‌شود. در پذیرش، پرداخت، تطابق محصول و کیفیت و موجودی آزاد بررسی و موجودی رزرو می‌شود.

| Method | Path | شرح |
|---|---|---|
| POST | `/carts` | ایجاد سبد |
| GET | `/carts/{id}` | مشاهده سبد |
| POST | `/carts/{id}/items` | افزودن قلم |
| PATCH, DELETE | `/carts/{id}/items/{itemId}` | ویرایش و حذف قلم |
| POST | `/carts/{id}/convert` | تبدیل سبد به سند فروش؛ نیازمند Idempotency-Key |
| GET | `/invoices` | فهرست فاکتورها |
| GET | `/invoices/{id}` | جزئیات فاکتور |
| POST | `/invoices/{id}/issue` | صدور فاکتور |
| POST | `/invoices/{id}/payments` | ثبت پرداخت |
| POST | `/invoices/{id}/void` | ابطال فاکتور |
| GET | `/marketplace-orders/diagnostics` | عیب‌یابی سفارش بازارگاه |
| PATCH | `/marketplace-orders/{orderId}/fulfillment` | به‌روزرسانی مرحله آماده‌سازی/تحویل |

## خرید و حسابداری

| Method | Path | شرح |
|---|---|---|
| GET, POST | `/procurement/purchase-invoices` | فهرست و ایجاد فاکتور خرید |
| GET | `/procurement/purchase-invoices/{id}` | جزئیات فاکتور خرید |
| POST | `/procurement/purchase-invoices/{id}/receive` | دریافت فاکتور خرید و ثبت موجودی |
| GET | `/accounting/financial-summary` | خلاصه مالی |
| GET | `/accounting/accounts` | سرفصل حساب‌ها |
| GET | `/accounting/journals` | اسناد/دفاتر حسابداری |
| GET | `/accounting/trial-balance` | تراز آزمایشی |
| GET | `/accounting/customer-balances` | مانده حساب مشتریان |

## مسیرهای داخلی

مسیر Provisioning داخلی Tenant در مستندات عمومی Swagger نمایش داده نمی‌شود و صرفاً برای ارتباط امن Core به Business در نظر گرفته شده است. این مسیر نباید از کلاینت عمومی فراخوانی شود.
