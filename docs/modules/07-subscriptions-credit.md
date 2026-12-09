# Module 07 – `subscriptions` and `credit` (Light plans)

Port of the app's `shared/api/mock/{creditEngine,subscriptionEngine}.ts` and `features/subscription/api/*.mock.ts`. **Read
those files; this spec summarises them.** Product doc: app `docs/SUBSCRIPTIONS.md`.

Light Credit is **not a wallet**: it cannot be withdrawn, transferred or refunded to a bank. Only subscribers see credit.

## Endpoints (auth)

| Method | Path | Notes |
| ------ | ---- | ----- |
| GET | `/subscription/plans` | `@Public()` → `SubscriptionCatalog` |
| GET | `/subscription` | `Subscription \| null`. Also lazily runs `refreshSubscription` |
| POST | `/subscription/subscribe` | `{ planCode }` → **201** `{ payment: PaymentCheckout }` |
| POST | `/subscription/renew` | `{ planCode, amount? }` → **201** `{ payment }` |
| POST | `/subscription/cancel` | → updated `Subscription` |
| GET | `/credit` | `CreditSummary` (403 `NOT_SUBSCRIBED` for non-subscribers) |
| GET | `/credit/transactions` | `Page<CreditTransaction>` |
| POST | `/credit/topup` | `{ amount }` → **201** `{ payment }` |

Activation never happens in these calls. It happens when `payment.succeeded` (kind `SUBSCRIPTION`/`RENEWAL`/`TOP_UP`) arrives
from module 06, and the app learns about it from `POST /payments/verify` (response includes `subscription`).

## Catalog (seed table `subscription_plans`)

| code | name | price (= credit added) | baseCharge | extraStopCharge | popular |
| ---- | ---- | ---------------------- | ---------- | --------------- | ------- |
| BASIC | Basic Light | 10000 | 1400 | 280 | – |
| PRO | Pro Light | 30000 | 1350 | 270 | yes |
| PREMIUM | Premium Light | 50000 | 1300 | 250 | – |

Catalog extras: `minTopUp 5000`, `renewalWindowDays 7`, `graceDays 3`. Plan ids in the app are `plan_basic|plan_pro|plan_premium`;
the API accepts either id or `code`, and returns the ids as string (use the code-based slugs as ids to stay compatible).
Plan rates apply to **Standard only**.

## Shapes

`Subscription`, `SubscriptionPlan`, `CreditSummary`, `CreditHold`, `CreditTransaction`, `PaymentCheckout` are in the app's
`shared/types/domain.ts` (read it in the app repo, or follow the shapes quoted in module 05). `CreditTransactionType`:
`PLAN_PURCHASE | TOP_UP | RENEWAL | CREDIT_EXPIRED | ORDER_HOLD | ORDER_RELEASE | ORDER_CHARGE`.
`CreditTransaction.amount` = effect on **available** credit (+ added, − set aside). `ORDER_CHARGE` has `amount: 0` and
`settled: <naira>` (it was set aside earlier).

## Tables

`subscriptions`: `id, user_id unique (one live row; keep history in a `subscription_history` or never delete), plan_id, status
enum(ACTIVE, CANCELLED, EXPIRED), started_at, current_period_end, renewal_opens_at, access_ends_at, next_plan_id null,
next_plan_starts_at null, credit_balance int, credit_on_hold int (derived, keep in sync), version`.
`credit_ledger`: `id, user_id, type, amount int, settled int null, description, order_id null, order_code null, created_at`
(append-only; never update or delete).
`credit_holds`: `id, user_id, order_id unique, order_code, amount, created_at`.
All balance changes in one `@Transactional()` with `SELECT … FOR UPDATE` on the subscription row; `credit_balance >= 0` CHECK.

## Lifecycle rules

**Subscribe.** Not allowed if a *live* subscription exists (**409 `ALREADY_SUBSCRIBED`**); unknown plan **422 `PLAN_NOT_FOUND`**.
On payment success: `ACTIVE`, `startedAt=now`, `currentPeriodEnd = now + 1 month` (same day next month), `renewalOpensAt =
end − 7d`, `accessEndsAt = end + 3d`, `creditBalance = plan.price`, ledger `PLAN_PURCHASE +price`, notification "{plan} is active".

**Dates** (`periodFields(end, cancelled)`): `accessEndsAt = end + (cancelled ? 0 : graceDays)`.

**Live** = not EXPIRED and `now < accessEndsAt`. "Subscribers" for pricing/credit means live.

**Renew** (`POST /subscription/renew`): requires live (403 `NOT_SUBSCRIBED`), not CANCELLED (409 `PLAN_CANCELLED`), and
`now ≥ renewalOpensAt` (409 `NOT_IN_RENEWAL_WINDOW`). Same plan: `amount` integer ≥ `minTopUp` else **422 `TOP_UP_TOO_SMALL`**,
credit added = `amount`. Different plan: charge = `plan.price`, credit added = `plan.price`. On payment success:
`newEnd = addOneMonth(max(currentPeriodEnd, now))`; if switching and still inside the month, set `nextPlan`/`nextPlanStartsAt =
currentPeriodEnd` (rates change next month); if already in grace, switch immediately and reset `startedAt`;
`status = ACTIVE`; `creditBalance += credit`; ledger `RENEWAL`; unused credit **always rolls over**.

**Cancel:** live only (404 `NO_SUBSCRIPTION`). `status = CANCELLED`, no grace (`accessEndsAt = currentPeriodEnd`), credit stays usable
until then, no refund, no renewal.

**Top-up** (`POST /credit/topup`): live (403) and `ACTIVE` (409 `PLAN_NOT_ACTIVE`), integer, `minTopUp ≤ amount ≤ 1,000,000`
(**422 `TOP_UP_TOO_SMALL` / `TOP_UP_TOO_LARGE`**). Success adds credit, ledger `TOP_UP`.

**Refresh (`refreshSubscription`)**, run on read *and* by a job every hour (module 12):
1. `nextPlan` takes over when `now ≥ nextPlanStartsAt`.
2. When `now ≥ accessEndsAt` and not EXPIRED: `EXPIRED`; remaining balance is written off (ledger `CREDIT_EXPIRED −lost`);
   notify "{plan} has ended".
3. Reminders for ACTIVE plans (each sent once per period, key `d{7|3|1}:{periodEnd}`): "{plan} ends in N day(s)" with body
   "Renew with a top-up of at least ₦5,000 to keep your ₦X credit."; at `now ≥ end` once: "Your plan month has ended" with the
   `accessEndsAt` date. Store sent keys in `subscription_reminders (user_id, key unique)`.

## Credit operations (`CreditService`, exported to orders)

- `hold(userId, order, amount)`: live required (403); `amount ≤ balance` else **422 `INSUFFICIENT_CREDIT`**; `balance −= amount`;
  insert hold; ledger `ORDER_HOLD −amount` ("Set aside for order LX-…"); sync `credit_on_hold`.
- `release(userId, orderId, fee = 0)`: on cancel. `kept = min(fee, hold.amount)`, `returned = amount − kept`; delete hold;
  `balance += returned`; ledger `ORDER_RELEASE +returned`; if `kept > 0` ledger `ORDER_CHARGE amount 0 settled kept`
  ("Cancellation fee for order …"). No-op when there is no hold.
- `settle(userId, orderId)`: on `order.status_changed → COMPLETED/PARTIALLY_COMPLETED`: delete hold, ledger `ORDER_CHARGE amount 0
  settled amount` ("Order LX-… completed"). Note: holds survive subscription expiry; settle/release must still work when the
  subscription is no longer live (bypass the live check for these two).
- Credit expiry must not wipe amounts that are **on hold** (they sit in `credit_holds`, not in `credit_balance`).

## Exports

`SubscriptionsService.liveSubscription(userId)` (provided to pricing through the `LIVE_PLAN_PROVIDER` token),
`CreditService`. `subscriptions` may import `payments` (to initiate); `payments` must not import `subscriptions`; the
activation happens through the `payment.succeeded` listener in `subscriptions`.

## Tests

Port the app's `creditEngine.test`, `subscriptionEngine.test`, `renewal.test`, `payWithCredit.test` cases; date math with a
fake clock; concurrency (two holds racing on one balance must not overdraw); idempotent activation on duplicate events.

## Flip the app

`/subscription`, `/credit` live with orders/payments. Remove `subscription.mock.ts`, `credit.mock.ts`, both engines.
