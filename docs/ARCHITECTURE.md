# Architecture

One NestJS application (a modular monolith) with one PostgreSQL database, serving all three Light apps.

## Sources of truth

When documents disagree, follow this order:

1. The mobile app's types and mock backend (`light_mobile_app/src/shared/types`, `.../shared/api/mock`,
   `features/*/api`). They record the latest product decisions and are what the app will actually send.
2. The mobile app's `docs/` (plans and credit, maps, PRD coverage).
3. The PRD, "Light Express PRD (Customer & Vendor App)".

See [Open questions](#open-questions) for where they currently differ.

## Layout

```
src/
├── main.ts             boot
├── app.module.ts       lists every module
├── app.setup.ts        HTTP behaviour (prefix, version, CORS, helmet, rate limit)
├── config/             environment validation (zod). The app refuses to start on bad config.
├── database/           connection options, naming strategy, TypeORM CLI data source, migrations
├── domain/             statuses and enums shared with the apps. Plain TypeScript.
├── common/             cross-cutting code: errors, filter, decorators, pagination, security, logging, cache
├── lib/                thin clients for external services (lib/redis.ts: Upstash Redis)
└── modules/<name>/     one folder per product area
```

Inside a module (create only what you need):

```
modules/orders/
├── orders.module.ts
├── orders.controller.ts     HTTP only: route, DTO in, result out
├── orders.service.ts        business rules and transactions
├── dto/                     request validation (class-validator)
├── entities/                *.entity.ts, picked up automatically
└── orders.service.spec.ts
```

## Rules

Checked by `src/architecture.spec.ts`:

1. `domain/` imports nothing outside itself.
2. `common/`, `config/` and `database/` never import from `modules/`.
3. Modules never depend on each other in a circle.

By convention:

4. Use another module through a service it exports, not its repositories.
5. Only `payments` talks to Paystack, only `notifications` sends pushes, only `places` talks to the map provider.
   Each hides its vendor behind a service so it can be replaced and faked in tests.

Intended dependency direction (an arrow means "may use"):

```
orders         → pricing, promos, places, app-config; payments, credit, notifications, riders through ports in common/ports
pricing        → subscriptions (plan rates, through the LIVE_PLAN_PROVIDER port in common/ports)
subscriptions  → credit, payments, notifications
payments       → users, email; orders (read only: the verify response and invoice lines)
riders         → orders (DeliveryService, OrderLifecycleService, OrdersAdminService), users, app-config
tracking       → orders
auth           → users, email
account        → auth, users, orders (deliveries in progress)
```

A payment result has to flow back to `orders` and `subscriptions`. `payments` never calls them to change
anything: it publishes `payment.succeeded` / `payment.failed` / `payment.refunded` (`domain/events.ts`) and they
handle those. `PaymentsService` emits with `emitAsync`, so by the time `/payments/verify` answers, the listeners
are done and the controller can read the order back. `PaymentsModule` is `@Global()` so orders gets the
`PAYMENT_GATEWAY` port without importing it.

Riders work the same way. Every order and stop status change stays in `orders` (`DeliveryService` for the rider's
steps, `OrderLifecycleService.transition` for the status); `riders` owns profiles, offers and dispatch and calls
those services. Orders shows the rider through the `RIDER_DIRECTORY` port that the global `RidersModule`
provides. `orders.rider_id` has no foreign key: declaring the relation would make orders import riders.

## Scheduled jobs

`@nestjs/schedule` crons in each module's `*.jobs.ts`, run through `JobRunner` (`common/jobs`), which takes a
Postgres advisory lock inside a transaction so only one instance runs a job at a time (transaction locks work
through Neon's pooler). `JOBS_ENABLED=false` turns them off; the e2e tests do that and call the jobs directly.

| Job | Every | Owner |
| --- | --- | --- |
| Abandon orders unpaid for 30 minutes | 1 min | orders |
| Release scheduled orders 30 minutes before their time | 1 min | orders |
| Dispatch: expire offers, UNASSIGNED after 10 minutes, next offers | 30 s | riders |
| Re-check checkouts nobody verified | 10 min | payments |
| Invoice safety net: re-queue invoices lost to a crash or Redis outage (payments since `INVOICES_SINCE`; off when empty) | 10 min | payments |

## Queues (BullMQ on Redis)

Work that must happen once, with retries, goes on a BullMQ queue (`common/queues`) on the TCP `REDIS_URL`
(required everywhere). Keys are prefixed `lx:<NODE_ENV>`, so tests and laptops can share a Redis with
production. Jobs retry 5 times (30 s, 1, 2, 4 min); a finished job is deleted at once and the last 100 failures
are kept 3 days. Idle workers block up to 60 s per Redis call and check for stalled jobs every 5 minutes, to keep
Upstash (billed per command) cheap. `addJob` stops waiting after 5 s, so a Redis outage never holds up a request.
Upstash's eviction must be off (`noeviction`), or Redis may drop queued jobs when full.

| Queue | Worker | Job |
| --- | --- | --- |
| `emails` | `EmailProcessor` (email) | Send one email through ZeptoMail's HTTPS API (never SMTP). Every email goes here. |
| `invoices` | `InvoiceProcessor` (payments) | 20 s after a successful payment: make the invoice once, then queue its email |

Emails can carry a tag (e.g. `invoice:<id>`); the email worker then publishes `email.sent` / `email.gave_up`,
and payments records the outcome on the invoice. A failed or reversed payment gets an email with its reference
(`payment.failed`, sent once); an abandoned checkout gets nothing. All emails share one branded layout
(`email/templates/layout.ts`) in the app's colours, with the logo attached inline (`cid:lx-logo`).

## HTTP contract

| Topic | Rule |
| --- | --- |
| Base path | `/api/v1`. `/health` sits outside it. |
| Success | The payload itself, camelCase, no envelope. Use `@HttpCode(204)` when there is nothing to return. |
| Errors | `{ "code": "EMAIL_TAKEN", "message": "Email already registered", "details": { } }` |
| Error codes | `common/errors/error-codes.ts`. The app branches on them. Throw `AppException`. |
| Validation | `422 VALIDATION_ERROR` with `details.fields[]`. Unknown properties are rejected. |
| Auth | `Authorization: Bearer <access token>`. Access 15 min, refresh 30 days, refresh tokens rotate. |
| Revocation | Logout and password changes end refresh tokens at once. An access token already issued lasts up to 15 min. |
| `401` | `TOKEN_EXPIRED` or `UNAUTHORIZED`. The app then calls `/auth/refresh` once. |
| Route access | Protected by default. Opt out with `@Public()` or `@OptionalAuth()`; narrow with `@Roles()`. |
| Paging | `?page=1` returns `{ items, page, hasMore }` (`common/pagination`). |
| Uploads | Multipart: a `payload` part holding JSON, plus file parts. |
| Request id | `x-request-id` response header, also in the logs. |

## Database: Neon PostgreSQL

- The app connects through Neon's pooler (`DATABASE_URL`); migrations use the direct host
  (`DATABASE_DIRECT_URL`).
- The pooler runs in transaction mode, so do not rely on session state between queries: no `LISTEN/NOTIFY`,
  session-level `SET` or session advisory locks. Transactions work normally.
- An idle compute can suspend, so the first query afterwards is slower. Anything that polls `/health` often
  keeps it awake and uses compute hours.
- Develop and test migrations on a Neon branch.

## Data conventions

- Money is a **whole number of naira** in the database and API. Convert to kobo only inside `payments`.
- Time is stored as `timestamptz` (UTC). Business rules such as operating hours use `Africa/Lagos`.
- UUID primary keys; entities extend `BaseEntity`. Columns are snake_case automatically.
- Wrap multi-write operations in `@Transactional()`. Anything touching money or credit also needs row locks or
  unique constraints so that a repeated request or webhook cannot apply twice.
- Prices, distances and totals are always computed on the server.
- Secrets: hash passwords, OTP codes and refresh tokens (`SecurityService`). Never log them.

## Authentication

| Rule | Behaviour |
| --- | --- |
| Emailed codes | 6 digits, 10 minutes, 60 s between sends, 5 wrong tries then a 15-minute lock (`otp.service.ts`) |
| Privacy | Login-code and reset requests answer the same for unknown emails, and lock the same way |
| Refresh tokens | Rotate on each use. The replaced one works for 30 s (lost response); older reuse ends the session |
| Rate limits | 10 failed logins per IP and email, 30 email-sending requests per IP, per 15 minutes |
| Limits of this | Rate-limit counters live in memory (one server instance). Move them to Redis before scaling out |

Still owed: refuse account deletion during an active order (needs `orders`), erase accounts after the 30-day
grace period (needs scheduled jobs), avatar upload (needs file storage), and cleanup of old sessions and codes.

## Building a module

1. Read its rows in [`API_CONTRACT.md`](API_CONTRACT.md), the app's `*.api.ts` and its `*.mock.ts`.
2. Add entities, then `npm run migration:generate -- src/database/migrations/Name`, and review the SQL.
3. Add DTOs, the service (with specs) and the controller.
4. Match the mock's response shapes and error codes.
5. Document it for Swagger (see [API documentation](#api-documentation-swagger)).
6. `npm run typecheck && npm run lint && npm test && npm run test:e2e`, then update the contract's status.

## Suggested build order

1. ~~`auth`, `users`, `account`~~ (done)
2. ~~`app-config`, `content`, `addresses`, `places`~~ (done)
3. ~~`pricing`, `promos`, `orders`~~ (done; issues and receipt come with `support`)
4. ~~`payments` (Paystack, webhook, saved cards)~~ (done)
5. ~~`riders`~~ (done; dispatch, rider and admin routes, dev simulator), `tracking`, `notifications`
6. `subscriptions`, `credit`
7. `support`, `referrals`, `waitlist`

## Not added yet

Add each with the first feature that needs it.

| Need | First needed by | Likely choice |
| --- | --- | --- |
| WebSockets (`/ws/orders/:id`, socket.io) | tracking | `@nestjs/websockets` + socket.io |
| File storage (avatars, package, proof-of-delivery and chat photos) | users, orders | S3-compatible storage behind a `storage` module |
| Push notifications | notifications | Firebase Cloud Messaging |
| CI pipeline | any | GitHub Actions |

OTP codes and sessions live in PostgreSQL, so auth does not need Redis.

## API documentation (Swagger)

Swagger UI is at `/docs` and the OpenAPI document at `/docs/openapi.json` (outside `/api/v1`). It is on by default
and off in production unless `SWAGGER_ENABLED=true`. Decorators are written by hand (no CLI plugin), so the document
is the same under `nest start` and in tests. `test/openapi.e2e-spec.ts` checks the rules below.

- **Every property declares its `type`** (`type: Number`, `type: Boolean`, `enum: …`, or a DTO class). An untyped
  property appears in Swagger UI as a string, which then sends `"5"` instead of `5` and fails validation.
  The shared field decorators in `common/dto/fields.ts` already do this; pass `{ required: false }` when optional.
- Query and path parameters are always strings on the wire (in every client). Convert them in the query DTO with
  `@ToNumber()` / `@ToBoolean()` before `@IsNumber()` / `@IsBoolean()`. The global pipe does no implicit conversion
  on purpose (`"false"` would become `true`).
- Responses: a `*Dto` class per response shape that `implements` the service's type, used in `@ApiOkResponse` /
  `@ApiCreatedResponse`. Errors: `@ApiErrors({ 409: ['EMAIL_TAKEN'] })` from `common/swagger/api-error.ts`.
- Each controller has `@ApiTags`, each route `@ApiOperation({ summary })`. `@Public()` and `@OptionalAuth()`
  set the Swagger security themselves; everything else shows the Bearer lock.

## Cache (Upstash Redis)

`CacheService` (`common/cache`, global) stores JSON in Upstash Redis over REST (`lib/redis.ts`), with keys
prefixed `le:<NODE_ENV>:` so environments can share a database. A Redis error or 1.5 s timeout is logged and
treated as a miss, so the caller falls back to PostgreSQL. Without `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` caching is off (both are required in production). Current users: `AppSettingsService`
(`app-settings`, 60 s). The TCP `REDIS_URL` of the same database carries the BullMQ queues.

## Open questions

The app and the PRD differ. The "assumed" column is what the architecture follows until someone decides otherwise.

| Topic | PRD | App (assumed) |
| --- | --- | --- |
| Launch city | Lagos | Uyo, 15 km service radius |
| Delivery choice | Bike / car / van | Standard / Express |
| Price formula | Base + per km + per drop, vehicle and surge | First drop flat + increment per extra drop |
| Business offering | Vendor accounts with approval and included deliveries | "Light plans": prepaid delivery credit, no approval |
| Delivery code | 4-digit PIN per drop | `deliveryOtp`, 6 digits (the app's README still says 4) |
| Cancellation fee | ₦500 default | ₦300 |
| Chat, referrals | Out of scope | Built: customer care chat and referrals |
| Coming Soon | Food, Pharmacy | Groceries, Drugs |
| Maps | Google | OpenStreetMap / MapTiler |

Also unconfirmed: endpoints the PRD never lists (the app's docs mark them as assumptions), whether a cancelled
plan keeps its credit until the period ends, and the Light Rider and Light Admin APIs, which have no spec here.

The detailed build plan, module specs and cross-module contracts are in [`BACKEND_PLAN.md`](BACKEND_PLAN.md).
