# Module 05 – `orders`

The core module. Read `docs/BACKEND_PLAN.md` §5 (lifecycle) and §6 (events/interfaces) first.
App reference: `features/ordering/api/ordering.mock.ts`, `features/orders/api/orders.mock.ts`,
`features/orders/utils/orderStatus.ts`, `shared/utils/schedule.ts`, `shared/api/mock/orderEngine.ts`.

## Endpoints (all require auth, role CUSTOMER)

| Method | Path | Notes |
| ------ | ---- | ----- |
| POST | `/orders/quote` | body `QuoteRequest` → `Quote` (200) |
| POST | `/orders` | multipart (`payload` + optional `package_photo`) → **201** `{ order, payment, credit? }` |
| GET | `/orders` | `tab=active\|all\|scheduled\|completed\|cancelled` (default `active`), `page` → `Page<Order>` |
| GET | `/orders/:id` | `Order` |
| POST | `/orders/:id/cancel` | body `{ reason?: string }` → updated `Order` |
| POST | `/orders/:id/rating` | `{ stars: 1-5, tags?: string[], comment?: string }` → `{ ok: true }` |
| POST | `/orders/:id/app-feedback` | `{ message }` → `{ ok: true }` |
| POST | `/orders/:id/issues` | multipart, creates a support ticket (delegates to `support`) → `{ ticketNumber }` |
| GET | `/orders/:id/receipt` | `{ order }` plus `receiptNumber`; PRD only, app builds its receipt locally. Low priority |

Another user's order id → **404 `NOT_FOUND`**.

## Shapes

```ts
interface QuoteRequest {
  deliveryType: 'STANDARD'|'EXPRESS';
  pickup: { lat: number; lng: number; address: string };
  dropoffs: { clientId: string; lat: number; lng: number; address: string }[];   // 1..maxDrops
  promoCode?: string;
}
interface Quote {
  quoteId: string; expiresAt: string; deliveryType: DeliveryType;
  stops: { clientId: string; sequence: number; distanceKm: number; price: number }[];   // sorted nearest first
  subtotal: number; discount: number; total: number; currency: 'NGN'; etaMinutes?: number;
  planApplied?: { code: PlanCode; name: string };   // Standard + live plan only
}
```

`POST /orders` payload (JSON part named `payload`):
```ts
{
  quoteId: string;
  pickup: { address, lat, lng, contactName, contactPhone };
  dropoffs: { clientId, address, lat, lng, contactName, contactPhone, notes? }[];   // must match the quote's clientIds exactly
  package: { category, size: 'SMALL'|'MEDIUM'|'LARGE', description, fragile: boolean, declaredValue? };
  scheduledFor?: string;      // ISO; omit for ASAP
  payment: { type: 'PAYSTACK', saveCard?: boolean } | { type: 'SAVED_CARD', cardId } | { type: 'PAY_ON_DELIVERY' } | { type: 'CREDIT' };
  promoCode?: string;         // optional; the quote already carries it
}
```
Package categories: `Documents, Clothing, Electronics, Food, Gift, Marketplace item, Other`.

`Order` response (camelCase, exactly this; copy `domain.ts`):
```ts
interface Order {
  id; code /* "LX-10293" */; status: OrderStatus; deliveryType; scheduledFor: string|null; createdAt;
  package: PackageDetails;                       // photoUri → URL of the stored photo
  stops: OrderStop[];                            // index 0 = pickup (sequence 0), then drops by sequence
  subtotal; discount; total; paymentStatus: PaymentStatus; paymentMethod?: string;
  creditUsed?; creditReturned?;
  rider: Rider | null; riderLocation: RiderLocation | null; etaMinutes?;
  events: OrderEvent[]; refund?: { status: 'REFUND_PENDING'|'REFUNDED'; amount };
  rating?: { stars; tags: string[]; comment? }; appFeedback?; cancelReason?; trackingToken; closedAt?;
}
interface OrderStop { id; type: 'PICKUP'|'DROPOFF'; sequence; address; lat; lng; distanceFromPickupKm; price; contactName; contactPhone;
  notes?; status: StopStatus; deliveryOtp?; podPhotoUrl?; receivedBy?; completedAt?; failReason? }
interface Rider { id; name; phone; photoUrl: string|null; vehicle; plateNumber; rating }
interface RiderLocation { lat; lng; heading?; at }
interface OrderEvent { id; status: OrderStatus|StopStatus; stopId?; label; createdAt }
```

## Tables

`quotes` (`id, user_id, request jsonb, result jsonb, expires_at, used_at null`),
`orders` (`id, code unique, user_id, status, delivery_type, scheduled_for, package jsonb or columns, subtotal, discount, total,
payment_status, payment_method, credit_used, credit_returned, rider_id null, eta_minutes, cancel_reason, tracking_token unique,
tracking_expires_at, closed_at, app_feedback, promo_id null, version int for optimistic concurrency, created_at, updated_at`),
`order_stops` (`id, order_id, type, sequence, address, lat, lng, distance_from_pickup_km, price, contact_name, contact_phone,
notes, status, delivery_otp_hash + delivery_otp_enc, pod_photo_url, received_by, completed_at, fail_reason`),
`order_events` (`id, order_id, stop_id null, status, label, created_at`, indexed `(order_id, created_at)`),
`order_ratings` (`order_id unique, stars, tags text[], comment, created_at`).
Order codes: `LX-` + a sequence starting at 10000 (Postgres sequence `order_code_seq`).

## Quote rules (`POST /orders/quote`)

1. 1..`maxDrops` (5) drops else **422 `NO_DROPOFFS`** / **`MAX_DROPS_EXCEEDED`**.
2. Pickup and every drop inside the service area (circle, `AppSettingsService`) else **422 `OUT_OF_SERVICE_AREA`**
   ("We don't deliver here yet").
3. A drop within 15 m of the pickup → **422 `DROP_SAME_AS_PICKUP`**.
4. Distance per drop via `DistanceService.drivingKm(pickup, drop)`; sort **ascending by distance** (stable; ties keep input
   order); `sequence = index+1`; `price = PricingService.dropPrice(effectivePricing(userId), type, sequence)`.
5. Promo via `PricingService.applyPromo`; invalid promo → discount 0 (the quote still succeeds).
6. `etaMinutes`: EXPRESS 45, STANDARD 150. `planApplied` only for STANDARD with a live plan.
7. Persist the quote; `expiresAt = now + 10 min`.

## Create rules (`POST /orders`) – one `@Transactional()` unit

1. Load the quote: must belong to the user, unused, unexpired, else **410 `QUOTE_EXPIRED`** ("Prices changed. Please review your
   order again."). The `dropoffs[].clientId` set must equal the quote's. Never recompute prices from the client body.
2. `scheduledFor` (if present): ≥ now + 1 h, ≤ now + 7 days, inside operating hours in `Africa/Lagos` (07:00–21:00
   inclusive) else **422 `INVALID_SCHEDULE`** with the same messages as the app's `validateSchedule`.
3. Phones: `+234[789][01]\d{8}` (reuse `PhoneField`). Reject `declaredValue < 0`.
4. Generate a **6-digit `deliveryOtp` per drop** (`crypto.randomInt`). Store a hash for verification and an encrypted/plain copy so
   the **sender** can read it back in `GET /orders/:id`. The OTP is **never** returned to the rider API and never in tracking.
   Also deliver it to the recipient by SMS (`NotificationsService.sendSms` interface; log driver for now).
5. Status starts `PENDING_PAYMENT`, `paymentStatus` `INITIATED`, event "Order placed".
6. Payment branches:
   - `PAYSTACK` / `SAVED_CARD`: `PaymentsService.initiate(...)` → return `{ order, payment: {reference, amount, publicKey,
     accessCode} }`. Order stays `PENDING_PAYMENT` until `payment.succeeded`. `saveCard` is stored on the payment.
   - `PAY_ON_DELIVERY`: only if `featureFlags.payOnDelivery`, else **403 `PAY_ON_DELIVERY_DISABLED`**. Activate immediately,
     `payment: null`.
   - `CREDIT`: subscribers only (**403 `NOT_SUBSCRIBED`**; **422 `INSUFFICIENT_CREDIT`** when balance is 0).
     `applied = min(balance, total)`; `CreditService.hold(...)`; set `creditUsed`. If `applied === total` activate immediately,
     `payment: null`, `credit: { applied, remainder: 0 }`. Otherwise initiate Paystack for `remainder` and return
     `credit: { applied, remainder }`. `paymentMethod` = `Light Credit` or `Light Credit + Paystack`.
7. **Activate** = `transition(order, scheduledFor ? 'SCHEDULED' : 'SEARCHING_RIDER')`, emit `order.activated`, notify
   ("Order confirmed"). `paymentMethod` labels: `Paystack`, `Visa •••• 1234` for saved cards, `Pay on delivery`.
8. Mark the quote used; write the promo redemption.
9. Optional `package_photo` file → storage module 12 (until then ignore with a warning, never 500).

## Listing and reading

`tab` mapping (`tabFor`): `SCHEDULED` → scheduled; `COMPLETED`/`PARTIALLY_COMPLETED` → completed; `CANCELLED` → cancelled;
everything else (`PENDING_PAYMENT`, `SEARCHING_RIDER`, `UNASSIGNED`, `RIDER_ASSIGNED`, `AT_PICKUP`, `IN_TRANSIT`) → active;
`all` = no filter. Sort `created_at desc`. Page size 10, `hasMore = page*10 < total`.
`GET /orders/:id` embeds events (asc), rider (join), the latest rider location, stops with OTPs for the owner.

## Cancel (`POST /orders/:id/cancel`)

Per the policy table in the plan §5, else **409 `CANCEL_NOT_ALLOWED`** (message: "This order was picked up, so it can only be
cancelled by support." for IN_TRANSIT; generic otherwise). In one transaction:
- status → `CANCELLED` via `transition`, `cancelReason`, `closedAt`, event "Order cancelled".
- Fee `f` = 0 or `cancellationFee`. The fee is kept **out of what was paid for the order** (the credit hold first, then the
  card payment), never out of the rest of the Light Credit balance:
  `feeFromCredit = min(f, creditUsed)`, `feeFromCard = f − feeFromCredit`,
  `cardLeft = max(0, (total − creditUsed) − feeFromCard)` when the card payment succeeded, else 0.
- Credit hold: `CreditAccount.release(userId, orderId, feeFromCredit)`. Credit never goes back to a bank.
- **With a fee and a Light plan** (`CreditAccount.balance` is not null): nothing goes back to the card.
  `CreditAccount.returnToCredit(userId, order, cardLeft)` adds the card part to Light Credit;
  `creditReturned = (creditUsed − feeFromCredit) + cardLeft`; `paymentStatus` stays `SUCCESS`.
- **Free cancellation, or no Light plan:** `creditReturned = creditUsed − feeFromCredit`; `refund = cardLeft` goes back to the
  card via `PaymentsService.refund(...)`; set `paymentStatus = REFUND_PENDING`, `refund = {status, amount}`; it becomes
  `REFUNDED` when the Paystack refund webhook arrives.
- Never refund `PAY_ON_DELIVERY` (nothing was paid). Release the promo redemption if the order was never paid.
- Notify the customer (copy in the app mock: "Order LX-… cancelled. ₦X refund started." / "returned to your Light Credit").
- Idempotent: cancelling an already-cancelled order returns it unchanged (200).

## Rating / feedback / issues

- Rating: only `COMPLETED`/`PARTIALLY_COMPLETED` with a rider, within **7 days** of `closedAt`, once only
  (**409 `ALREADY_RATED`**; outside window **409 `RATING_WINDOW_CLOSED`**). `stars` 1–5, `tags` ≤ 5 short strings, `comment`
  ≤ 500. Update the rider's running average rating (module 08).
- App feedback: once per order (**409 `ALREADY_SENT`**), non-empty ≤ 1000 chars.
- Issues: creates a `support_tickets` row linked to the order (call `SupportService.createFromOrder`), returns
  `{ ticketNumber }`. Attachments: `photos` file parts, max 5, 5 MB each.

## Background jobs (see module 12)

- `abandon-unpaid-orders` every minute: `PENDING_PAYMENT` older than **30 min** with paymentStatus INITIATED → `ABANDONED`
  payment, order `CANCELLED` ("Payment not completed"), release any credit hold.
- `release-scheduled-orders` every minute: `SCHEDULED` where `scheduledFor − 30 min ≤ now` → `SEARCHING_RIDER`.
- `expire-quotes` hourly: delete quotes older than 1 day.

## Tests

Unit: quote pricing with 1/3/10 drops both types, plan rates, sorting ties, schedule validation edges (exactly 1 h, 7 d,
06:59, 21:01), cancel-fee split matrix (credit-only, card-only, mixed, free), `tabFor`, rating window. E2E: quote → create
(Paystack) → simulate `payment.succeeded` → list tabs → cancel; cross-user 404; quote reuse and expiry → 410.

## Flip the app

With `payments` and `subscriptions/credit` (see plan §8): add `/orders`, `/payments`, `/webhooks`… and delete
`ordering.mock.ts`, `orders.mock.ts`, `orderEngine.ts` usage and `seedOrders` adoption (`adopt()` in `db.ts` stops seeding orders).
