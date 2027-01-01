# Backend build plan

This is the master plan for finishing the Light Express backend. **Start here**, then build one module at a time from
[`docs/modules/`](modules/). Each module spec is written to be handed to an AI agent on its own.

## 0. Status

| Done | Where |
| ---- | ----- |
| Architecture, config, DB, error format, logging, health | `src/common`, `src/config`, `src/database` |
| Auth (register, verify, login, OTP login, reset, refresh rotation, logout), sessions, OTP | `src/modules/auth` |
| Users + account (`GET/PATCH/DELETE /me`) | `src/modules/users`, `src/modules/account` |
| Email service (ZeptoMail API; log only without `ZEPTO_API_KEY`) | `src/modules/email` |
| Enums/constants mirroring the app | `src/domain/` |
| App config (`/app/config`, `AppSettingsService`) and content (FAQs, legal) | `src/modules/app-config`, `src/modules/content` |

Everything else is an **empty module folder** (they already exist and are already imported in `app.module.ts`).

## 1. Read these first (the agent must do this before writing code)

1. `docs/ARCHITECTURE.md` – layout, dependency rules (enforced by `src/architecture.spec.ts`), HTTP contract, Neon notes.
2. `docs/API_CONTRACT.md` – the endpoint table (update the ✅ column as you finish).
3. `src/modules/auth` + `src/modules/account` – **the reference implementation**. Copy its style: controller → service →
   entity, DTO classes with `class-validator`, `@Transactional()` for multi-writes, `AppException` with a code from
   `src/common/errors/error-codes.ts`, one migration per module.
4. The module spec you were given.

## 2. Source of truth

When documents disagree, follow this order:

1. **The mobile app's types and mock backend.** This is what the client really sends and expects.
   Repo: `light_mobile_app` → `src/shared/types/domain.ts`, `src/features/*/types`, `src/features/*/api/*.mock.ts`,
   `src/shared/api/mock/*` (the engines: `orderEngine`, `creditEngine`, `subscriptionEngine`).
   *Every module spec below copies the shapes it needs, so you can build without the app repo. If the repo is available,
   treat it as the final word.*
2. The app's `docs/` (`SUBSCRIPTIONS.md`, `MAPS.md`, `PRD_COVERAGE.md`).
3. The PRD (`Light Express PRD`). It is older and differs in places (see §9).

## 3. Global conventions (apply to every module)

**HTTP**
- Base path `/api/v1`. `/health` is outside it. Success returns the **raw payload** (no envelope), camelCase.
- Errors: `{ "code": "SCREAMING_SNAKE", "message": "human text", "details"?: {} }`. Validation failure → **422
  `VALIDATION_ERROR`** with `details.fields[]`. Always throw `AppException`; never return ad-hoc error bodies.
- Auth: Bearer access token. Every route is protected by default; use `@Public()`, `@OptionalAuth()`, `@Roles(...)`.
  The current user is `@CurrentUser() user: RequestUser` (`{ id, role, sessionId }`).
- Lists: `{ items, page, hasMore }`, page size **10** (`PAGE_SIZE`), 1-based `page` query. Exceptions are noted per endpoint
  (some return a bare array or `{ items }`; match the spec exactly, the app already parses them that way).
- Creating returns **201**, deleting returns **204** with no body.
- Uploads are `multipart/form-data` with a JSON string part named `payload` plus file parts (see `files` handling in the
  app's `shared/utils/upload.ts`). Max image 5 MB; accept jpeg/png/webp.
- `x-request-id` is already handled.
- Every endpoint is documented for Swagger (`/docs`); follow the rules in `ARCHITECTURE.md` → API documentation.

**Data**
- Postgres via TypeORM **migrations only** (`npm run migration:generate`, never `synchronize`). One entity per table, UUID
  primary keys, `snake_case` columns (naming strategy is configured), `timestamptz` UTC.
- **Money is whole naira integers** everywhere (DB `integer`/`bigint`, JSON number). Convert to kobo **only** at the Paystack
  boundary.
- Business rules about "today", operating hours and scheduling use `Africa/Lagos` (UTC+1, no DST).
- Prices, distances, ETAs, order codes, OTPs and totals are **always computed on the server**. Never trust a client number.
- Multi-table writes: `@Transactional()`. Concurrent balance changes: pessimistic row lock (see how `otp.service.ts` does it).
- Soft-delete only where the entity extends `BaseEntity` and a spec says so.

**Code**
- Module folder: `src/modules/<name>/{<name>.module.ts, <name>.controller.ts, <name>.service.ts, dto/, entities/}`.
- A module may import another module only through that module's exported service, and the import graph must stay acyclic
  (checked by `architecture.spec.ts`). When two modules need each other, use an **event** (`@nestjs/event-emitter`, §6) in
  one direction.
- Tests: a unit spec per service with pure logic, plus an e2e spec in `test/<name>.e2e-spec.ts` that skips itself without
  `TEST_DATABASE_URL` (copy `test/auth.e2e-spec.ts`).
- Definition of done for each module: migration added and runs, `npm run typecheck && npm run lint && npm test` green,
  e2e green against a local Postgres, `docs/API_CONTRACT.md` rows ticked, and the "Flip the app" step in the spec reported.

## 4. Module map and build order

Build in this order. Modules in the same step are independent and can be built in parallel by separate agents.

| Step | Module | Spec | Needs |
| ---- | ------ | ---- | ----- |
| 1 | `app-config`, `content` | [01](modules/01-app-config-content.md) | – |
| 1 | `addresses` | [02](modules/02-addresses.md) | – |
| 1 | `places` | [03](modules/03-places.md) | – |
| 2 | `pricing`, `promos` | [04](modules/04-pricing-promos.md) | 1 |
| 3 | `orders` (quote + create + read + cancel + rating + feedback) | [05](modules/05-orders.md) | 2, `payments` interface |
| 3 | `payments` (Paystack, cards, verify, webhook, refunds) | [06](modules/06-payments.md) | – (orders call it) |
| 4 | `subscriptions` + `credit` | [07](modules/07-subscriptions-credit.md) | 3 |
| 5 | `riders` (assignment, rider/admin order actions) | [08](modules/08-riders-dispatch.md) | 3 |
| 5 | `tracking` (socket.io + public link) | [09](modules/09-tracking.md) | 3 |
| 5 | `notifications` (in-app + push) | [10](modules/10-notifications.md) | – |
| 6 | `support` (tickets + chat), `referrals`, `waitlist` | [11](modules/11-support-referrals-waitlist.md) | 3 |
| 7 | Cross-cutting: jobs, storage, hardening | [12](modules/12-infrastructure.md) | as needed |

Orders and payments are built **together** because order creation starts a payment and payment success activates the order.
Agree the interface in §6 first, then each side can be built against it.

## 5. The order lifecycle (the heart of the system)

```
PENDING_PAYMENT ──pay ok / credit / pay-on-delivery──► SEARCHING_RIDER   (or SCHEDULED if scheduledFor is set)
SCHEDULED ──30 min before scheduledFor──► SEARCHING_RIDER
SEARCHING_RIDER ──auto-assign ok──► RIDER_ASSIGNED
SEARCHING_RIDER ──no rider in ~10 min──► UNASSIGNED (admin alerted) ──admin assigns──► RIDER_ASSIGNED
RIDER_ASSIGNED ──rider at pickup──► AT_PICKUP ──pickup confirmed──► IN_TRANSIT
IN_TRANSIT ──each drop: EN_ROUTE → ARRIVED → DELIVERED | FAILED | RETURNED
IN_TRANSIT ──all drops DELIVERED──► COMPLETED
IN_TRANSIT ──some drops FAILED/RETURNED, rest DELIVERED──► PARTIALLY_COMPLETED
any pre-pickup status ──cancel──► CANCELLED
PENDING_PAYMENT ──abandoned 30 min──► CANCELLED
```

Status strings are shared with the Light Rider and Light Admin apps and must never be renamed. `UNASSIGNED` is shown to the
customer as "Finding a rider" (the app already does that).

Cancel policy (server-enforced, `CANCEL_NOT_ALLOWED` 409 otherwise):

| Status | Allowed | Fee |
| ------ | ------- | --- |
| PENDING_PAYMENT, SCHEDULED, SEARCHING_RIDER, UNASSIGNED | yes | 0 |
| RIDER_ASSIGNED, AT_PICKUP | yes | `cancellationFee` (₦1,000) |
| IN_TRANSIT and later | no | – |

## 6. Cross-module contracts (agree these before parallel work)

Use `@nestjs/event-emitter` for "something happened" and exported services for "do this now". Event names and payloads
(define the types in `src/domain/events.ts`):

| Event | Emitted by | Payload | Listeners |
| ----- | ---------- | ------- | --------- |
| `payment.succeeded` | payments | `{ reference, kind, userId, orderId?, planId?, amount }` | orders, subscriptions, credit |
| `payment.failed` | payments | `{ reference, kind, userId, orderId? }` | orders, notifications |
| `order.created` | orders | `{ orderId, userId }` | – |
| `order.activated` | orders | `{ orderId, userId, scheduledFor }` | riders (start search), notifications |
| `order.status_changed` | orders | `{ orderId, userId, from, to, etaMinutes? }` | tracking, notifications, credit (settle/release), referrals |
| `order.stop_changed` | orders | `{ orderId, stopId, status, podPhotoUrl?, receivedBy?, completedAt? }` | tracking, notifications |
| `rider.location` | riders | `{ orderId, lat, lng, heading?, at, etaMinutes? }` | tracking |
| `order.unassigned` | riders | `{ orderId }` | notifications (admin alert) |
| `user.registered` | auth (add the emit) | `{ userId, referralCode? }` | referrals |

Exported service interfaces:

- `PaymentsService.initiate({ userId, kind, amount, orderId?, planId?, saveCard? }) → { reference, amount, publicKey, accessCode }`
- `PaymentsService.refund({ reference, amount }) → void` (async; sets REFUND_PENDING then REFUNDED on webhook)
- `CreditService.hold(userId, order, amount)`, `.release(userId, orderId, fee)`, `.settle(userId, orderId)` (all `@Transactional`)
- `SubscriptionsService.liveSubscription(userId) → Subscription | null`
- `PricingService.effectivePricing(userId) → PricingConfig`
- `OrdersService.transition(orderId, to, meta)` is the **only** place that changes `order.status` (validates the state machine,
  writes an `order_events` row, emits `order.status_changed`). Riders/admin/jobs all go through it.
- `NotificationsService.notify(userId, { type, title, body, data? })` writes the in-app row and sends push.

## 7. What each module owns (tables)

`app_settings`, `faqs`, `legal_documents` · `addresses` · `pricing_settings`, `promos`, `promo_redemptions` · `quotes`,
`orders`, `order_stops`, `order_events`, `order_ratings` · `payments`, `saved_cards`, `webhook_events` · `subscription_plans`,
`subscriptions`, `credit_ledger`, `credit_holds` · `riders`, `rider_locations` (latest only; history optional) ·
`notifications`, `notification_preferences`, `device_tokens` · `support_tickets`, `ticket_replies`, `chat_messages` ·
`referrals` · `waitlist_entries`. Already present: `users`, `sessions`, `otp_codes`.

## 8. How the app switches from mock to real

The app routes requests in `src/app/setupMockApi.ts`: `isLiveRoute(path)` is true only for `/auth/*` and `/me`; everything
else is answered by the in-app mock. **When a module is finished and merged, edit `isLiveRoute` in the app** to add its
prefixes (e.g. `path.startsWith('/orders')`), then delete that feature's `*.mock.ts` registration and its mock tests.
Two traps:

- `requireUser` in the mock decodes the real JWT, so a half-migrated app still works. Orders and credit/subscriptions
  share state in the mock engines (`holdCredit`, `activateOrder`), so **flip `orders`, `payments`, `subscriptions`/`credit`
  together** or the mock and the real backend will disagree about balances.
- The app's `/me` response includes `waitlist: []`; when `waitlist` goes live `toUserResponse` must return the real list.

## 9. Known differences between the PRD and the app (decisions taken: follow the app)

Service area is **Uyo, 15 km** (PRD said Lagos) · delivery types are **STANDARD/EXPRESS** (PRD said bike/car/van) · price is
a flat first drop plus a fixed increment per extra drop, not distance-based · **Light plans** (prepaid credit) replace PRD
vendor accounts · delivery confirmation is a **6-digit `deliveryOtp`** per drop (PRD said 4-digit PIN) · cancellation fee
**₦300** (PRD ₦500) · chat and referrals exist in the app (PRD: out of scope) · categories are Groceries/Drugs (waitlist) ·
maps are OpenStreetMap/MapTiler, not Google. If the product owner reverses any of these, only `app_settings` /
`pricing_settings` values and a few constants change; the structure does not.

## 10. Open questions for the product owner (do not block on them; build with the stated default)

1. **Rider and admin apps.** Their contracts are not written. Module 08 defines a minimal rider API and admin API so the
   customer flow can be completed end to end; confirm or replace when those apps are specced.
2. **Cancellation fee** (decided): kept out of what was paid for the order. With a Light plan the rest goes to Light Credit;
   without one the card part is refunded to the card. Free cancellations refund the card as before. The app's cancel sheet
   still says card money always goes back to the card.
3. **Referral reward.** The app shows "10 points per activated referral" and no redemption. Default: record points only.
4. **Pay on delivery** is behind `featureFlags.payOnDelivery` (default off). Who collects the cash and when is `PAID` set?
5. **Estimating distance/ETA.** Default: haversine × 1.3 road factor like the app; swap in a routing API later (module 03).
6. **Email vs SMS** for the recipient's delivery OTP. Default: SMS provider interface with a log driver; no provider chosen.
7. **File storage** (avatars, package photos, proof of delivery, chat images). Default: S3-compatible interface (module 12).
8. **Deployment target.** The EAS preview/production builds point at `https://api.lightexpress.ng`; nothing is deployed yet.
