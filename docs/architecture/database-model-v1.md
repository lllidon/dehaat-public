# Core Database Model — Foundation v1

This document defines the first persistence foundation for data owned by dehaat-core. It is based on legacy sarichain-back schemas where they represented shared platform data, then narrowed according to the current ecosystem ownership boundaries.

## Ownership rule

Core stores platform identity, organizations and memberships, tenant routing metadata, canonical reference data, geography, and audit records. It does not become the owner of B2C carts, delivery-address books, Business inventory/prices/invoices/ledgers, or Trade opportunities/commissions.

All cross-service references are identifiers and versioned API contracts. Other services must not import Core Mongoose models or connect to its database.

## Collections

| Collection | Owner | Purpose |
|---|---|---|
| platform_users | Identity | Platform account, login identifiers, roles, verification and security timestamps |
| customers | Customer | Platform-level customer profile and contact/location fields |
| organizations | Organization | Legal/business identity, contact, locations, evidence and approval state |
| organization_memberships | Organization | User-to-organization membership, roles and lifecycle |
| organization_reviews | Organization | Append-only approval/review decisions |
| tenant_registry | Organization | Tenant key and non-secret database routing alias |
| categories | Catalog | Canonical three-level category tree |
| brands | Catalog | Canonical brand directory |
| products | Catalog | Canonical product identity, variant relationship, attributes and unit references |
| tags | Catalog | Reusable classification tags |
| units | Catalog | Canonical measurement units and base-unit relationships |
| unit_conversions | Catalog | Explicit conversion factors between units |
| provinces | Geography | Province reference data |
| cities | Geography | City reference data linked by province code |
| audit_logs | Audit | Append-only security and business-administration audit trail |
| visitor_sessions | Visitor Tracking | Anonymous visitor/session lifecycle and consent scope |
| visitor_events | Visitor Tracking | Minimal, time-bounded behavioral events |
| public_directory_entries | Directory | Public supplier/producer/service-provider directory projection |
| orders | Marketplace Orders | Canonical cross-channel order header, public Dehaat order code and monetary snapshots |
| order_items | Marketplace Orders | One immutable product/unit/price snapshot per order line, linked by orderCode and orderId |
| orderMeta | Marketplace Orders | Current order/payment/fulfillment/shipment/refund states and append-only event records |
| order_counters | Marketplace Orders | Atomic monthly Jalali sequence counters |
| order_creation_jobs | Marketplace Orders | Durable idempotent multi-collection order creation and standalone MongoDB recovery |

## Field groups

### Identity — platform_users

- Required login identity: normalized unique email and passwordHash.
- Optional legacy-compatible identifiers: phone and username, each unique when present.
- Profile: firstName and lastName.
- Authorization: roles[] and isActive.
- Lifecycle/security: emailVerifiedAt, phoneVerifiedAt, lastLoginAt, passwordChangedAt, timestamps.
- passwordHash is excluded from normal query projections.

### Customer — customers

- Identity/contact: firstName, lastName, mobile, email.
- Legacy profile compatibility: organization, province, city, provinceCode, cityCode, address, notes.
- Location: postalCode, latitude, longitude.
- Lifecycle/audit: status, createdBy, updatedBy, archivedAt.
- Delivery address books and recipient-specific delivery instructions remain B2C-owned.

### Organization and tenant

- Organization identity: name, legalName, unique code and slug, type, nationalId, registrationNumber, economicCode.
- Contact and location: contact, addresses[], logoStorageKey.
- Evidence: documents[] stores storage keys, filenames, MIME type, checksum, uploader and expiry; it does not store raw files.
- Approval lifecycle: status, submittedAt, approvedAt, approvedBy, rejection/suspension timestamps and reasons.
- Membership: unique (organizationId, userId), roles[], status, inviter, acceptance/expiry and default membership.
- Tenant Registry: unique organization and tenant key, region, database alias, schema version and lifecycle. Credentials and connection strings stay in secret management, never in this collection.
- Review decisions are stored separately so approval history is not overwritten by later decisions.

### Canonical catalog

- Category: code, name, slug, parentId, level, ancestorIds[], image/description, tags, active/featured and sort order. Level 1 has no parent; levels 2 and 3 require the corresponding ancestor path.
- Brand: code/name/slug, description, logo, country, website, tags and active state.
- Product: sku, barcode, kind, masterProductId, category/brand references, image gallery, attributes, baseUnitCode, alternativeUnitCodes[], origin country, publish lifecycle and physical/logistics attributes (density, shipping weight, refrigeration, temperature band, fragility and dimensions).
- Product catalog intentionally excludes price, merchant price levels, offers, and inventory. Those values have different owners and lifecycles.
- Tags have a scope (general, category, brand, product) and a unique key.
- Units define dimension, base unit, conversion factor and display precision. Conversion records explicitly define source, target and positive factor.

### Geography

Province and city codes are retained from the legacy platform reference dataset. City-centre coordinates are approximate map-centering hints only; they are not delivery or farm coordinates. The original MIT attribution is retained in CITY_COORDINATES_LICENSE.md.

Run npm run seed:geography after connecting the new Core database. The seed is idempotent and inserts missing codes only; it does not overwrite existing records.

### Visitor tracking

- Sessions use an anonymous visitor UUID and session UUID, with an optional linked user ID after authentication.
- Session context includes first/last seen, entry path, referrer, device/browser/OS, language, timezone and consent scope.
- Network identity is represented by a one-way IP hash; raw IP is not stored. User agent and IP hash are excluded from normal projections.
- Events use client-generated unique event IDs, visitor/session IDs, a bounded event name, timestamp, path, optional duration and a constrained properties object.
- Both collections have TTL indexes and a 183-day default retention window, matching the legacy retention policy. No MAC address or hardware fingerprint is collected.

### Public directory

- Directory entries support supplier, producer, service-provider and logistics-provider profiles.
- Contact and geography fields retain the legacy directory shape; catalog assets are storage references, not embedded files.
- Offerings are descriptive directory projections and do not become Business inventory or price records.
- Publication state, priority and feedback aggregates are explicit; only published and active entries should be exposed by a future public query API.

### Audit

Audit events capture actor type/id, action, resource type/id, organization/tenant scope, request/correlation IDs, IP/user-agent and sanitized change/metadata objects. Audit records are immutable by application convention. Passwords, tokens, payment credentials and full sensitive payloads must never be copied into changes or metadata.

## Index and validation policy

- Unique identifiers are enforced by MongoDB indexes, not only DTO validation.
- Optional unique identifiers use sparse unique indexes.
- Category depth, product master/variant relationship, and base-unit invariants are validated by schema hooks.
- Schemas use strict: 'throw' where records have a controlled field contract, timestamps and optimistic concurrency for mutable aggregate records.
- Soft lifecycle states are preferred over destructive deletes for business and reference records.
- Reference-data seeders use $setOnInsert; operators' corrections are not overwritten on every deployment.

### Marketplace Orders

- The public identifier is `DYYMMNNNNNN`: D + two-digit Jalali year + two-digit Jalali month + six-digit monthly sequence, resolved using Asia/Tehran.
- Business-originated orders preserve the tenant-local `businessOrderCode` and `businessSourceOrderId` alongside the globally unique `orderCode`. B2C orders can attach the Business local reference later; `checkoutGroupId` groups seller-specific orders from a mixed-seller checkout.
- Order headers and line items are separate collections. `order_items.orderCode` is the canonical cross-service relation; `orderId` is the internal ObjectId relation.
- Product, brand, category, seller/customer prices, units, quantity conversion, buyer/source buyer and delivery details, payment terms/method and requested delivery window are snapshotted at order creation.
- All money fields are safe integer minor units. Quantity is stored as integer milli-units; aggregate quantities are grouped by unitCode rather than incorrectly summing kilograms, pieces and other incompatible units; conversion factors are rational numerator/denominator values.
- `orderMeta` stores one current state record plus independent event records. State changes use explicit transition maps and idempotency keys.
- Multi-collection order creation is recoverable on standalone MongoDB through `order_creation_jobs`; no multi-document transaction or replica set is required.
- Wallet documents are referenced by `referenceType=marketplace_order` and `referenceId=orderCode`; financial journal lines are not copied into orderMeta.

## Deliberately outside this foundation

B2C cart and delivery-address book; Business customer books, local prices, inventory, invoices and accounting ledger; Trade leads and commissions; channel UI content and CMS. These are owned by their respective repositories. Core functional modules such as marketplace orders, logistics, inspections and internal service APIs remain separate implementation increments; they must follow the same ownership and contract rules rather than being represented as generic fields on these master records.
