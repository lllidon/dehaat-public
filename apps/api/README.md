# Dehaat Business API

NestJS API for tenant-scoped business operations.

## Local development

Requirements: Node.js 22+ and npm.

```bash
npm install
cp .env.example .env
npm run dev:api
```

- API: http://localhost:3101/api
- Health: http://localhost:3101/api/health
- Swagger: http://localhost:3101/docs

The health endpoint intentionally does not depend on MongoDB or Core availability. Operational modules will be added behind explicit Core and tenant adapters.
