# Marketplace Order Management — Core v1

> **وضعیت دامنه:** این سند مرجع فنی تاریخی/پلتفرمی است، نه برنامه فعال فروشگاه B2C. مطابق ADR-0005، فروشگاه مصرف‌کننده و checkout در معماری فعال نیستند. هیچ جریان کانالی صرفاً با اتکا به این سند فعال نمی‌شود؛ استفاده از سفارش مرکزی نیازمند consumer مصوب، قرارداد معتبر و rollout مستقل است.


## Scope and ownership

Core owns the canonical platform-order identity and cross-service order lifecycle when an approved channel explicitly uses it. This module is not a consumer storefront. B2C checkout is out of active scope; Trade is deferred. A source channel keeps its own operational records and sends a trusted, idempotent order command only under a published contract.

- No B2C cart, checkout UI or consumer delivery-address flow is active in the current ecosystem.
- Business remains owner of local order numbers, tenant customer accounts, inventory reservations, invoices, stock movements and its private accounting ledger.
- Core creates one globally unique Dehaat order code and stores the cross-channel order snapshot.
- Trade remains owner of leads/opportunities and commercial commissions; only a confirmed marketplace transaction is represented as a Core order.
- Core Wallet owns platform balances and platform settlement documents, not Business's private ledger.

## Public order number

Format: `DYYMMNNNNNN`.

Example: `D0509000001`:
- `D`: Dehaat order namespace.
- `05`: last two digits of Jalali year 1405.
- `09`: Jalali month 09 (Azar).
- `000001`: six-digit monthly sequence starting at 1.

The numbering period is resolved from the Core server clock in `Asia/Tehran`, not a caller-supplied timestamp. A unique `order_counters.key` per prefix/year/month is incremented atomically with MongoDB `findOneAndUpdate + $inc`. The unique orderCode index is the final integrity barrier. The counter resets naturally when the Jalali month changes. Sequence gaps are allowed after failed attempts; numbers are never recycled, including for cancelled orders. The six-digit sequence supports up to 999,999 codes per prefix/month.

The public code is independent from MongoDB `_id`. A canonical order is seller-specific. A future approved multi-seller channel may create one seller order per tenant and supply the same `checkoutGroupId` to group them in its own experience; this is not an active B2C flow. Business-originated orders preserve both:
- `businessOrderCode`: the original unique order number within the tenant.
- `businessSourceOrderId`: the original Business database order ID.
- `orderCode`: the globally unique Dehaat order number.

When a B2C order is first created before the seller's Business system creates its local order, Business later attaches its local reference through `POST /api/integration/orders/:orderCode/business-reference`. The seller tenant, local order code, local order ID and optional Business customer ID are attached once and audited in orderMeta. `sourceBuyerId` remains the ID from the original source channel; `businessSourceBuyerId` is the Business-local customer mapping.

A compound unique index enforces `sellerTenantId + businessOrderCode`; source order identity is unique by `sourceSystem + sellerTenantId + sourceOrderId` so two Business tenants may safely have identical local MongoDB ObjectIds. Idempotency keys are scoped by `sourceSystem`.

## Collections

### `orders` — aggregate header

One document per canonical marketplace order:
- Public/internal identity: `_id`, immutable `orderCode`, `channel`, `sourceSystem`, `sourceOrderId`, `businessOrderCode`, `idempotencyKey`, request fingerprint.
- Parties: buyer type/Core buyer ID/source-system buyer ID/snapshot, seller organization and tenant references, seller snapshot.
- Checkout grouping: optional `checkoutGroupId` links seller-specific orders created from one multi-seller B2C checkout. Delivery: immutable address/recipient snapshot at checkout time, fulfillment mode, shipping method, requested/promised delivery dates and shipping quote reference. Payment terms/method, buyer reference and coupon code are snapshotted as well.
- Currency and totals: currencyCode, itemsCount, quantityTotals grouped by unitCode, sellerSubtotalMinor, customerSubtotalMinor, discountMinor, taxMinor, shippingMinor, platformFeeMinor, grandTotalMinor.
- Creation reliability: `creationStatus`, `placedAt`, `readyAt`, actor and note.

Money is stored only as integer minor units. No binary floating-point money is accepted. A price and product name are snapshots; later catalog or tenant price changes do not rewrite historic order lines.

### `order_items` — independent order lines

Each line is a separate document, joined by the canonical `orderCode` and also carrying the internal `orderId`:
- Unique `orderCode + lineNo`. One canonical order contains lines for one seller tenant; mixed-seller carts are split into seller-specific orders and linked by checkoutGroupId.
- Canonical product reference, source item reference, SKU, product/brand/category names and product/variant snapshots.
- Seller tenant/organization references.
- `quantityMilli`: quantity scaled by 1,000 (e.g. 1.250 units = 1250).
- Unit code/name, base unit and rational conversion numerator/denominator.
- Seller and customer unit-price snapshots.
- Seller/customer subtotals, line discount, line tax and final line total.
- Tax code/rate snapshot, offer reference, shipping allocation, optional image and line note. Each line also stores line fulfillment status and accepted/prepared/shipped/delivered/cancelled/returned quantity counters, enabling line-level and partial fulfilment without changing the order header.

Line amounts are calculated server-side with integer/BigInt arithmetic and rounded half-up to the nearest minor unit. The order total is calculated from line snapshots plus order-level discount, tax and freight. Platform fee is retained as a separate accounting fact and is not silently added to customer payable total.

### `orderMeta` — current state and event history

This is intentionally a mixed-record collection with `recordType=state|event`:
- One `state` record per order stores the current order, payment, fulfillment, shipment and refund statuses.
- Each `event` record stores one append-only lifecycle change with scope, eventType, fromStatus, toStatus, actor, sourceSystem, reason, metadata, idempotencyKey, correlationId, occurredAt and processing status.
- Unique partial indexes enforce one state record per order and one event per idempotency key.
- Event history is not kept in an unbounded array on the order document.

Status scopes are independent: order acceptance/preparation, payment, fulfillment, shipment and refund. Each scope has an explicit transition map; callers cannot set arbitrary status strings.

### `order_counters` — monthly numbering

One counter per `D:jalaliYear:jalaliMonth`. MongoDB atomic increment and unique index prevent duplicate sequences under concurrent requests.

### `order_creation_jobs` — standalone-safe recovery

Order creation spans multiple collections. The platform currently targets standalone MongoDB, so the workflow does not depend on multi-document transactions:
1. Persist an idempotent durable creation job containing the request snapshot and reserved orderCode.
2. Create the order header.
3. Upsert line items by `orderCode + lineNo`.
4. Initialize orderMeta state and creation event.
5. Verify the expected item count, mark the order ready, and clear the temporary job payload.

Pending jobs are retried on service startup or when the caller retries the same idempotency key. A failed process can leave a number gap, but it cannot reuse a number or expose an order as ready with missing items. Completed jobs retain the idempotency key/fingerprint and discard the temporary payload.

## Status model

Initial state:
- orderStatus: `pending_acceptance`
- paymentStatus: `pending`
- fulfillmentStatus: `not_started`
- shipmentStatus: `not_ready`
- refundStatus: `not_requested`

Transitions are independently guarded for each scope. Examples:
- Order: pending_acceptance → accepted/rejected/cancelled → preparing → ready_for_dispatch → in_fulfillment → delivered/partially_delivered.
- Payment: pending → authorized/partially_paid/paid/failed/cancelled; partially_paid → paid/failed/cancelled; paid → partially_refunded/refunded.
- Fulfillment: not_started → accepted → preparing → ready → partially_fulfilled/fulfilled.
- Shipment: not_ready → ready → assigned → picked_up → in_transit → delivered/partially_delivered.
- Refund: not_requested → requested → approved/rejected → processing → refunded/partially_refunded.

The first version records state changes but does not itself call an external payment gateway or declare a payment successful. Payment status must be updated only by a trusted source after its payment provider has confirmed the result.

## Wallet transaction traceability

Wallet financial documents already support `referenceType` and `referenceId`. For every order-related reserve/release/capture/transfer/settlement call, callers must set:
- `referenceType: "marketplace_order"`
- `referenceId: orderCode`
- a stable operation-specific idempotency key, e.g. `order:D0509000001:payment:reserve:v1`.

This allows finance and support staff to trace all financial documents by the public order code using the order financial endpoint. It does not duplicate financial journal lines inside orderMeta. Payment lifecycle events belong in orderMeta; money movement facts belong in Wallet.

## API

Trusted integration (currently shared `x-core-integration-key`; service-specific credentials remain a P0 security task):
- `POST /api/integration/orders` — create canonical order and return orderCode.
- `POST /api/integration/orders/:orderCode/business-reference` — attach the Business tenant local order code/ID to an existing B2C-origin order.
- `POST /api/integration/orders/:orderCode/meta/events` — append a guarded order/payment/fulfillment/shipment/refund event.

Panel (JWT + platform-admin + granular access):
- `GET /api/panel/orders` — filter/paginate order headers with current state.
- `GET /api/panel/orders/:orderCode` — header, items and current meta state.
- `GET /api/panel/orders/:orderCode/items`
- `GET /api/panel/orders/:orderCode/meta`
- `GET /api/panel/orders/:orderCode/meta/events`
- `GET /api/panel/orders/:orderCode/financial` — Wallet financial documents and wallet subledger transactions with `marketplace_order` reference and legacy `order` reference.
- `POST /api/panel/orders/:orderCode/meta/events` — audited panel status event.

All create and event commands require idempotency keys. A repeated key with a different payload is rejected.

## First-version limitations / next increments

- Integrate each source repository with the create-order API and define a versioned shared DTO package.
- Add source-specific service identities and signed end-user actor assertions; the current integration guard still uses a shared secret.
- Connect Business approval/preparation and B2C checkout/fulfillment events to the orderMeta event API.
- Connect Logistics ready/assigned/picked-up/in-transit/delivered transitions to orderMeta.
- Complete the line-level fulfillment command API, partial line fulfilment, split shipments, partial cancellation, return authorization and refund amount limits.
- Add wallet orchestration for payment reserve/capture/release and seller/driver settlement only after explicit financial policy and provider confirmation.
- Add durable outbox publication for downstream consumers; current orderMeta event records are persisted locally but are not yet relayed to a broker.
- Add tenant-scoped panel access and finance audit coverage.
