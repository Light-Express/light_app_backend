# Light Express backend

The shared API for **Light Express** (customer app), **Light Rider** and **Light Admin** by Limelight Couriers.

NestJS 12 · TypeScript (strict) · Neon PostgreSQL · TypeORM migrations · JWT · pino logs.

> **Status:** authentication and `/me` are built. Other product areas are still empty modules: see
> [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

## Quick start

Needs Node 22.12+ and a [Neon](https://neon.tech) PostgreSQL database.

```bash
npm install
cp .env.example .env              # paste your two Neon connection strings
npm run migration:run             # creates the tables
npm run start:dev                 # http://localhost:3000/health
```

Use a separate Neon branch for development, so migrations are never tried first on production data.
A local PostgreSQL also works: set `DATABASE_URL=postgresql://user:password@localhost:5432/light_express`
and leave `DATABASE_DIRECT_URL` empty.

API routes live under `/api/v1`. Email goes through ZeptoMail's API; with no `ZEPTO_API_KEY`, emails are printed in the development log. With no
`MAPTILER_API_KEY`, address search uses a built-in list of Uyo places. `PAYSTACK_SECRET_KEY` and
`PAYSTACK_PUBLIC_KEY` are required everywhere except tests: use Paystack's test keys (`sk_test_…` / `pk_test_…`)
in development and staging. Production also needs its own
`JWT_SECRET` and `DATA_ENCRYPTION_KEY` (`openssl rand -base64 32`); never change the encryption key once
orders exist, or their delivery codes can no longer be read.
Background jobs (rider dispatch, unpaid orders, payment checks, the invoice safety net) run every 30 s to 10 min;
set `JOBS_ENABLED=false` to stop them. Emails and invoices go through BullMQ queues on Redis, so `REDIS_URL` is
required everywhere. After a successful payment the customer gets an invoice by email 20 s later; set
`INVOICES_SINCE` to when invoices went live so the safety net re-queues any that were lost. Without a rider app, `POST /api/v1/dev/orders/:id/simulate` plays a rider through an order (not in
production).
API docs: Swagger UI at http://localhost:3000/docs (JSON at `/docs/openapi.json`); off in production unless `SWAGGER_ENABLED=true`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run start:dev` | Run with reload |
| `npm run build` / `npm run start:prod` | Compile, then run the build |
| `npm run typecheck` / `npm run lint` | TypeScript and oxlint |
| `npm test` / `npm run test:e2e` | Unit and architecture tests, then HTTP contract tests |
| `npm run migration:generate -- src/database/migrations/Name` | Write a migration from entity changes |
| `npm run migration:run` / `npm run migration:revert` | Apply or undo migrations |

The app never synchronizes the schema by itself.

## Test the auth flow against a real database

Give it an empty, throwaway database; without the variable that suite is skipped.

```bash
createdb light_express_test
TEST_DATABASE_URL=postgresql://user:password@localhost:5432/light_express_test npm run test:e2e
```

## Point the mobile app at it

```bash
EXPO_PUBLIC_USE_MOCK_API=true     # features not built here yet stay on dummy data; auth is always real
EXPO_PUBLIC_API_URL=http://<your-machine-ip>:3000/api/v1
EXPO_PUBLIC_WS_URL=http://<your-machine-ip>:3000
```

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): layout, rules, how to build a module, decisions and open questions.
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md): every endpoint, which module owns it, and its status.
- [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md): the plan for the remaining backend, with one spec per module in [`docs/modules/`](docs/modules/) and a [prompt template](docs/modules/AGENT_PROMPT.md) for the building agent.
