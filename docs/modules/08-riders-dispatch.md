# Module 08 – `riders` (dispatch, rider API, admin hooks)

**The Light Rider and Light Admin apps are not specced yet.** The customer app only needs the *effects* of riders (assignment,
status changes, locations, proof of delivery). This module builds those effects plus a **minimal** rider/admin API so the
whole flow can be run and tested end to end. Treat the rider/admin endpoints as provisional and keep them under separate
controllers (`riders.controller.ts`, `admin-orders.controller.ts`) so they can be replaced when those apps are specced.
Roles: `RIDER`, `ADMIN` already exist on `users.role`.

## Tables

`riders`: `id, user_id unique fk users (role RIDER), name, phone, photo_url, vehicle text ("Honda CG125"), plate_number,
rating numeric(3,2) default 5, rating_count int, status enum(OFFLINE, ONLINE, BUSY), last_lat, last_lng, last_seen_at`.
`order_offers`: `id, order_id, rider_id, status enum(OFFERED, ACCEPTED, DECLINED, EXPIRED), offered_at, responded_at`.
`rider_locations` (optional history): `id, rider_id, order_id null, lat, lng, heading, at` (retain 7 days).

## Assignment (automatic) – job + service

On `order.activated` (immediate) or the scheduler releasing a SCHEDULED order, orders is in `SEARCHING_RIDER`:
1. Candidates = riders `ONLINE`, with a location fresher than 60 s, not `BUSY`, within a radius of the pickup (default 5 km,
   configurable in `app_settings.dispatch`), sorted by distance. **Express orders are offered first** (they are queued ahead
   of Standard).
2. Offer to the nearest rider (push + in-app), 30 s to accept. Decline/timeout → next rider. Stop after 5 offers per round.
3. Accept → `OrdersService.transition(order, 'RIDER_ASSIGNED')`, set `order.rider_id`, rider `BUSY`, event "Rider assigned",
   customer notification "{FirstName} is on the way to your pickup." Race safety: accept uses `UPDATE … WHERE rider_id IS NULL`.
4. If nothing within **10 minutes** of entering SEARCHING_RIDER: `transition(order, 'UNASSIGNED')`, emit `order.unassigned`
   (admin alert: in-app notification to every ADMIN + log), keep retrying every minute. The customer keeps seeing "Finding a
   rider".
5. An admin can assign manually (below) from either SEARCHING_RIDER or UNASSIGNED.
Keep the assignment strategy behind an interface (`AssignmentStrategy`) so it can change without touching orders.

## Rider API (role RIDER)

| Method | Path | Purpose |
| ------ | ---- | ------- |
| POST | `/rider/status` | `{ status: 'ONLINE'\|'OFFLINE' }` |
| POST | `/rider/location` | `{ lat, lng, heading?, orderId? }` (every ~5 s while on a job) → emits `rider.location` with ETA |
| GET | `/rider/offers` | pending offers |
| POST | `/rider/offers/:id/accept` · `/decline` | accept/decline |
| GET | `/rider/orders/current` | the active order, **without delivery OTPs** |
| POST | `/rider/orders/:id/arrived-pickup` | `RIDER_ASSIGNED → AT_PICKUP` |
| POST | `/rider/orders/:id/picked-up` | `AT_PICKUP → IN_TRANSIT`, first drop `EN_ROUTE` |
| POST | `/rider/orders/:id/stops/:stopId/arrived` | stop `EN_ROUTE → ARRIVED` |
| POST | `/rider/orders/:id/stops/:stopId/deliver` | `{ otp, receivedBy?, podPhoto (file) }` → verifies the 6-digit OTP |
| POST | `/rider/orders/:id/stops/:stopId/fail` | `{ reason }` → `FAILED`; later `RETURNED` when the package is back |

Rules:
- Drops are visited **in sequence order**; the rider cannot deliver drop 2 while drop 1 is PENDING/EN_ROUTE/ARRIVED unless it was
  failed. Stop transitions are validated; each one writes an event and emits `order.stop_changed`.
- **OTP check:** compare against the stored hash; max 5 wrong tries per stop (**429 `OTP_LOCKED`**; admin override); wrong →
  **422 `INVALID_DELIVERY_OTP`**. Proof-of-delivery photo is required when marking DELIVERED.
- Next stop becomes `EN_ROUTE` automatically when the previous is closed.
- When no stop is open: all DELIVERED → order `COMPLETED`; at least one FAILED/RETURNED and the rest DELIVERED →
  `PARTIALLY_COMPLETED`. Set `closedAt`, set `tracking_expires_at = closedAt + 24 h`, rider back to ONLINE, emit
  `order.status_changed` (credit settles, notification "Delivered").
- ETA to the next stop = remaining km / 25 km/h, min 1 minute.

## Admin API (role ADMIN, minimal)

`GET /admin/orders?status=&page=` · `GET /admin/orders/:id` · `POST /admin/orders/:id/assign { riderId }` ·
`POST /admin/orders/:id/cancel { reason, fee? }` (support-initiated, allowed even IN_TRANSIT) ·
`PATCH /admin/orders/:id/stops/:stopId` (edit a drop after payment – the app tells users to contact support) ·
`GET /admin/riders`, `POST /admin/riders` (create rider user + profile). Keep everything else for the admin app.

## Customer-facing effect

`Order.rider` = `{ id, name, phone, photoUrl, vehicle, plateNumber, rating }` from the rider profile; `riderLocation` = latest fix;
the rider's phone is visible to the customer only while the order is active.

## Tests

Unit: stop sequencing, completion outcome (all delivered / partial), OTP lockout, assignment ordering and race. E2E: full
happy path with a seeded rider (assign → pickup → each drop → COMPLETED → credit settled), unassigned after 10 min with a fake clock.

## Flip the app

Nothing to flip for the customer app: the mock `orderEngine` stops being used once `orders` goes live. A tiny dev-only
endpoint `POST /dev/orders/:id/simulate` (disabled in production) that plays a rider through the flow is **recommended** so
the customer app can be demoed against the real backend without a rider app.
