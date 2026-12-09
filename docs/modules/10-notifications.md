# Module 10 – `notifications` (in-app, push, SMS interface)

## Endpoints (auth)

| Method | Path | Body | Response |
| ------ | ---- | ---- | -------- |
| GET | `/notifications` | – | `AppNotification[]` (bare array, newest first, latest 100) |
| PATCH | `/notifications` | `{ ids: string[] \| 'ALL' }` | `{ ok: true }` (marks read) |
| GET | `/me/notification-preferences` | – | `{ orderUpdates: true, promotions: boolean }` |
| PATCH | `/me/notification-preferences` | `{ promotions: boolean }` | same shape |
| POST | `/me/device-token` | `{ token: string, platform?: 'ios'\|'android' }` | `{ ok: true }` |

```ts
interface AppNotification { id; type: 'ORDER'|'PAYMENT'|'PROMOTION'|'SUPPORT'|'LAUNCH'|'SYSTEM'; title; body;
  data?: { orderId?: string; ticketId?: string; chat?: boolean }; readAt: string|null; createdAt: string }
```
`orderUpdates` is always `true` (locked in the UI); only `promotions` is stored.

## Tables

`notifications` (`id, user_id, type, title, body, data jsonb, read_at, created_at`, index `(user_id, created_at desc)`),
`notification_preferences` (`user_id pk, promotions bool default true`), `device_tokens` (`id, user_id, token unique, platform,
last_seen_at`).

## `NotificationsService` (exported; every other module uses it)

- `notify(userId, { type, title, body, data? })`: insert the row, then push (best effort, never throw into the caller).
  Skip push (not the row) for `PROMOTION` when `promotions = false`.
- `notifyMany`, `notifyAdmins` (for `order.unassigned`).
- `sendSms(phone, text)` behind an `SmsProvider` interface (log driver default) – used for delivery OTPs to recipients.
- Push provider: Expo push service (the app is Expo; the device token is an Expo push token) via `expo-server-sdk`, with a
  `LogPushDriver` fallback when no credentials. Remove tokens the provider reports as `DeviceNotRegistered`.
  `POST /me/device-token` is an upsert on `token` that **moves** the token to the caller (a token belongs to one user) and
  is called on every login; on logout the app does not remove it, so also delete tokens on `logout ALL` and account deletion.

## Event → notification copy (copy the strings; app mocks use these)

| Event | type | title | body |
| ----- | ---- | ----- | ---- |
| order activated | ORDER | Order confirmed | `Order LX-… is placed. We are finding a rider.` |
| scheduled | ORDER | Order scheduled | `Order LX-… is set for {date, time}.` |
| rider assigned | ORDER | Rider assigned | `{FirstName} is on the way to your pickup.` |
| picked up | ORDER | Package picked up | `Your package is on its way.` |
| stop delivered | ORDER | Delivered | `Drop {n} was delivered.` |
| completed | ORDER | Order completed | `Order LX-… is complete. Rate your rider.` |
| cancelled | PAYMENT | Order cancelled | see module 05 |
| payment failed | PAYMENT | Payment failed | `Payment didn't go through. Tap to try again.` |
| plan events | PAYMENT | see module 07 | |
| chat/ticket reply | SUPPORT | Customer care replied | `Tap to read the reply.` (`data.chat` or `data.ticketId`) |
| waitlist joined | LAUNCH | You're on the list | `We'll tell you as soon as Groceries delivery launches.` |
| welcome (optional) | SYSTEM | Welcome to Light Express | – |

`data.orderId` drives the app's navigation (`routeForOrder`), so always include it for order notifications.
Retention: delete read notifications older than 90 days (job).

## Tests

Unit: preference filtering, token upsert moves ownership, mark read `'ALL'` vs ids (other users' ids are ignored).
E2E: list, mark read, prefs, token.

## Flip the app

`/notifications`, `/me/notification-preferences`, `/me/device-token` → live. The app also schedules local plan reminders as a
backup; leave that alone.
