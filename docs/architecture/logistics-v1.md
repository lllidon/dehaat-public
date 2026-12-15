# Logistics Core v1

## Ownership and boundary

The order/commerce service remains the source of truth for orders, customer freight collection, and order status. It calls the Core integration API only when an order is ready for dispatch. Core owns transport requests, driver and vehicle capability data, consolidated trips, carrier cost allocation, and delivery-code verification.

## Lifecycle

1. Commerce posts both its source-system `orderId` and the canonical Dehaat `orderCode` to `POST /api/integration/logistics/ready-orders` after the customer freight has been collected. The canonical orderCode is the cross-service reference; orderId is retained only for source compatibility.
2. Core stores a transport request and returns a one-time six-digit delivery code. The trusted commerce/notification service must deliver that code to the customer; only a bcrypt hash is persisted.
3. Operations registers drivers and vehicles, then creates a consolidated trip from compatible ready requests.
4. Core validates driver qualification and license expiry, vehicle shipment-class support, refrigeration needs, weight and volume capacity, and that every customer freight amount is already paid.
5. The trip carrier quote is split across shipments proportionally to each order's originally quoted customer freight (the default allocation basis). Weight or volume can be selected explicitly for special carrier contracts. Integer rounding remainder is assigned to the final allocation so allocations sum exactly to the carrier quote.
6. Customer freight remains the amount collected per order before consolidation. Platform transport margin is `sum(customerFreightKarsas) - carrierCostKarsas`. A trip cannot be created with a negative margin.
7. Trip transitions are guarded. Once in transit, the trusted integration verifies each customer's delivery code. The trip is completed when all its shipments are delivered.

## Marketplace order metadata

The canonical order lifecycle and shipment projection are owned by the Orders module. The order financial endpoint returns both Wallet financial documents and wallet subledger transactions by the canonical orderCode reference. Logistics integrations should append idempotent `shipment` scope events to `POST /api/integration/orders/:orderCode/meta/events` for ready, assigned, picked-up, in-transit, delivered, failed and cancelled transitions. The event source is `dehaat-logistics`; stable event idempotency keys must include the orderCode and transition. Logistics request/trip collections remain operational records and are not a replacement for the cross-channel orderMeta history.

## Producer inventory handover

Seller acceptance in the Service workspace reserves the producer offer quantity in the Service database. When a consolidated trip leaves the loading stage and enters `in_transit`, Core appends the canonical shipment events `assigned`, `picked_up` and `in_transit` (with stable trip-scoped idempotency keys). Core then calls the trusted Service API handover endpoint using `SERVICE_API_URL` and `SERVICE_INTEGRATION_API_KEY`. Service verifies the canonical order shipment state and atomically converts each line reservation into a physical stock deduction. If the callback is temporarily unavailable, the Service seller-order query performs the same idempotent reconciliation when the provider workspace next refreshes.

Trip cancellation before pickup returns the shipment projection to `ready`, so the order can be assigned again. A delivery confirmation appends shipment, fulfillment and order completion events. Returned goods are not silently re-added to stock; the producer records a return inspection and `return_in` inventory movement.

## Important financial boundary

The logistics module does not debit wallets, collect customer money, or settle carrier payouts. A separate Core Wallet & Finance v1 module now provides multi-unit wallets and immutable double-entry financial documents, but Logistics is not yet wired to it. The current module accepts a trusted `freightPaid` fact and a carrier cost quote, and records the resulting transport allocation and platform margin for reconciliation. The next integration increment must connect order/trip settlement to Wallet using stable idempotency keys and explicit carrier/platform payee references; do not infer payment or payout completion from a Logistics status change.

## Integration security

Set `CORE_INTEGRATION_API_KEY` to a random secret of at least 32 bytes. Trusted server-to-server callers send it in `x-core-integration-key`. Do not expose this key in browser code or mobile applications. The key is optional at boot so local API development still works, but integration routes deny requests until it is configured.

## API groups

- `/api/panel/logistics/drivers`
- `/api/panel/logistics/vehicles`
- `/api/panel/logistics/requests`
- `/api/panel/logistics/trips`
- `/api/panel/logistics/trips/aggregate`
- `/api/integration/logistics/ready-orders`
- `/api/integration/logistics/trips/:tripId/deliveries/:orderId/confirm`

Driver-facing mobile offers, live GPS tracking, route optimization, carrier settlement, and automatic dispatch are intentionally separate follow-up capabilities; the current version supplies the validated dispatch and delivery core, not a complete driver application.
