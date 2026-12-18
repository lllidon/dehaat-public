# Product Reviews and Seller Reputation

## Ownership and identity

Core owns the canonical review record because it owns the canonical customer identity, catalog product identity and marketplace order history. The website is a consumer of the public and customer APIs; the Core panel is the moderation surface. Producer Service and Business remain owners of offers, prices and inventory and do not own review records.

A review is created against one immutable, delivered customer order line. The client never supplies a product or seller identity. Core resolves all review references from the order and line snapshots:

- orderItemId is unique, so one purchased order line can receive at most one review.
- productId points to the shared catalog product (a purchased variant is normalized to its master product).
- sellerType and sellerId come from the seller snapshot on the seller-specific order.
- sellerOrganizationId and sellerTenantId come from the immutable order-line snapshot.

This is intentional: the same catalog product can have reviews from several producers and businesses. Its product page aggregates approved reviews across sellers, while each seller page filters by the exact seller type and seller ID. A review is never copied to another seller merely because that seller offers the same product.

## Eligibility

Only an authenticated, active customer can submit a review. The customer must own the canonical order, the order must be ready, and the order/line must have reached delivery. Cancelled and fully returned lines are not reviewable. Partial deliveries are eligible only for lines with a positive delivered quantity that has not been returned.

The customer submits orderCode, lineNo, rating and review content only. Core ignores client-supplied product or seller identifiers because none are accepted by the DTO.

## Review content and moderation

A review contains a 1–5 overall rating, title, body, up to five positive points, up to five negative points, a recommendation flag and an anonymity choice. Reviews begin in pending_review and are excluded from every public feed and aggregate until an administrator approves them.

Anonymous reviews retain the private customer ID for purchase verification and customer history, but do not store the customer's name snapshot and display as خریدار ناشناس. Admin moderation and edits are audited with bounded history arrays.

## API

- GET /api/customer/reviews/purchases — delivered order lines belonging to the current customer, with any existing review state.
- POST /api/customer/reviews — create one pending review for an owned, delivered order line.
- GET /api/public/reviews/products/:productId — approved product reviews and aggregate rating across all sellers.
- GET /api/public/reviews/sellers/:sellerType/:sellerId — approved reviews for one exact producer or business across its products.
- GET /api/panel/product-reviews — moderation queue and search.
- PATCH /api/panel/product-reviews/:id — audited administrative content edit.
- POST /api/panel/product-reviews/:id/moderate — approve, reject, hide or return to queue.

The Core panel endpoints require a platform-admin role.
