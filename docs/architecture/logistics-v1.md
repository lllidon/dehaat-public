# Logistics Core v1

## Ownership and boundary

The order/commerce service remains the source of truth for orders, customer freight collection, and order status. It calls the Core integration API only when an order is ready for dispatch. Core owns transport requests, driver and vehicle capability data, consolidated trips, carrier cost allocation, and delivery-code verification.

## Customer delivery quote

The customer-facing delivery selection and freight quote are a **pre-checkout** capability. They are separate from the current Logistics dispatch lifecycle described below. The approved business rules and acceptance criteria are maintained in [Dehaat Contracts: customer-delivery-options-v1.md](https://github.com/lllidon/dehaat-contracts/blob/main/docs/architecture/customer-delivery-options-v1.md).

- First selection: customer pickup from the producer (free; no destination address required) or delivery to the customer's address.
- For address delivery, the customer selects exactly one of: express, shared, or weekly delivery. Weekly delivery replaces the former seller-delivery option.
- Express freight is quoted from load class/type, weight/quantity, volume when available, and origin-to-destination distance. Admin-configurable factor weights/rules belong to Core.
- Shared delivery targets approximately one-third of the matching express quote and a 3–5 day delivery window (roughly three times the express lead time).
- Weekly delivery is free to the customer; its schedule, cutoff, coverage and consolidation rules remain a separate business decision.
- Core must calculate and validate the quote server-side and snapshot the quote/config version on the order. Website is a consumer of the quote, not its pricing authority.
- Customer freight collected and carrier trip cost are distinct financial values. The new quote capability must not be conflated with carrierCostKarsas, trip allocation, or the existing freightPaid dispatch precondition.

Platform admins read and update rates through GET and PUT `/api/panel/shipping-policy`. Rates are in IRR. Each seller contributes a base fee plus charges for adjusted distance to the nearest available origin, base units, kilograms and cubic metres. Cold and fragile surcharges are additive percentages. Each seller's express fee rounds up to whole rials. Shared delivery rounds up one third of that fee. Zero disables a cost factor. Unconfigured paid delivery fails closed.

The website sends authenticated seller groups to POST `/api/integration/customer-wallet-checkouts/quote`. Core uses the current catalog and policy. Both wallet and pending checkout recompute the amounts and reject a stale paid quote before creating orders. The order stores its own fee, quote ID and tariff version. Deploy Core before the website and configure the rates in the logistics panel.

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

## Driver marketplace

See [Driver dispatch](driver-dispatch.md) for the member board, canonical publication, route matching, ownership and delivery confirmation.
