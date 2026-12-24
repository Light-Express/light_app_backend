# API contract (Light Express customer app)

Collected from the mobile app's `features/*/api` and its mock backend. Request and response shapes are the
TypeScript types in the app (`shared/types/domain.ts` and each feature's `types/`).

All paths are under `/api/v1`. Access: **Public** (no token), **Optional** (guests allowed, token personalises),
**User** (Bearer token), **Paystack** (signature checked).

Status: ⬜ not built · ✅ built.

| Module | Method and path | Access | Notes | Status |
| --- | --- | --- | --- | --- |
| health | `GET /health` (no prefix) | Public | Database ping | ✅ |
| auth | `POST /auth/register` | Public | `EMAIL_TAKEN` | ✅ |
| auth | `POST /auth/verify-email` | Optional | Token required when `purpose: CHANGE_EMAIL`; returns a session | ✅ |
| auth | `POST /auth/otp/resend` | Optional | Token required for `CHANGE_EMAIL`; 60 s cooldown | ✅ |
| auth | `POST /auth/login` | Public | `INVALID_CREDENTIALS`, `EMAIL_NOT_VERIFIED` (sends a new code) | ✅ |
| auth | `POST /auth/login/otp/request` | Public | Same answer whether or not the account exists | ✅ |
| auth | `POST /auth/login/otp/verify` | Public | OTP: 10 min, 5 tries, 15 min lock | ✅ |
| auth | `POST /auth/password/forgot` | Public | Same privacy rule | ✅ |
| auth | `POST /auth/password/reset` | Public | Revokes all sessions | ✅ |
| auth | `POST /auth/refresh` | Public | Rotates the refresh token; `INVALID_REFRESH` | ✅ |
| auth | `POST /auth/logout` | User | `scope: DEVICE \| ALL` | ✅ |
| account | `GET /me` | User | | ✅ |
| account | `PATCH /me` | User | Profile, password, `newEmail`, `themePref`, `cancelDeletion`. Avatar upload not yet (`UPLOADS_UNAVAILABLE`) | ✅ |
| account | `DELETE /me` | User | 30-day grace; `409 ACTIVE_ORDER` while a delivery is in progress. Erasure still to come | ✅ |
| account | `POST /me/device-token` | User | | ⬜ |
| addresses | `GET, POST /me/addresses` | User | Oldest first. Max 20 (`TOO_MANY_ADDRESSES`) | ✅ |
| addresses | `PATCH, DELETE /me/addresses/:id` | User | Another user's id → `NOT_FOUND`. DELETE is idempotent (204) | ✅ |
| app-config | `GET /app/config` | Public | Version, flags, service area, hours, support. `Cache-Control: public, max-age=60` | ✅ |
| pricing | `GET /pricing/config` | Optional | Subscribers get plan rates and `appliedPlan` | ✅ |
| places | `GET /places/autocomplete` | User | Uyo only; returns coordinates. Never errors on provider failure (`predictions: []`). 30/min per user | ✅ |
| places | `GET /places/reverse` | User | Falls back to `Pinned location (lat, lng)`. 30/min per user | ✅ |
| orders | `POST /orders/quote` | User | Nearest-first; valid 10 min; `OUT_OF_SERVICE_AREA`, `DROP_SAME_AS_PICKUP`, `MAX_DROPS_EXCEEDED` | ✅ |
| orders | `POST /orders` | User | JSON, or multipart (`payload` + `packagePhoto`; photo not stored yet); card payments `503 PAYMENTS_UNAVAILABLE` when Paystack cannot start a checkout; payment `PAYSTACK \| SAVED_CARD \| PAY_ON_DELIVERY \| CREDIT`; `QUOTE_EXPIRED` | ✅ |
| orders | `GET /orders`, `GET /orders/:id` | User | `tab=active\|all\|scheduled\|completed\|cancelled`, paged | ✅ |
| orders | `POST /orders/:id/cancel` | User | Free before a rider, fee until pickup | ✅ |
| orders | `POST /orders/:id/rating` | User | Within 7 days, once | ✅ |
| orders | `POST /orders/:id/app-feedback` | User | Once per order | ✅ |
| orders | `POST /orders/:id/issues` | User | Multipart; returns `ticketNumber`. Built with `support` | ⬜ |
| orders | `GET /orders/:id/receipt` | User | In the PRD; the app builds receipts on the phone | ⬜ |
| promos | `POST /promos/validate` | User | | ✅ |
| payments | `POST /payments/verify` | User | Idempotent by reference; the only way the app learns of success. Returns the real status (`SUCCESS`, `FAILED`, `ABANDONED`, `INITIATED`) and, for orders, the order. Charges a saved card here, once | ✅ |
| payments | `POST /webhooks/paystack` | Paystack | Raw body signature (HMAC-SHA512); idempotent (`webhook_events`); `charge.success`, `charge.failed`, `refund.processed`, `refund.failed` | ✅ |
| payments | `GET /me/cards`, `DELETE /me/cards/:id` | User | Never store card numbers; authorization codes encrypted; delete is idempotent (204) | ✅ |
| tracking | WS `/ws/orders/:id` | User | Events `rider:location`, `order:status`, `stop:status`; token in `auth.token` | ⬜ |
| tracking | `GET /track/:token` | Public | Expires 24 h after completion | ⬜ |
| subscriptions | `GET /subscription/plans` | Public | Guests can view | ⬜ |
| subscriptions | `GET /subscription` | User | Subscription or `null` | ⬜ |
| subscriptions | `POST /subscription/subscribe` | User | `ALREADY_SUBSCRIBED`, `PLAN_NOT_FOUND` | ⬜ |
| subscriptions | `POST /subscription/renew` | User | 7-day window, 3-day grace | ⬜ |
| subscriptions | `POST /subscription/cancel` | User | No refund | ⬜ |
| credit | `GET /credit`, `GET /credit/transactions` | User | `NOT_SUBSCRIBED` | ⬜ |
| credit | `POST /credit/topup` | User | Minimum ₦5,000; `TOP_UP_TOO_LARGE` | ⬜ |
| notifications | `GET, PATCH /notifications` | User | Mark `ids` or `ALL` read | ⬜ |
| notifications | `GET, PATCH /me/notification-preferences` | User | Order updates always on | ⬜ |
| support | `GET, POST /support/tickets` | User | Replies included | ⬜ |
| support | `GET, POST /support/chat` | User | Text and/or image, max 5 MB | ⬜ |
| content | `GET /content/faqs`, `GET /content/legal` | Public | FAQs are a bare array. Legal text is a draft for legal review | ✅ |
| referrals | `GET /referrals/summary`, `GET /referrals` | User | `status=ACTIVATED\|PENDING` | ⬜ |
| waitlist | `POST /waitlist` | User | `{ service, subscribed }`; returns the user | ⬜ |

For demos without a rider app: `POST /dev/orders/:id/simulate` (the order's customer or an admin; 404 in
production) plays a simulated rider through an order waiting for a rider, with real statuses, locations and
notifications.

## Light Rider and Light Admin (provisional)

Built so the whole delivery can run end to end; replace when those apps are specced. Access: **Rider** (role
RIDER with a rider profile), **Admin** (role ADMIN).

| Module | Method and path | Access | Notes | Status |
| --- | --- | --- | --- | --- |
| riders | `GET /rider/me` | Rider | Profile, status, latest location | ✅ |
| riders | `POST /rider/status` | Rider | `ONLINE` / `OFFLINE`; `RIDER_BUSY` while on a delivery | ✅ |
| riders | `POST /rider/location` | Rider | Every ~5 s on a job; returns the ETA to the next stop; emits `rider.location` | ✅ |
| riders | `GET /rider/offers` | Rider | Open requests, 30 s each, one rider at a time | ✅ |
| riders | `POST /rider/offers/:id/accept`, `/decline` | Rider | `OFFER_UNAVAILABLE`, `RIDER_BUSY` | ✅ |
| riders | `GET /rider/orders/current` | Rider | `{ order }` or `{ order: null }`; never delivery codes | ✅ |
| riders | `POST /rider/orders/:id/arrived-pickup`, `/picked-up` | Rider | | ✅ |
| riders | `POST /rider/orders/:id/stops/:stopId/arrived`, `/fail`, `/return` | Rider | Drops in order (`STOP_OUT_OF_ORDER`) | ✅ |
| riders | `POST /rider/orders/:id/stops/:stopId/deliver` | Rider | Multipart `payload` (`otp`, `receivedBy?`) + `podPhoto` (required, not stored yet); `INVALID_DELIVERY_OTP`, 5 tries then `OTP_LOCKED` | ✅ |
| riders | `GET /admin/orders`, `GET /admin/orders/:id` | Admin | `?status=&page=`; `{ order, customer, riderId, searchingSince }` | ✅ |
| riders | `POST /admin/orders/:id/assign` | Admin | From SEARCHING_RIDER or UNASSIGNED | ✅ |
| riders | `POST /admin/orders/:id/cancel` | Admin | `{ reason, fee? }`, even in transit | ✅ |
| riders | `PATCH /admin/orders/:id/stops/:stopId` | Admin | Drops not reached yet; new phone gets the code by SMS | ✅ |
| riders | `POST /admin/orders/:id/stops/:stopId/unlock-code` | Admin | After 5 wrong delivery codes | ✅ |
| riders | `GET /admin/riders`, `POST /admin/riders` | Admin | Creates the RIDER login and profile | ✅ |

The detailed business rules (pricing, order states, the credit ledger, renewal) are in the PRD and in the app's
`docs/SUBSCRIPTIONS.md` and `docs/PRD_COVERAGE.md`.
