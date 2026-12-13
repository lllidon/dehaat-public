# Core and Business API integration

## Local ports

- Dehaat Core: `PORT=6030`
- Dehaat Business API: `PORT=3101`

The Business API calls Core directly at `CORE_API_URL`; do not append `/api`. The internal tenant registry endpoint is `GET /internal/business-tenants/active`.

## Dedicated credentials

Use independent random secrets for each purpose. Never reuse `JWT_SECRET` as an internal service credential.

| Purpose | Core environment | Business environment |
|---|---|---|
| Business API -> Core internal calls | `BUSINESS_INTERNAL_TOKEN` | `CORE_SERVICE_TOKEN` |
| Core -> Business provisioning callback | `BUSINESS_PROVISIONING_TOKEN` | `CORE_PROVISIONING_TOKEN` |
| Core user JWT signing | `JWT_SECRET` | — |
| Business staff JWT signing | — | `BUSINESS_JWT_SECRET` |

For each row, the two values shown must match each other. Values across different rows must be different.

Core must also have `BUSINESS_BACKEND_URL=http://127.0.0.1:3101` when provisioning callbacks are enabled.

## Marketplace background jobs

Marketplace order and inventory synchronization are opt-in. Keep `MARKETPLACE_SYNC_ENABLED=false` while setting up or diagnosing the Core connection. After the Core token and endpoint are verified, set it to `true` in the Business API environment and restart the API.

When disabled, these schedulers do not make background requests and do not produce recurring connection errors. Business-local functionality remains available.

## Runtime logs

The Nest application logger is limited to errors so route-registration and module-bootstrap messages do not flood the terminal. After a successful listen, the API prints one concise line containing its port. Scheduler failures are warnings and are suppressed by this runtime log level; they remain diagnosable by explicitly invoking the integration or enabling a dedicated operational logger in a later deployment profile.
