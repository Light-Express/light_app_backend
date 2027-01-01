# Module 06 – `payments` (Paystack)

App reference: `features/payments/api/payments.mock.ts`, `docs/SUBSCRIPTIONS.md`.
Env to add (zod, `src/config/env.ts`): `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` (required everywhere except `NODE_ENV=test`, where a
`FakePaystack` stands in; development and staging use Paystack's test keys).

## Endpoints

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/payments/verify` | auth | body `{ reference }` → verify now (the **only** way the app learns the result) |
| POST | `/webhooks/paystack` | `@Public()` | signed; idempotent |
| GET | `/me/cards` | auth | `SavedCard[]` |
| DELETE | `/me/cards/:id` | auth | **204** |

`/webhooks/paystack` must be excluded from the global rate limit and read the **raw body** (`rawBody: true` is already on in
`main.ts`; use `req.rawBody`).

```ts
// POST /payments/verify responses
{ status: 'SUCCESS', order?: Order, subscription?: Subscription }
{ status: 'FAILED', order?: Order }
{ status: 'PENDING' }                       // Paystack says not finished yet; app polls again
// SavedCard
{ id, last4, brand, expMonth, expYear }
```

## Tables

`payments`: `id, reference unique, user_id, kind payment_purpose enum(DELIVERY, FOOD_ORDER, SUBSCRIPTION, RENEWAL, TOP_UP), order_id null, plan_id null,
amount int (naira), status enum(INITIATED, SUCCESS, FAILED, ABANDONED, REFUND_PENDING, REFUNDED), save_card bool, channel,
paystack_id, paid_at, raw jsonb, created_at`.
`saved_cards`: `id, user_id, authorization_code (encrypt at rest), last4, brand, exp_month, exp_year, signature (unique per
user, to dedupe), created_at`. **Never store PAN/CVV.**
`webhook_events`: `id, provider, event_id/reference, type, received_at, processed_at` with a unique `(provider, event_id)` for idempotency.

`invoices`: `id, invoice_number (unique, LX-INV-000001 from invoice_number_seq), user_id → users, payment_id → payments
(unique: one invoice per payment), type payment_purpose, order_id?, amount, currency, billed_to_name, billed_to_email,
line_items jsonb, issued_at, email_status enum(QUEUED, SENT, FAILED), emailed_at, email_attempts, last_email_error`.
Names, email and lines are copied when the invoice is issued.

## Invoices and payment emails (`InvoicesService`)

- A successful payment queues an `invoices` job 20 s later (fixed job id, so a second announcement does nothing).
  The worker makes the invoice once: each drop and its price, then promo discount and Light Credit as negative
  lines; if they don't add up to what Paystack took, one line for the full amount. Its email goes on the `emails`
  queue tagged `invoice:<id>`, and the invoice row follows the email (`SENT` / `FAILED`).
- A failed payment (Paystack `failed`) or a reversed one (`reversed`) gets an email with its reference, once.
  An abandoned checkout gets nothing.
- Safety net (`payments.invoice-safety-net`, every 10 min): successful payments since `INVOICES_SINCE` with no
  invoice, or whose invoice email is still unsent after 30 minutes, are queued again. Off when `INVOICES_SINCE` is empty.
- Refunds and reversals after a successful payment are handled by support, by hand.

## `PaymentsService` (exported)

- `initiate({ userId, kind, amount, orderId?, planId?, saveCard?, cardId? })`: creates the `payments` row with reference
  `LX_<kind-prefix>_<random>` (`ORD`, `SUB`, `REN`, `TOP`), calls Paystack *initialize* (amount × 100 kobo, customer email
  from the user, `metadata: { kind, orderId, planId }`), returns `{ reference, amount, publicKey, accessCode }`. For
  `SAVED_CARD` use Paystack *charge authorization* instead and treat a successful charge as paid.
- `verify(userId, reference)`: payment must belong to the user (else **404 `PAYMENT_NOT_FOUND`**). If already `SUCCESS` return the
  stored result (**idempotent**: never activate or credit twice). Otherwise call Paystack *verify*; amount in kobo must equal
  `amount × 100` and currency NGN (else mark FAILED and alert). On success set `SUCCESS`, store card if `saveCard`
  (dedupe by `signature`), emit `payment.succeeded`; on `failed`/`abandoned` set FAILED/ABANDONED and emit `payment.failed`.
  Build the response by loading the order or subscription *after* listeners ran (use `await emitter.emitAsync`).
- `refund({ reference, amount })`: Paystack refund API (kobo), set `REFUND_PENDING`. Final `REFUNDED` arrives by webhook
  `refund.processed`. Refunds are partial amounts allowed.
- Both verify and webhook go through one `settle(reference, providerPayload)` method guarded by a row lock, so they cannot race.

## Webhook rules

1. Verify `x-paystack-signature` = HMAC-SHA512(rawBody, `PAYSTACK_SECRET_KEY`) with `timingSafeEqual`; mismatch → **401**
   and log; nothing else happens.
2. Insert `webhook_events` first; on unique violation return 200 immediately (duplicate delivery).
3. Handle `charge.success`, `charge.failed`, `refund.processed`, `refund.failed`. Unknown events → 200 ignored.
4. Always answer 200 within a few seconds once the event is stored; do heavy work inline in the transaction (fast) or queue it.

## Business rules

- The client **cannot** mark anything paid. Only a verified Paystack result does.
- Order payments: success → orders activates the order (listener on `payment.succeeded` where `kind = DELIVERY`).
- Subscription kinds are consumed by module 07.
- Saved cards are switched off for now (`SAVE_CARDS_ENABLED=false`): `saveCard` is ignored and no card is kept.
  Cards saved before still work until removed.
- Cards: `GET /me/cards` returns only the caller's. Deleting a card deletes the authorization (and calls Paystack deactivate
  if available). A card in use by a `PENDING_PAYMENT` order can still be deleted.
- A `PENDING_PAYMENT` order older than 30 min is abandoned by the orders job; if the user pays after that, the webhook sees
  an order that is `CANCELLED`: **auto-refund the full amount** and notify. Do not reactivate.
- Reconciliation job (module 12): every 10 min verify `INITIATED` payments between 2 and 30 min old.

## Tests

Unit: signature check (valid/invalid/tampered), kobo conversion, idempotent settle (call twice → one activation), amount
mismatch. E2E with `FakePaystack`: initiate → verify → order active; webhook duplicate; refund flow; failure keywords.

## Flip the app

`/payments/`, `/me/cards` → live (together with orders and subscriptions). The app's `paymentControl` test helper goes away.
