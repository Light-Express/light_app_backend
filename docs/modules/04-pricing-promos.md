# Module 04 – `pricing` and `promos`

## Endpoints

| Method | Path | Access | Response |
| ------ | ---- | ------ | -------- |
| GET | `/pricing/config` | `@OptionalAuth()` | `PricingConfig` (subscriber gets their plan's Standard rates) |
| POST | `/promos/validate` | auth | `{ valid: boolean, reason?: string, description?: string }` |

```ts
interface PricingConfig {
  currency: 'NGN'; maxDrops: number; cancellationFee: number;
  appliedPlan?: { code: 'BASIC'|'PRO'|'PREMIUM'; name: string };
  standard: DeliveryPricing; express: DeliveryPricing;
}
interface DeliveryPricing { deliveryType: 'STANDARD'|'EXPRESS'; firstDropPrice: number; additionalDropIncrement: number; etaPromise: string }
```

`POST /promos/validate` body: `{ code: string, subtotal: number }`. It **always returns 200** (a bad code is `valid:false`
with a `reason`, not an error).

## Pricing rule (confirmed by the product owner)

The nearest drop costs `firstDropPrice` **once**. Every additional drop costs only `additionalDropIncrement`.
`total = Σ price_k − discount`. Standard 3 drops = 2000 + 300 + 300 = **2600**. Express 3 drops = 3500 + 500 + 500 = **4500**.

Seed `pricing_settings` (single row): maxDrops **5**, cancellationFee **1000**, standard `{2000, 300, null}`,
express `{3500, 500, null}` (set by `SeedPricingRates`; a null ETA promise means the app shows none).

**Plan rates apply to Standard only; Express is never discounted.** When the caller has a live subscription (call
`SubscriptionsService.liveSubscription(userId)`; until module 07 exists return `null`), return `standard.firstDropPrice =
plan.baseCharge`, `standard.additionalDropIncrement = plan.extraStopCharge`, and `appliedPlan = { code, name }`.

Export `PricingService`:
- `effectivePricing(userId?): Promise<PricingConfig>`
- `dropPrice(config, deliveryType, position): number` (position 1-based) – pure, unit-tested.
- `applyPromo(code, subtotal, userId): Promise<{ discount: number; promoId?: string }>` – used by orders on quote and create.

**Dependency note:** `pricing` must not import `subscriptions` directly if `subscriptions` imports `pricing`. Make
`subscriptions` depend on `pricing` never; `pricing` takes `SubscriptionsService` via an `@Optional()` injected token
`LIVE_PLAN_PROVIDER` that module 07 provides. (Keeps the module graph acyclic.)

## Promos

Table `promos`: `id, code (unique, stored uppercase), type enum(PERCENT, FLAT), value int, min_subtotal int null,
starts_at null, expires_at null, max_redemptions int null, per_user_limit int default 1, is_active bool`.
Table `promo_redemptions`: `id, promo_id, user_id, order_id (unique), discount int, created_at`.

Validation order and the exact `reason` strings the app shows:
1. unknown / inactive → `That code is not valid.`
2. expired (`expires_at < now`) or not started → `That code has expired.`
3. `subtotal < min_subtotal` → `Spend at least ₦{min:en-NG} to use this code.`
4. per-user limit or global cap reached → `You have already used this code.`
Success description: PERCENT → `10% off`, FLAT → `₦500 off`.

Discount: PERCENT → `round(subtotal × value / 100)`; FLAT → `min(value, subtotal)`. Never exceeds the subtotal.
Codes are trimmed and case-insensitive. **Validation does not consume** the promo; a redemption row is written only when an
order is created (module 05), and is deleted if that order is cancelled before payment.

Seed: `LIGHT10` 10 % off; `WELCOME500` ₦500 off with min subtotal 2000; `OLDCODE` 20 % expired.

## Tests

Pure unit tests for `dropPrice` and discounts (including the examples above and plan rates). E2E: each `reason` string.

## Flip the app

`/pricing/` and `/promos/` → live. The app caches pricing; a subscriber's rates appear after the user's subscription changes
(the app already invalidates the pricing query on subscription events).
