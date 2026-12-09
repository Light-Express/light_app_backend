# Module 09 – `tracking` (live socket + public link)

App reference: `features/tracking/*`, `shared/api/mock/orderEngine.ts` (`orderEventBus`), env `EXPO_PUBLIC_WS_URL`.

## Real-time channel

socket.io via `@nestjs/websockets` + `@nestjs/platform-socket.io`, namespace/path **`/ws/orders/:id`** as the app connects
(check `features/tracking/api/*` for the exact URL form; if the app uses one namespace with a room per order, use room
`order:<id>` and keep the client contract unchanged). The app sends the access token in the socket **handshake
`auth.token`**.

On connect:
1. Verify the JWT (same secret/issuer as HTTP). Invalid/expired → emit `error { code: 'UNAUTHORIZED' | 'TOKEN_EXPIRED' }` and disconnect.
2. The order must belong to the user (or the user is an ADMIN); otherwise disconnect (`NOT_FOUND`).
3. Join room `order:<id>`; immediately emit a snapshot: `order:status`, latest `rider:location`, and each stop's status.

Server → client events (payloads exactly as the app's `EngineEvent`):

| Event | Payload |
| ----- | ------- |
| `rider:location` | `{ lat, lng, heading?, at, etaMinutes? }` |
| `order:status` | `{ status: OrderStatus, etaMinutes? }` |
| `stop:status` | `{ stopId, status: StopStatus, completedAt?, podPhotoUrl?, receivedBy? }` |

Fed by the domain events `rider.location`, `order.status_changed`, `order.stop_changed` (plan §6) with `@OnEvent`. The tracking
module **must not import orders/riders**; it only listens to events and reads orders through a tiny exported
`OrderAccessPort` interface (`canView(userId, orderId)`) provided by orders.

Details:
- Throttle location fan-out to ≤ 1 per 2 s per order; always deliver the last one.
- Only emit `rider:location` while the order is RIDER_ASSIGNED/AT_PICKUP/IN_TRANSIT. Mark a location **stale after 60 s**
  (`RIDER_STALE_SECONDS`); the app handles stale display itself.
- Token expiry mid-session: the app reconnects with a fresh token; the server need not push a refresh.
- Scale note: a single instance is fine for launch. For more than one, add the socket.io Redis adapter (module 12).
- Never send `deliveryOtp` over the socket.

## Public tracking link

`GET /track/:token` (`@Public()`) → read-only view for people who get a link (recipients). Token = `orders.tracking_token`.
The app builds links as `https://track.lightexpress.ng/t/<token>` (`PUBLIC_TRACKING_BASE_URL`); a small web page (out of scope
here) calls this endpoint.

```ts
{ code: string; status: OrderStatus; etaMinutes?: number; stops: { sequence; address; status; completedAt? }[];   // address trimmed to street level
  rider?: { firstName: string; vehicle: string; photoUrl: string|null }; riderLocation?: RiderLocation }
```
No phone numbers, no OTPs, no prices, no customer name. Expires **24 h after completion/cancellation**
(`tracking_expires_at`) → **410 `TRACKING_EXPIRED`**; unknown token → 404. Rate limit by IP (60/min). Tokens are ≥ 128-bit random.

## Tests

Unit: room fan-out and throttling with a fake clock. E2E (socket.io-client): wrong token disconnects; owner receives snapshot and
subsequent events; another user cannot join; public link hides sensitive fields and expires.

## Flip the app

`/track/` live, and set `EXPO_PUBLIC_WS_URL`; the tracking screens switch from the mock event bus to the real socket
(`features/tracking/api` chooses by `env.wsUrl`; verify and remove the mock channel once orders is live).
