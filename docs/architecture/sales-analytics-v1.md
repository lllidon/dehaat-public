# Sales Analytics v1

Sales Analytics is a read-optimized projection. It is not the owner of orders, payments, refunds, product prices, or wallet balances.

The commerce/order service emits immutable lifecycle facts to `POST /api/integration/analytics/sales-events`, authenticated with `CORE_INTEGRATION_API_KEY`. Each event has a stable unique `eventId`; ingestion is idempotent. Event facts should be emitted once per order lifecycle transition, not once per HTTP retry.

Supported events: `order_placed`, `order_paid`, `order_delivered`, `order_cancelled`, `refund_issued`.

The panel reports order counts by distinct order ID, delivered gross/net sales, platform revenue, delivered quantity, refunds, average order value, daily sales trend, and seller rankings. All amounts are integer Karsha values and are sourced from the authoritative commerce/ledger event. Date filters use ISO timestamps and UTC day buckets.

Category/product-level and geography-level reporting is available when the source emits those IDs. Conversion and repeat-purchase metrics require the visitor identity/session linkage and should be added only after the B2C service emits privacy-safe attribution facts.
