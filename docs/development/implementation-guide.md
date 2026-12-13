# راهنمای توسعه و اجرای Dehaat Business Panel

## 1. معماری اجرا

```text
Browser
  └── Dehaat Business Panel (React + Vite :3002)
        └── HTTPS / JSON + Bearer JWT
              └── Dehaat Business API (:3101/api)
                    ├── Auth / Permission Guards
                    ├── Tenant Context & Tenant DB
                    └── Server-to-server Core API integration
```

پنل فقط به Business API متصل است. Browser هرگز به Core API، MongoDB یا Tenant database متصل نمی‌شود.

## 2. پیش‌نیازها

- Node.js 22 یا بالاتر
- npm
- دسترسی به مخزن خصوصی `lllidon/dehaat-business`
- Business API در حال اجرا و یک Tenant معتبر برای آزمون ورود

## 3. راه‌اندازی محلی

```bash
git clone https://github.com/lllidon/dehaat-business-panel.git
cd dehaat-business-panel
npm install
cp .env.example .env
npm run dev
```

Vite به‌صورت پیش‌فرض روی `http://localhost:3002` اجرا می‌شود.

## 4. متغیرهای محیطی فرانت‌اند

```env
VITE_PORT=3002
VITE_API_URL=http://localhost:3101/api
```

- `VITE_PORT`: پورت dev و preview؛ بازه 1 تا 65535.
- `VITE_API_URL`: آدرس کامل Business API همراه با `/api`.
- متغیرهای `VITE_*` در bundle مرورگر قابل مشاهده‌اند؛ secret، password، JWT secret یا Core token را هرگز در این فایل قرار ندهید.

در Business API، مقدار `CORS_ORIGINS` باید origin پنل را شامل شود؛ برای توسعه:
`http://localhost:3002`.

## 5. دستورات

```bash
npm run dev       # توسعه
npm run build     # build production
npm run preview   # مشاهده build
```

قبل از push حداقل `npm run build` را اجرا کنید. CI همین فرمان را اجرا می‌کند.

## 6. مسیرهای اصلی API

مرجع نهایی schema، Swagger و OpenAPI در مخزن Business API است:
- Swagger UI: `http://localhost:3101/docs`
- OpenAPI JSON: `http://localhost:3101/docs/openapi.json`
- نسخه ثبت‌شده: `dehaat-business/docs/api/openapi.json`

مسیرهای عملیاتی از `/api` آغاز می‌شوند. در `VITE_API_URL` پیشوند `/api` را یک بار وارد کنید؛ در api client دوباره اضافه نکنید.

## 7. ورود و نشست

- `POST /auth/business-lookup` برای resolve شناسه/نام کسب‌وکار.
- `POST /auth/login` برای کاربر داخلی.
- `POST /auth/core-session` برای ورود با حساب مرکزی.
- `POST /auth/refresh` برای refresh token چرخشی.
- `GET /auth/me` برای actor و permissionها.
- `POST /auth/logout` برای خاتمه نشست.
- `POST /auth/change-password` برای تغییر رمز.

توکن‌ها در sessionStorage نگهداری شوند؛ پس از خروج یا شکست refresh پاک شوند. برای جلوگیری از refresh موازی، درخواست refresh باید single-flight باشد. هر درخواست 401 فقط یک بار پس از refresh retry می‌شود.

## 8. قرارداد و الگوی API client

- همه پاسخ‌ها JSON فرض نشوند؛ client باید پاسخ خالی و خطای JSON یا text را مدیریت کند.
- خطاهای NestJS ممکن است `message` رشته یا آرایه باشند.
- درخواست دارای body، Content-Type درست داشته باشد؛ FormData را stringify نکنید.
- برای mutationهای inventory، payment، purchase و cart conversion کلید idempotency تازه و یکتا بسازید.
- مقدارهای پول integer و بر حسب currency Tenant هستند؛ در UI واحد پول را مشخص کنید و هیچ تبدیل ریالی/کارسایی را بدون قرارداد API انجام ندهید.
- از ارسال فیلد ناشناخته خودداری کنید؛ ValidationPipe با whitelist و forbidNonWhitelisted فعال است.

## 9. ساختار کد پیشنهادی

```text
src/
  app/                 # router, providers, guards
  components/           # shared layout, table, modal, form, feedback
  features/
    auth/
    dashboard/
    customers/
    catalog/
    sales/
    procurement/
    inventory/
    accounting/
    users/
    roles/
    settings/
  lib/                  # api client, formatters, idempotency
  styles/               # tokens, global, feature styles
```

منطق هر feature باید نزدیک همان feature باشد. API callها از componentهای presentation جدا شوند. هر mutation stateهای loading/error/success و refresh data را مدیریت کند. جدول مشترک، نتایج دریافت‌شده را در صفحات ۱۰ ردیفی نمایش می‌دهد؛ endpointهای لیست نیز page/limit/search سمت سرور را پشتیبانی می‌کنند و برای مجموعه‌های بزرگ باید page سمت سرور در feature فعال شود.

## 10. UI و طراحی

- `dir="rtl"` در root document.
- فونت Vazirmatn/Vazir با fallback Tahoma و sans-serif.
- رنگ‌ها و spacing از CSS variables.
- Sidebar دسکتاپ و drawer موبایل.
- جدول در دسکتاپ و row/card compact در موبایل.
- modal دارای focus/escape/backdrop behavior و فرم دارای label.
- تم روشن/تیره در localStorage؛ ترجیح‌ها از token/session جدا بمانند.
- استفاده از آیکون‌های Lucide با اندازه و stroke یکنواخت.
- از داده نمونه در محیط Production استفاده نشود.

## 11. نقشه و موقعیت انبار

- استان و شهر از `GET /locations/provinces` و `GET /locations/cities?provinceCode=...`.
- پس از انتخاب شهر، نقشه روی مختصات مرکز شهر زوم کند؛ اگر مختصات مرکز شهر موجود نبود، fallback استان و سپس نقشه ایران.
- نقطه دقیق انبار با کلیک روی نقشه یا drag marker انتخاب شود.
- GeoJSON در Backend با ترتیب `[longitude, latitude]` ذخیره می‌شود؛ API DTO ورودی جداگانه latitude و longitude دارد.
- ذخیره انبار تا زمان انتخاب هر دو مختصات متوقف شود.
- نقشه OpenStreetMap attribution را نمایش دهد.

## 12. امنیت

- مجوز سمت کلاینت فقط برای تجربه کاربری است؛ Backend تنها مرجع enforcement.
- هر route و action حساس باید permission gate داشته باشد.
- Tenant ID، cluster ID، database name و اتصال DB از Browser ارسال یا قابل انتخاب نیست.
- owner نباید از فرم ایجاد کاربر عادی قابل انتساب باشد.
- خطاهای 403 را به «عدم دسترسی» تبدیل کنید، نه retry بی‌پایان.
- از log کردن body ورود، توکن یا داده مشتری اجتناب کنید.

## 13. فرایند تغییر

1. OpenAPI Business API و این نیازمندی‌ها را بررسی کنید.
2. اگر API تغییر کرده، ابتدا قرارداد و این اسناد را به‌روزرسانی کنید.
3. UI و API client را تغییر دهید.
4. build و آزمون‌های contract را اجرا کنید.
5. در PR توضیح دهید کدام requirement و endpoint تغییر کرده‌اند.
6. در صورت تغییر دامنه، knowledge graph و migration docs را هم اصلاح کنید.
