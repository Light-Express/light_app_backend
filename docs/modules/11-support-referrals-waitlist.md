# Module 11 – `support`, `referrals`, `waitlist`

Three small independent modules. Build each in its own folder.

---

## A. `support` (tickets + chat)

### Endpoints (auth)

| Method | Path | Notes |
| ------ | ---- | ----- |
| GET | `/support/tickets` | `SupportTicket[]` (bare array, newest first) |
| POST | `/support/tickets` | `{ category, description, orderId? }` → **201** `SupportTicket`; multipart if photos attached (`photos`, max 5 × 5 MB) |
| GET | `/support/chat` | `{ items: ChatMessage[] }` oldest first |
| POST | `/support/chat` | multipart: `text` and/or `image` (≤ 5 MB) → the created `ChatMessage` (`sender: 'USER'`) |

```ts
type TicketCategory = 'DAMAGED'|'MISSING'|'LATE'|'RIDER_CONDUCT'|'PAYMENT'|'OTHER'; type TicketStatus = 'OPEN'|'IN_PROGRESS'|'RESOLVED';
interface SupportTicket { id; number: string /* "#2231" */; orderId?; category; description; attachments: string[]; status; createdAt;
  replies: { id; from: 'USER'|'SUPPORT'; message; createdAt }[] }
interface ChatMessage { id; sender: 'USER'|'AGENT'|'SYSTEM'; text: string; imageUrl?: string; createdAt }
```

Tables: `support_tickets` (`id, number serial starting 2232 (unique; render as "#N"), user_id, order_id null, category, description,
attachments text[], status, created_at, updated_at`), `ticket_replies`, `chat_messages` (`id, user_id (thread = one per user), sender,
text, image_url, created_at`).

Rules: ticket `orderId` must belong to the user (else 404); description 10–1000 chars; a chat message needs text or an image
(**422 `EMPTY_MESSAGE`**), text ≤ 1000. The first `GET /support/chat` creates the greeting (SYSTEM/AGENT): "Hi, welcome to Light
Express customer care. Send us a message and an agent will reply as soon as they can. You can close the chat, we will notify you."
Agent replies come from the admin side (not built): add an ADMIN endpoint `POST /admin/support/chat/:userId` and
`POST /admin/support/tickets/:id/replies` (+ status change) so replies can be created; each notifies the customer
(`SUPPORT`, `data.chat` / `data.ticketId`). Orders' `POST /orders/:id/issues` calls `SupportService.createFromOrder`.
Rate limit chat posting (20/min/user). Images stored via module 12 storage.

---

## B. `referrals`

App reference: `features/referral/*` (`referral.mock.ts`). **The app currently shows dummy referrals.**

| Method | Path | Response |
| ------ | ---- | -------- |
| GET | `/referrals/summary` | `{ code, link, pointsPerReferral, totalPoints, activatedCount, pendingCount }` |
| GET | `/referrals` | `{ items: Referral[] }`, optional `?status=PENDING\|ACTIVATED`, newest first, no paging |

`Referral = { id, name, joinedAt, status: 'PENDING'|'ACTIVATED', points }`.
Code: stable per user, format `EMEM-7K2Q` (first 4 letters of the name uppercased, padded with `X`, then 4 base-36 characters
derived from the user id) – must be **unique**; on collision re-roll the suffix. Generate lazily and store in `referral_codes`.
`link = ${REFERRAL_LINK_BASE}/${code}` (env, default `https://lightexpress.app/r`).
Tables: `referral_codes (user_id pk, code unique)`, `referrals (id, referrer_id, referred_user_id unique, status, points, created_at,
activated_at)`.
Capture: add an **optional `referralCode`** to `POST /auth/register` (and have the app send it from the share link; the app
does not capture it yet, so this is a small follow-up in both repos). On `user.registered` create a PENDING referral; ignore
unknown or own codes silently.
Activation: on the referred user's **first COMPLETED order** (`order.status_changed`), set ACTIVATED and `points = 10`
(`pointsPerReferral`, from `app_settings`). Show `name` as first name + last initial to the referrer ("Emem U.") for privacy.
Redemption of points is **not defined**; record only.

---

## C. `waitlist`

`POST /waitlist` (auth) body `{ service: 'GROCERIES'|'DRUGS', subscribed: boolean }` → returns the **full `User`** (same
`toUserResponse` shape as `GET /me`) with the updated `waitlist` array. Idempotent set/unset. Table `waitlist_entries (user_id,
service, created_at, unique(user_id, service))`. On subscribe, notify `LAUNCH`: "You're on the list – We'll tell you as soon as
Groceries|Drugs delivery launches." Update `users/user.response.ts` so `/me` and `/auth/*` return the real waitlist (they return
`[]` today; `UsersService` should load it, via a small exported `WaitlistService.servicesFor(userId)` — avoid a users→waitlist
import cycle by giving `waitlist` the dependency on `users`, and have `toUserResponse` accept the list as an argument).
Admin "launch broadcast" is out of scope.

## Tests

Support: ticket cross-user isolation, validation, chat greeting once. Referrals: code uniqueness, activation only on the first
completion, no self-referral. Waitlist: idempotency and the `/me` echo.

## Flip the app

`/support/`, `/referrals`, `/waitlist` → live. Remove `support.mock.ts` (tickets part), `chat.mock.ts`, `referral.mock.ts`,
`comingSoon.mock.ts`.
