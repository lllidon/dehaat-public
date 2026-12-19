# Wallet & Finance Core v1

## Scope and design

Wallet is a modular Core capability with an API boundary for trusted commerce services. It is not a bank, payment gateway, or external settlement provider. Upstream systems must confirm payment/payout before calling posting endpoints.

- Wallet owners: customer, organization, driver, platform, external.
- Each wallet has exactly one financial unit; an owner may have multiple wallets, one per unit.
- Amounts are integer minor units. Floating-point monetary values are rejected. Each currency defines precision (0-6).
- Wallet snapshots expose available, reserved and credit-limit balances. A negative available balance is permitted only up to the configured credit limit.
- Posted documents and wallet transactions are append-only. Corrections use a compensating adjustment; historical documents are never edited or deleted.
- Every financial document is double-entry balanced independently for each currency.
- Currency conversion uses a stored rational rate (numerator/denominator) and integer arithmetic. The exact rate and resulting amount are stored on the document.
- Posting endpoints require an idempotency key. Reusing a key with a different payload is rejected.

## Ledger accounts

| Code | Account | Nature |
|---|---|---|
| 1000 | Cash/payment clearing | Asset |
| 1100 | FX clearing | Asset |
| 2100 | Wallet available | Liability |
| 2110 | Wallet reserved | Liability |
| 3900 | Adjustment clearing | Equity |

Wallet subaccounts are created per wallet and currency. System clearing accounts are created lazily. The chart of accounts can be expanded without changing wallet APIs.

## Supported postings

- Deposit: debit cash clearing, credit wallet available.
- Withdrawal request: reserve funds; on payout confirmation debit wallet reserved and credit cash clearing. Rejection releases the reserved amount.
- Same-unit transfer: debit source wallet, credit destination wallet.
- Reserve: debit available, credit reserved.
- Release: debit reserved, credit available.
- Capture: debit reserved, credit cash clearing.
- Positive adjustment: debit adjustment clearing, credit wallet available.
- Negative adjustment: debit wallet available, credit adjustment clearing.
- FX transfer: a balanced source-currency journal to FX clearing and a separate balanced target-currency journal from FX clearing.

Withdrawal requests reserve funds immediately. Finance staff mark them paid only after the external payout is confirmed, or reject them to release the reservation. Paid withdrawal review requires an external payout reference.

## Standalone MongoDB compatibility

No MongoDB replica set or multi-document transaction is required. Each wallet has an atomic operation lock and a last-applied-operation marker. A durable idempotent operation record is created before balances are changed. Wallet changes are applied one document at a time while locks are held; journal documents and wallet subledger entries are then written idempotently. If the process stops mid-operation, the operation remains pending and locked. On service startup, pending operations are retried; callers can also retry the original request with the same idempotency key and payload. Finance administrators can inspect pending operations through the panel API.

This is a pragmatic standalone-safe posting workflow. For high-volume financial settlement, migrate the module to a dedicated ledger service and transactional datastore while preserving API contracts and document identifiers.

## Default financial units

The seed script creates:
- KARSA: internal Dehaat credit unit, zero decimal places, base unit.
- IRR: Iranian rial, zero decimal places.
- TOMAN: toman, zero decimal places.

It also seeds the fixed denomination conversion 10 IRR = 1 TOMAN in both directions. KARSA exchange rates are deliberately not invented; configure them through the panel after the business policy is approved.

Run `npm run seed:core` to seed currencies and fixed denomination rates. Existing currency definitions and exchange rates are not overwritten.

## API

Panel (JWT + platform-admin role + granular access):
- `GET/POST /api/panel/wallets`
- `GET /api/panel/wallets/:id`
- `GET /api/panel/wallets/:id/transactions`
- `GET /api/panel/wallets/:id/reconciliation`
- `POST /api/panel/wallets/:id/deposits`
- `POST /api/panel/wallets/transfers`
- `POST /api/panel/wallets/:id/adjustments`
- `PATCH /api/panel/wallets/:id/credit-limit`
- `PATCH /api/panel/wallets/:id/status`
- `GET/POST/PATCH /api/panel/wallets/currencies`
- `POST /api/panel/wallets/exchange-rates`
- `GET /api/panel/wallets/withdrawals`
- `POST /api/panel/wallets/withdrawals/:id/review`
- `GET /api/panel/wallets/documents` and `/documents/:id`
- `GET /api/panel/wallets/trial-balance`
- `GET /api/panel/wallets/pending-operations`

Trusted server-to-server (header `x-core-integration-key`):
- `POST /api/integration/wallets`
- `GET /api/integration/wallets/owner/:ownerType/:ownerId/:currencyCode`
- `POST /api/integration/wallets/:walletId/deposits`
- `POST /api/integration/wallets/:walletId/reservations`
- `POST /api/integration/wallets/:walletId/reservations/release`
- `POST /api/integration/wallets/:walletId/reservations/capture`
- `POST /api/integration/wallets/:walletId/withdrawals`
- `POST /api/integration/wallets/transfers`
- `POST /api/integration/wallets/exchange-transfers`

All posting requests require a unique `idempotencyKey`. The amount is provided as `amountMinor`, not a decimal float. With a precision of 2, 12345 represents 123.45 units.

## Marketplace order references

All order-related Wallet operations must use the canonical Dehaat order code, not a tenant-local order ID:

- `referenceType: marketplace_order`
- `referenceId: DYYMMNNNNNN` (the exact `orderCode`)
- stable idempotency keys per operation, for example `order:D0509000001:payment:reserve:v1`, `order:D0509000001:payment:capture:v1` or `order:D0509000001:payment:release:v1`.

The order panel reads immutable Wallet financial documents and wallet subledger transactions by this reference. A compound reference index supports efficient lookup. OrderMeta records payment lifecycle/status and provider references; it must not duplicate debit/credit journal lines. A payment status may become paid only after the trusted payment provider has confirmed it and the corresponding Wallet posting policy has succeeded.

## Financial document integrity

Every posted document stores a unique document number, operation ID, idempotency key, document type, actor, reference, timestamp, currency totals and immutable debit/credit lines. Each line stores account identity, unit, debit and credit minor amounts. The service validates per-currency balance before posting.

The wallet statement is a subledger projection of immutable wallet transactions. Reconciliation compares available/reserved snapshots with the wallet's ledger account balances. Trial balance groups journal lines by unit and account.

## Customer wallet funding

The customer wallet is provisioned in IRR when the authenticated customer opens the wallet. Customer endpoints are cookie-session scoped; a customer ID or wallet ID supplied by the browser is never used to choose another owner's wallet.

- `GET /api/customer/wallet`: balance snapshot and currency metadata.
- `GET /api/customer/wallet/config`: public card-to-card destination details and enabled funding methods.
- `GET /api/customer/wallet/transactions`: append-only wallet statement.
- `GET /api/customer/wallet/topups`: card-transfer and gateway top-up request status.
- `POST /api/customer/wallet/card-transfers`: submit bank, sender-card last four digits, bank reference, transfer time and amount. This creates pending evidence only; it does not credit the wallet.
- `POST /api/customer/wallet/gateway`: create a Zarinpal v4 payment request. A successful browser redirect is not proof of payment.
- `GET /api/customer/wallet/gateway/callback`: server-to-server verification against the provider followed by an idempotent wallet deposit.
- `GET /api/panel/wallets/deposit-requests` and `POST /api/panel/wallets/deposit-requests/:id/review`: finance review of card-transfer evidence. The submitter cannot review their own request.

Every approved card transfer and verified gateway payment creates a balanced immutable Wallet document with a unique idempotency key. A request reference cannot be reused for a second card-transfer submission. The wallet balance changes only after the review or provider verification succeeds.

The current gateway adapter is Zarinpal v4 and accepts IRR integer amounts. Configure `ZARINPAL_MERCHANT_ID`, `ZARINPAL_SANDBOX`, and a publicly reachable `WALLET_GATEWAY_CALLBACK_URL`. Configure `CUSTOMER_WALLET_RETURN_URL` and the `WALLET_CARD_TO_CARD_*` destination fields separately. With missing credentials, the gateway method remains unavailable rather than simulating a payment.

## Producer marketplace sales (IRR)

- The default operational producer wallet is organization-owned **IRR**. Existing KARSA wallets, credit limits and transactions remain unchanged; KARSA is reserved for a future phase. No conversion is performed.
- On a trusted final B2C pickup or logistics delivery, the Orders state records a durable pending settlement. Only a fully delivered, fully paid, non-refunded prepaid IRR wallet sale with a matching posted customer capture is eligible.
- The producer receives the stored seller merchandise subtotal, not freight or tax. Orders with a nonzero platform fee or discounts that reduce paid merchandise below the seller subtotal require finance reconciliation rather than an invented allocation.
- New wallet checkout posts one `marketplace_payment` document: debit customer available IRR, credit the per-order liability `system:marketplace-order:<orderCode>`. It must have a posted operation and matching customer wallet debit transaction before payment status may become paid. The original cash remains held by the platform; no reserve/capture gap is introduced.
- At verified final delivery, `producer_sale_settlement` debits that exact order liability and credits producer available IRR for the seller merchandise subtotal. Freight/tax/other undistributed entitlements remain in the liability for explicit financial allocation. Legacy posted reserve/capture records are verified and use their original clearing account; they must never be charged again.
- Both commands use stable order-specific operation keys. Group checkout retries verify each payment rather than relying on current available balance or a paid status flag. No credit limit is used to pay a prepaid order. The smoke suite checks customer and producer balances before/after both commands and duplicate retries.
- Pending settlements are recovered at startup and once per minute. A delivery remains a delivery even if posting is pending. Repeated confirmation/recovery cannot issue another settlement with the same order key.
- Historical deliveries without a settlement marker are not bulk credited: a platform administrator with payment-review access can call `POST /api/panel/orders/:orderCode/producer-settlement/retry` after reviewing the order financial history. Existing order-linked producer credits block automatic posting to avoid double payment. Refunds after posted settlement and non-wallet sales require a separate financial policy.
