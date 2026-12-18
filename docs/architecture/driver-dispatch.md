# Dehaat driver dispatch (B2C)

## Source of truth and publication

The canonical order and its payment/fulfillment/shipment events remain in Core. A producer's transition to `ready_for_dispatch` creates the **eligibility** to publish, not a second order. The producer's Service Panel attempts publication immediately; the driver's board lazily reconciles historical paid ready orders in bounded batches (24 per refresh). Missing physical data is retried after 15 minutes; the producer can explicitly publish without waiting for that retry. Customer pickup and third-party/seller delivery do not enter this marketplace. The weekly method is eligible at zero charged customer freight.

A request is uniquely identified by canonical order ID. It needs one verified pickup location and exact saved drop-off, weight, packed volume and temperature compatibility. Catalog base-unit conversions and physical shipping specifications/density are used when complete. Otherwise a member authorized for the approved seller organization records actual full packed load and selects a registered producer location; known catalog load cannot be understated. Multiple pickup locations must be resolved by the producer before publication. A request published for a driver cannot be silently edited underneath a proposal.

## Driver authorization and allocation

Member bearer audience `dehaat-service-api`, active `service.driver.access` grant, latest approved driver dossier (license, insurance, inspection if recorded, approved coverage, map point, capacity and vehicle type) are required. Driver/vehicle registry is provisioned from the approved dossier, with suspended/inactive registry records respected. Plates already registered to another owner need admin reconciliation; new plates use a normalized unique key. Existing legacy records can be linked after ownership validation. No client-supplied driver or vehicle IDs are trusted.

The board returns paid, still-ready, unassigned requests within approved pickup and drop-off provinces/cities, permitted class, weight, volume and cold-chain capabilities. Drop-off map points are approximate until acceptance. Full address and contact information are exposed only for active owned trips (seller sees their assigned driver and vehicle).

The domain planner is a deterministic bounded heuristic, not road-network routing: Haversine distance, nearest-neighbor all-pickups-then-all-deliveries, conservative peak weight/volume; express and legacy normal delivery remain standalone. Shared can group up to 6 orders with both pickup and destination within 25 km of each other; weekly uses 50 km. Groups must share method and compatible temperatures, and save at least 10% of estimated separate-trip distance. The server recalculates eligibility on acceptance. Driver can choose independent orders or a proposed group. Exact delivery windows, traffic, road paths, route-provider ETAs, global optimization, weekly dispatch schedule, and driver compensation policy are **not** implied. Policy constants are in the planner and can be adapted after operational validation. No financial settlement is created: customer fare is recorded in its actual currency and carrier settlement remains pending, separate from legacy Karsha allocation.

## Lifecycle, resilience and privacy

Acceptance uses existing LogisticsService aggregation: conditionally reserve all requested IDs, roll back partial/conflicting reservations, unique active-driver and active-vehicle indexes, then create the accepted trip. Ensure indexes before accepting; MongoDB 6+ required for partial indexes using `$in`. Existing duplicate active trips must be resolved before index creation; the system rejects new allocation rather than bypassing uniqueness. Orphan reservations older than ten minutes are recovered on the board. Assignment projection is idempotent and repaired on owned trip reads. Trip transitions use a per-trip operation lease; cancellation releases reservations and canonical shipment state before departure. Starting transit requires canonical order and inventory handover acknowledgment; retry is safe via existing idempotent events. No financial refund or carrier credit is automatically generated.

Delivery uses the buyer's private six-digit code (available only once in transit to the authenticated order owner). The code is generated from a per-request nonce and server-only secret, hashed at publication, and never included in driver/producer/list payloads. Configure persistent `LOGISTICS_DELIVERY_SECRET` (defaults to `JWT_SECRET`); do not rotate during an active delivery without a deliberate migration. Delivery confirmation is limited to 8 attempts per 15-minute window. Canonical shipment/fulfillment/order events and trip completion are synchronized.

## API

- GET `/member/logistics/board?lng=&lat=` (optional current location; otherwise approved location), vehicle, eligible requests, proposed trips and owned recent trips.
- POST `/member/logistics/trips/accept` with `requestIds` and optional `start:[lng,lat]`.
- POST `/member/logistics/trips/:id/status` with accepted/loading/in_transit/cancelled (valid state transition).
- POST `/member/logistics/trips/:id/deliveries/:orderId` with the customer's six-digit `code`.
- GET `/member/logistics/seller-orders/:code?organizationId=...` shows publication status, registered pickup choices and assigned driver.
- POST `/member/logistics/seller-orders/:code/load?organizationId=...` with weightKg, volumeM3, pickupIndex, requiresRefrigeration.
- GET `/customer/orders/:code/delivery-code` authenticated by customer browser session; no cache.

Start Core, Service API and Service Panel from main (install panel Leaflet dependency) and Website from main. The Service Panel uses existing Core URL and SSO token. Map base tiles use OpenStreetMap; network access to tile host is needed. GPS is opt-in. The board limits current eligible rows to 300 and recent trips to 30. Monitor publication failures and inventory callback availability. Test with a real non-production MongoDB, approved producer and driver, and paid express/shared/weekly orders before production rollout; specifically test old duplicates/legacy plates and simultaneous claims across two processes.
