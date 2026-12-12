# Core Gap Analysis and Completion Roadmap — 2026-12-12

## Executive summary

The current Core is a useful modular-monolith foundation, but it is not yet a complete shared platform backend. The source tree contains working slices for panel identity, customer administration, organization review, catalog administration, logistics dispatch, sales analytics and wallet/finance. Several other modules are currently persistence-only. The knowledge graph describes a broader target architecture than the implementation currently provides.

This document distinguishes:
- **Implemented:** service/controller/use-case exists in the current source tree.
- **Persistence only:** schema/module exists, but no operational service/API is registered.
- **Not implemented in Core:** no corresponding feature module/controller/service was found in the current main source tree.
- **Future/optional:** intentionally deferred and not a blocker for the first production slice.

The status is a source review, not a claim that adjacent B2C/Business/Trade repositories have no equivalent feature.

## Current implementation inventory

| Domain | Current source status | What is present | Remaining work |
|---|---|---|---|
| Platform / Health | Implemented, basic | NestJS bootstrap, config validation, MongoDB, liveness/readiness, Helmet, CORS, validation pipe, exception filter, Swagger | Rate limits, request IDs, structured telemetry, dependency-aware readiness |
| Identity / Panel IAM | Partially implemented | Panel login/JWT, users, roles, permissions, role-permission records, customer role requests | Effective permission resolution, scoped ABAC, customer identity/session ownership, service principals |
| Customer | Implemented for panel administration | CRUD use cases, repository, soft archive, address administration | Customer self-service auth/API only if Core is selected as its owner |
| Organization | Partially implemented | Organization/application persistence, memberships, review history, application integration endpoints, tenant registry schema | Tenant provisioning/resolve/suspend lifecycle, secure actor binding, membership management API |
| Catalog | Partially implemented | Admin category/brand/product/unit/attribute-definition APIs | Public and trusted internal read APIs, offer projection/sync contract, stronger variant/tree mutation rules |
| Geography | Persistence only | Province/city schemas and idempotent seed data | Read/search API and code-validation contracts |
| Directory | Persistence only | Public directory entry schema and indexes | Admin moderation, publication workflow, public read/search API |
| Audit | Persistence only | audit_logs schema and indexes | Shared audit service, request interceptor/context, mandatory coverage and retention policy |
| Visitor Tracking | Persistence only | Session/event schemas, unique event IDs and TTL indexes | Ingestion service/API, consent enforcement, safe property schema, identity linking and abuse controls |
| Logistics | Implemented first slice | Ready-order intake, driver/vehicle registry, compatibility checks, consolidated trips, fare allocation, delivery-code verification | Driver identity/ownership, rate-limited code verification, robust idempotency/recovery, GPS, routing and carrier settlement |
| Sales Analytics | Implemented first slice | Idempotent event ingestion and sales summary/seller/category/trend endpoints | Event schema versioning, payload conflict detection, source validation, richer reconciliation and privacy controls |
| Wallet & Finance | Implemented first slice | Multi-unit wallets, integer minor amounts, available/reserved/credit balances, double-entry documents, transfers, FX, deposits, withdrawals, adjustments, reconciliation and trial balance | Payment-provider settlement, refunds/reversals, accounting periods, formal chart policy, stronger operational recovery and end-to-end tests |
| Marketplace Orders | Implemented first slice | Canonical order header, separate order_items, Jalali monthly orderCode, Business local code mapping and late Business reference attachment, seller-specific checkoutGroup grouping, buyer/seller/product/price/unit snapshots, payment terms/method, delivery mode/windows, item fulfillment counters, orderMeta state/event records, source-scoped idempotency, Wallet document/transaction trace and standalone-safe recovery jobs | Source repository adapters, service principals, line-level fulfillment command API, split shipments, partial cancellation, return/refund limits, Logistics event wiring, Wallet posting orchestration and durable outbox |
| Inspections | Not implemented in Core | Seeded permission names only | Inspection policies, assignments, evidence, decisions and audit |
| Payment gateway / payout provider | Not implemented in Core | Wallet posting endpoints expect upstream payment/payout confirmation | Provider adapters, verified webhooks, reconciliation, dispute/refund flow |
| Notifications | Not implemented in Core | Logistics returns a delivery code for an upstream notifier | Notification contracts, delivery status and retry policy |
| Subscriptions / entitlements / platform fees | Not implemented | Strategy-level concepts only | Dehat Plus plans, feature entitlements, fee policy and billing |

## Verified architecture and documentation drift

1. src/main.ts sets the global /api prefix. Current controller groups use /panel/*, /integration/* and /health/*; therefore the effective routes are /api/panel/*, /api/integration/* and /api/health/*.
2. The current source tree does not contain a controller for /api/internal/business-tenants/resolve, /api/internal/business-tenants/active or /api/internal/business-catalog/*. The tenant registry currently has persistence only. Documentation that describes these routes as verified must not be treated as an implemented contract.
3. Current SwaggerModule.createDocument(app, ...) includes application controllers without excluding the integration group. This conflicts with the intended rule that internal APIs should not appear in public Swagger.
4. The integration guard currently checks one shared CORE_INTEGRATION_API_KEY. It does not identify individual calling services, attach a signed actor, or enforce per-service scopes.
5. The IAM seed creates role_permissions, but panel login currently issues the access claim from platform_users.access. Effective permissions are not calculated from the role-permission relation. Customer scoped-role assignments are also not evaluated by the panel guard.
6. audit_logs has a schema but no shared audit writer/interceptor was found. Wallet currently writes to its own wallet_audit_events; other domain mutations are not covered by a common audit pipeline.
7. visitor-tracking, directory and geography are registered modules but currently expose schemas rather than operational controllers/services.
8. Marketplace Orders now has an operational first slice in Core. Inspection, tenant resolution and offer projection remain target/planned until their operational implementations exist.

## Critical cross-cutting gaps

### P0 — required before broad production use

**A. Authorization and service identity**
- Replace the single shared integration secret with service principals, individually revocable credentials, per-service permissions, rotation and audit.
- Bind the acting user/customer to a signed or otherwise verifiable service assertion; do not treat a free-form ownerUserId or customerId supplied by an integration caller as proof of end-user identity.
- Resolve effective panel permissions consistently from direct grants and role grants. Add explicit scope evaluation for organization, tenant, region and resource.
- Prevent privilege escalation through self-assignment, wildcard grants and changes to the final active platform administrator.

**B. Marketplace order lifecycle — first slice implemented; integration hardening remains**
- Core now has canonical orders, separately stored order_items, Jalali monthly orderCode, Business local code mapping, immutable product/price/unit snapshots, idempotent create commands, orderMeta state/event history and startup recovery for standalone MongoDB.
- Integrate B2C, Business and Trade source repositories through the create-order API and publish versioned shared DTOs.
- Bind the real source actor to a service principal and signed user/customer assertion; do not trust a caller-supplied buyerId alone.
- Connect Business acceptance/preparation, B2C payment/fulfilment and Logistics shipment events to orderMeta.
- Define split orders, line-level partial fulfilment, partial cancellation, returns and refund caps before enabling automated wallet settlement.
- Keep B2C cart persistence in B2C and Business invoices/stock/customer ledgers in Business. Core owns the cross-channel marketplace order and orchestration contract, not private tenant ledgers.

**C. Tenant and catalog integration contracts**
- Implement tenant resolve/active/suspend endpoints and tenant lifecycle service; the registry schema alone is insufficient for Business onboarding.
- Implement public and trusted internal catalog reads, including product/category/brand/unit lookup and explicit cache/version semantics.
- Publish versioned OpenAPI and event contracts for B2C, Business, Trade and panel consumers.

**D. Financial posting and audit reliability**
- Add posting-level tests for deposits, transfers, reserve/release/capture, withdrawals, FX and failed/retried operations against standalone MongoDB.
- Add concurrency and crash-recovery tests; verify wallet snapshots against the journal after every injected failure point.
- Use one shared audit contract for all sensitive changes, with actor, service, request/correlation ID, resource, reason and sanitized before/after values.
- Keep wallet/finance scoped to platform balances and platform settlement. Do not move Business internal invoices or merchant accounting ledgers into Core.

**E. API protection and observability**
- Add throttling and lockout/backoff for panel login, role-request submission and six-digit delivery-code verification.
- Separate or protect internal Swagger documentation; never publish internal endpoint schemas as public documentation by default.
- Add correlation/request IDs, structured logs, metrics, tracing, redaction and health/readiness checks for the dependencies actually required by a feature.
- Add API and event compatibility checks to CI.

### P1 — complete shared platform services

1. **Visitor Tracking:** ingestion API, event allowlist, consent policy, safe bounded properties, duplicate handling, retention/erasure process and authenticated history-linking rules.
2. **Directory:** publication/review workflow, public search/filter API, organization linkage and anti-spam controls.
3. **Geography:** province/city read APIs, active-code validation and consistent coordinates/locale contracts.
4. **Inspection:** policy definitions, assignment, evidence references, checklist/results, reviewer decision and immutable history.
5. **Logistics hardening:** driver principal/ownership checks inside the Core contract, trip/request idempotency, delivery-code attempt limits, out-of-order transition protection and crash recovery for trip creation.
6. **Notifications:** provider-independent notification requests, delivery receipts, retries and templates; keep SMS/email credentials outside domain records.

### P2 — scale and monetization capabilities

- Payment gateway adapters, verified provider webhooks, payout batches, bank/provider reconciliation, refunds and chargebacks.
- Durable outbox/event relay and optional message broker; preserve standalone MongoDB operation for the initial deployment.
- Rich analytics and data platform with event versioning, source reconciliation, privacy thresholds and tenant-safe aggregate access.
- Subscription plans, feature entitlements, marketplace fee policy and enterprise API quotas.
- Routing/GPS, dispatch optimization, advanced carrier settlement and service extraction when measured load justifies it.

## Recommended implementation order

| Order | Work package | Exit criteria |
|---:|---|---|
| 1 | Security foundation: service principals, effective RBAC/ABAC, rate limits, Swagger separation | Integration calls are attributable and least-privilege; panel permissions are tested |
| 2 | Shared audit + correlation/observability | Sensitive changes produce queryable, sanitized audit events |
| 3 | Tenant Registry lifecycle + catalog internal/public APIs | Business can securely resolve tenant and read canonical catalog through versioned contracts |
| 4 | Marketplace order lifecycle + event/outbox contract | Order state machine and immutable snapshots are authoritative and idempotent |
| 5 | Wallet/order settlement integration | Order transitions produce balanced, exactly-once financial postings with reconciliation |
| 6 | Logistics hardening and order integration | Only eligible, owned driver/trip actions can advance delivery; retries are recoverable |
| 7 | Visitor Tracking, Directory, Geography APIs and Inspection | Shared modules are operational, privacy-safe and tested |
| 8 | Payment provider, notification and advanced analytics | External settlement and asynchronous workflows are reconciled and observable |

## Wallet & Finance v1 — recorded implementation

The Wallet module is now registered in CoreModule and exposes panel and trusted integration APIs. It supports:
- Wallets for customer, organization, driver, platform and external owners.
- Multiple financial units per owner, with one wallet per owner/unit.
- Integer minor-unit amounts and per-currency precision.
- Available, reserved and credit-limit balances.
- Double-entry financial documents, immutable wallet transactions and idempotent operations.
- Deposits after upstream payment confirmation, same-unit transfers, FX transfers using rational rates, reserve/release/capture, withdrawal requests, manual adjustments and status/credit controls.
- Reconciliation, trial balance, pending-operation inspection and audit events.
- Initial KARSA, IRR and TOMAN units; the fixed denomination conversion 10 IRR = 1 TOMAN is seeded. No speculative KARSA exchange rate is created.

The module is a platform wallet/settlement foundation, not a bank, payment gateway or replacement for Business's private accounting ledger. External payment and payout providers must confirm the movement before Core posts it.

A strict nested-schema mismatch in journal lines was found during this review and corrected in the same update; a schema validation test now covers the complete account metadata stored on each journal line.

## Source of truth

- Implemented code: current main branch.
- Target architecture and ownership: docs/architecture/boundaries.md and docs/architecture/knowledge-graph.md.
- Current gaps and sequencing: this document.
- API route reality: docs/architecture/api-routing.md and controller decorators in source.

Do not infer that a target entity or a seeded permission is an implemented API. Verify the owning module, service, controller, tests and published contract.
