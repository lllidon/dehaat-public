# Order Operations and Payment Review

## Operating model

The Core panel reads the canonical order aggregate from `/panel/orders`. The order itself and its item snapshots are immutable commercial records; current lifecycle state is projected in `orderMeta`, and status changes are appended as events. The panel does not maintain a second copy of an order.

- Order detail is loaded from `GET /panel/orders/:orderCode`.
- Lifecycle history is loaded from `GET /panel/orders/:orderCode/meta/events`.
- Posted wallet/accounting documents and wallet transactions are loaded from `GET /panel/orders/:orderCode/financial`.
- Submitted payment evidence is loaded from `GET /panel/orders/:orderCode/payments`.

## Branch and zone scope

Every panel endpoint first applies the same order-scope assertion as the order list:
- Platform and customer administrators have global scope.
- Zone managers can access orders in their assigned zone, including orders resolved through a customer whose zone is known.
- Branch staff can access only orders assigned to their branch.
- An order without a branch is not visible to branch staff until a zone manager assigns it.

Payment submission, review, detail, history, and financial document requests all pass through this scope assertion. Knowing an order code or payment transaction ID does not grant access.

## Lifecycle controls

Order, payment, fulfillment, shipment and refund statuses remain separate dimensions. The panel does not force an order to delivered or closed and does not impersonate the seller or assigned logistics actor.

The panel may cancel an order only while its order status is one of:
- `pending_acceptance`
- `accepted`
- `preparing`
- `ready_for_dispatch`

After transport assignment or start, cancellation is blocked. Seller, fulfillment and logistics integrations remain responsible for their own lifecycle events. Every permitted panel cancellation uses the existing idempotent order-meta event pipeline and requires an audit reason.

## Manual payment evidence and approval

Manual evidence is supported for `bank_transfer`, `pay_on_delivery`, and `other` payment methods. Online gateway and wallet payments are confirmed by their trusted provider/service integration and cannot be manually marked paid from the panel. Pay-on-delivery and after-delivery terms cannot be registered or approved until delivery is recorded.

A payment transaction stores:
- Order code and immutable order ID
- Method, amount in integer currency minor units, and currency code
- Unique transaction reference and idempotency key
- Bank, payer, payment date, optional receipt URL, and submitter
- Review status, reviewer, review time, and mandatory review note

Transactions begin as `pending`. Sales users with `order.payment.submit` may register evidence; finance users with `order.payment.review` may approve or reject it. The submitter cannot review their own transaction, even if they also hold a global administrator permission. Approval is serialized per order using a short-lived lock on the order-meta state record, so concurrent reviews cannot over-collect the order. A stale lock can be reclaimed after two minutes if a process crashes.

Approved payment amounts may be partial, but their cumulative amount cannot exceed the order total. The order's payment projection becomes `partially_paid` until the approved total reaches the order total, then becomes `paid`. Rejected evidence does not alter the payment projection. Every approval that changes the projection is recorded through the existing append-only order-meta event pipeline; each payment record separately preserves its review audit.

The transaction reference is unique per payment method, and submission uses an idempotency key plus a request fingerprint. Duplicate requests with the same key and payload return the existing record; a reused key with different details is rejected.

## Accounting boundary

The order financial endpoint displays only posted Wallet financial documents and wallet transactions linked by the canonical order reference. Those documents are immutable; corrections must use the Wallet service's supported reversal/adjustment workflows rather than editing historic lines.

Manual payment approval verifies the submitted receipt and updates the order payment projection. It deliberately does **not** create a Wallet journal entry by itself. A bank receipt is not proof that cash has been reconciled to a platform cash/bank account, and the Core Wallet module does not currently define the correct cash-clearing account mapping for these manual order payments. A real ledger posting must be created by the trusted payment/bank integration or a separately authorized accounting workflow, with balanced debit/credit lines, source reference, idempotency key and reconciliation evidence.

The panel therefore distinguishes:
1. Submitted and reviewed payment evidence.
2. Posted Wallet transactions.
3. Immutable accounting documents.

A reviewed payment without a posted document remains visible as reviewed evidence, not as a fabricated ledger posting.

## Panel permissions

- `order.read`: list and inspect orders.
- `order.manage`: request pre-dispatch cancellation.
- `order.assign`: zone manager order-to-branch assignment.
- `order.financial.read`: view payment records, wallet transactions and posted financial documents.
- `order.payment.submit`: register manual payment evidence; granted by default to the sales staff role.
- `order.payment.review`: approve/reject manual payment evidence; granted by default to the finance staff role.

The core seed script creates both permissions, adds `order.payment.submit` and financial read access to existing active sales assignments, and adds `order.payment.review` to existing active finance assignments. Managers can subsequently reduce an assignment's permissions through the staff-management workflow.

## Printing

The panel's print action generates an A4 order report from the persisted order and line-item snapshots. It is a print view, not a tax invoice or a substitute for an issued accounting document.
