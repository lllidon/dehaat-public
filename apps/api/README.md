# Dehaat Business API

NestJS API for tenant-scoped business operations.

## Local development

Requirements: Node.js 22+ and npm.

```bash
npm install
cp .env.example .env
npm run dev:api
```

- API: http://localhost:4030/api
- Health: http://localhost:4030/api/health
- Swagger: http://localhost:4030/docs

The health endpoint intentionally does not depend on MongoDB or Core availability. Operational modules will be added behind explicit Core and tenant adapters.


## پورت‌های استاندارد توسعه محلی

Business API در این مخزن روی پورت 4030 و با پیشوند `/api` اجرا می‌شود. Core API روی 6030، وب‌سایت روی 3000 و Business Panel روی 4035 قرار دارد. برای ارتباط مرورگر در توسعه مستقیم، CORS باید originهای 3000 و 4035 را مجاز کند.
