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

## Driver workspace visibility and legacy dossiers

The driver workspace opens directly on the logistics board when the approved driver role is available. The market list is independent of the legacy Service assignment/listing APIs and map tile availability. The board returns aggregate availability counts for the driver's approved **destination provinces**: published ready requests, canonical paid ready orders awaiting publication, and currently compatible requests. Counts do not reveal customer or order identifiers for unpublished/incompatible loads. A published regional request can still be excluded by pickup coverage, city, vehicle class, weight, volume, cold chain, or changed canonical state. Recovery batches are scoped to the driver's destination provinces; a bad historical order is deferred without blocking unrelated loads.

Legacy approved province names are resolved against exact active geography entries without granting any new coverage. Ambiguous/unrecognized entries require a correction of the central driver dossier. A missing historical driver map pin does not hide otherwise compatible orders: distance to pickup is unknown, no combined offers are produced, and one order may be accepted using the actual pickup as the route start (the route excludes the driver's travel to pickup). Optional current GPS adds ranking and combined suggestions; it never expands approved geographic coverage. License, insurance, capacity, approved territory and suspension checks still apply. Larger permitted vehicle classes may carry small parcels subject to all remaining fit constraints.

For older orders without saved offer coordinates, automatic publication can use a sole verified producer pickup location; multiple/contradictory locations require explicit producer confirmation. Missing packed weight or volume still requires a genuine producer declaration. After the seller marks a platform-delivery order ready, the panel opens the order's logistics details, where the producer sees publication status or the exact missing data. No order needs to be re-created due only to a missing publication.

## Vehicle type consistency

Central driver permit submissions and the logistics board now use the same vehicle classification. Legacy `sedan`, `refrigerated-truck` and `tractor_trailer` resolve to `car`, `refrigerated_truck` and `semi_trailer` respectively, without changing an existing approved dossier or its coverage. The central form also supports `refrigerated_van`. Unknown values (including `other`) must be corrected by the driver and reviewed; pending dossiers with an unknown vehicle type cannot be approved. The Service panel displays the normalized vehicle type. These mappings do not waive capacity, licensing, geographic, refrigeration or suspension checks.

## Regional availability and legacy publication recovery

The driver board shows the approved destination provinces by name and separate counts for paid orders in preparation, orders whose shipment transition is incomplete, orders awaiting publication, published loads and compatible loads. Incompatibility counters are aggregate signals scoped to the approved destination provinces, may overlap, and never expose an unassigned order's identity or customer details. An empty list does not imply a missing order: a producer must finish the canonical ready transition and register any missing physical load data. A producer can retry an incomplete shipment transition from order details.

Old integration projections lacking marketplace metadata or the delivery-code nonce are recovered lazily only if the canonical order ID, destination, payment, ready state and existing transport metadata agree and the row is still unassigned. The update is conditional, preserves the load and does not create duplicates. An unmatched legacy projection requires operator review; it is not offered to drivers. A newly issued customer delivery code is available only in transit. Neither geography nor capacity is expanded to make a load visible.

## Temporary read-only visibility diagnostic

The driver workspace now has a separate **unfiltered diagnostic** view (`GET /api/member/logistics/diagnostic?orderCode=D...`). It reads the canonical `orders`, `orderMeta` state, and `logistics_requests` collections independently of market eligibility; it does not call publication, claim or trip APIs. The optional exact order code also detects an orphaned state/request in explicitly enabled local mode. Without a code the newest 50 canonical orders are shown. Each criterion can be toggled locally in the browser, with all filters off by default. Raw province/city codes, canonical status, payment, shipment, publication presence and load compatibility are shown. No customer name, address, phone, exact coordinates, order totals, Mongo identifiers or delivery-code secrets are returned.

The diagnostic route still requires an active `service.driver.access` grant and service audience. By default, it is scoped to the driver's own producer organizations with both an active membership and `service.listing.manage`. For private local testing across accounts, set `LOGISTICS_DIAGNOSTICS=true` in Core's environment and ensure `NODE_ENV` is not `production`, then restart Core. Do **not** enable this in a shared/deployed environment. Production ignores the flag. Remove the flag after testing. All market and actual acceptance rules remain unchanged.

## کد تأیید تحویل سفارش مشتری

در ارسال با ناوگان دهات، صفحه سفارش‌های مشتری کد شش‌رقمی را پس از شروع حمل (`in_transit`) نشان می‌دهد. Core مالکیت سفارش را هنگام نمایش کد و انتساب سفر را هنگام ثبت کد توسط راننده بررسی می‌کند. این زمان‌بندی با نمایش کد بلافاصله پس از تأیید سفارش متفاوت است. برای نمایش زودتر، صدور کد باید به تأیید سفارش و پرداخت منتقل شود و ثبت آن همچنان فقط هنگام تحویل مجاز باشد.

برای تحویل حضوری (`customer_pickup`)، جریان پیشنهادی:

1. پس از تأیید سفارش و پرداخت، Core برای همان سفارش کد شش‌رقمی صادر می‌کند و آن را فقط به خریدار سفارش نشان می‌دهد.
2. هنگام دریافت کالا، مشتری کد را به تولیدکننده می‌دهد. تولیدکننده پس از آماده‌شدن سفارش، کد را از فضای کاری سازمان فروشنده ثبت می‌کند. Core عضویت و مجوز ثبت‌کننده و تعلق سفارش به همان سازمان را بررسی می‌کند.
3. Core تعداد تلاش‌ها را محدود می‌کند. در صورت تطابق کد، مصرف کد و ثبت تحویل در یک عملیات انجام می‌شوند. کد اشتباه، کد سفارش دیگر و کد سفارش لغوشده نباید وضعیت سفارش را تغییر دهند.

معیار پذیرش شامل نمایش کد به خریدار پس از تأیید برای هر دو روش، رد ثبت از حساب غیرمجاز، رد کد اشتباه و تکمیل سفارش فقط یک‌بار با کد معتبر است.
