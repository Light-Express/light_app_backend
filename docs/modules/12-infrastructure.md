# Module 12 – Cross-cutting infrastructure

Add these **when the first module needs them**, not up front. Each is a small shared module under `src/modules/<name>` (or
`src/common` when it has no Nest dependencies) and must not import feature modules.

## 1. Events (needed from step 3)

`@nestjs/event-emitter` with `EventEmitterModule.forRoot({ wildcard: false })`. Event names and payload types live in
`src/domain/events.ts` (see plan §6). Use `emitAsync` where the caller needs listeners to finish (payment verify). Listeners
must be idempotent and must not throw into the emitter (catch + log).

## 2. Scheduled jobs (needed from step 3)

Start simple: `@nestjs/schedule` (cron) with a **Postgres advisory lock** per job so two instances don't run it twice
(`SELECT pg_try_advisory_lock(hashtext('job-name'))`). Move to BullMQ + Redis only when a job needs retries/backoff or fan-out.
Jobs and owners:

| Job | Every | Owner |
| --- | ----- | ----- |
| abandon unpaid orders (30 min) | 1 min | orders |
| release scheduled orders (T-30 min) | 1 min | orders |
| UNASSIGNED retry + assignment timeouts | 30 s | riders |
| reconcile INITIATED payments | 10 min | payments |
| subscription refresh (expiry, reminders) | 1 h | subscriptions |
| expire quotes | 1 h | orders |
| purge expired OTP rows and revoked/expired sessions | 1 day | auth (already a known gap) |
| purge read notifications > 90 days | 1 day | notifications |
| **account erasure** after the 30-day grace | 1 h | account (known gap) |

Account erasure: anonymise the user (name "Deleted user", email `deleted+<id>@invalid`, phone null/hash), delete addresses,
cards, device tokens, sessions, chat images; **keep** orders/payments/ledger (legal retention) pointing at the anonymised row.
Also finish the account module TODO: `DELETE /me` must return **409 `ACTIVE_ORDER`** while any order is in an active status.

## 3. File storage (needed with orders step: package photo, POD, avatar, chat/ticket images)

`StorageService` interface: `put(buffer, { folder, contentType }) → { key, url }`, `delete(key)`, `signedUrl(key, ttl)`.
Drivers: `LocalDiskDriver` (dev/tests, served by a static route) and `S3Driver` (any S3-compatible: Cloudflare R2, S3).
Env: `STORAGE_DRIVER`, `S3_*`. Validate by **magic bytes**, not only the `Content-Type`; allow jpeg/png/webp; 5 MB max; strip EXIF
location from customer uploads; random keys (`uuid`), never user-provided file names. Multipart parsing: `multer` via
`@nestjs/platform-express` `FileInterceptor`, with the JSON `payload` part parsed and validated by a shared
`parsePayload(dto)` pipe. Once available, finish `PATCH /me` multipart (avatar) and remove the 415 `UPLOADS_UNAVAILABLE` stub in
`account.controller.ts`.

## 4. Redis (only when scaling past one instance)

Needed for: auth rate limits (currently in memory, per instance), socket.io adapter, job queue. Env `REDIS_URL` optional;
fall back to memory when unset.

## 5. Observability and hardening (before launch)

- OpenAPI via `@nestjs/swagger` (generate from DTOs) served only outside production; export `openapi.json` in CI for the app.
- Request/response logging already via pino; add redaction for `authorization`, `password`, `otp`, `token`, `x-paystack-signature`.
- Sentry (or equivalent) with the request id.
- CI: GitHub Actions running `typecheck`, `lint`, `test`, e2e against a Postgres service, `migration:run` on a blank DB, and
  `migration:generate` producing **no diff**.
- Production DB: use Neon's **pooled** URL for the app and `DATABASE_DIRECT_URL` for migrations (already supported).
- Backups: enable Neon point-in-time restore; never run `migration:revert` in production without a backup.
- Security review checklist: every query scoped by `user_id`; IDOR tests per module; webhook signature; upload validation;
  rate limits on OTP/chat/places; secrets only in env; CORS allow-list.

## 6. Email / SMS providers

Email is sent through ZeptoMail's HTTPS API (never SMTP): set `ZEPTO_API_KEY` and `ZEPTO_NO_REPLY_EMAIL_FROM`. Every email names `SUPPORT_EMAIL` (required) for questions and uses it as Reply-To, since the From address is no-reply. SMS is behind
`SmsProvider` (module 10): pick Termii or Africa's Talking for Nigerian numbers; needed for the recipient's delivery OTP.
