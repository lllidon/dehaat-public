# Notification center v1

Core is the canonical notification store. Business API proxies notifications using the server-validated tenant and authenticated actor; the browser cannot specify recipient organization or actor identities. The admin inbox is restricted to platform administrators. Read state is per user and per audience; marking another user's or organization's notification is prohibited. The inbox is paginated, shows the independent unread total, and supports read-one/read-all. Notification references lead to the relevant operations section of each panel.

## Event matrix

| Canonical source | Event | Audience |
| --- | --- | --- |
| Ready order | Newly registered order | Seller organization (legacy tenant fallback); administrators if no valid seller identity |
| Applied order event | Cancelled, rejected, return requested | Seller organization and platform administrators |
| Applied payment/shipment/refund event | Payment or shipment failed; refund requested or failed | Platform administrators |
| Account upgrade request | Submitted, including amendment | Platform administrators |
| Producer catalog request | Submitted | Platform administrators |
| Producer profile | Submitted for review | Platform administrators |
| Product review | Submitted for moderation | Platform administrators |
| Order payment transaction | Payment evidence submitted | Platform administrators |

An order is considered registered only after Core has persisted its items and ready state. Orders still in the creating state and unapplied/rejected meta transitions do not generate notices. Seller organization identity is the existing canonical seller organization, not the buyer. Core's validation already splits multi-seller checkouts into seller-specific orders.

## Reliable creation and rollout

The background projector checks durable source records every five seconds, processes bounded batches and upserts deterministic notification IDs per event and audience. It sets a private source processing marker only after all intended notifications are written. Interrupted projection is retryable on restart; concurrent replicas cannot create duplicate IDs or clear read state. The initial activation date is stored once in Core; pre-activation historical orders and events are not replayed automatically. Profile submission uses its submission timestamp to distinguish later resubmissions. Like other mutable workflows, an intermediate profile submission superseded before a projector scan is not separately replayed.

## External channel preferences (configuration only)

Business users with invoice-read permission can store their individual SMS, push, and social-channel opt-in preferences for their current organization. All default off. The internal inbox remains enabled. This release does not send SMS, request browser notification permission, register push subscriptions, connect social accounts, or create any webhooks, credentials, provider jobs or delivery attempts.

## Interfaces

- Core panel: GET /panel/notifications?page=1&unread=false; POST /panel/notifications/:id/read; POST /panel/notifications/read-all.
- Business panel through Business API: GET /notifications; POST /notifications/:id/read; POST /notifications/read-all; GET and PUT /notifications/preferences. The latter accepts three boolean values: sms, push, social.
- Internal Core: /integration/notifications/:organizationId/:readerId, same suffixes, protected by CoreIntegrationGuard. The Business API must have its existing Core integration credential configured.
- Both panels poll every 15 seconds while visible and refresh on interaction. Background projection adds normal eventual-consistency latency.

No changes to wholesale, driver dispatch, settlement, or external delivery workflows are introduced.
