# Prompt template for the building agent

Copy, fill in `<MODULE>`, and give it to the agent together with this repo (and, if available, the `light_mobile_app` repo
next to it).

---

You are building the **<MODULE>** module of the Light Express backend (NestJS 12, TypeORM, Neon Postgres).

1. Read `docs/BACKEND_PLAN.md`, `docs/ARCHITECTURE.md`, `docs/API_CONTRACT.md`, then `docs/modules/<NN-module>.md`.
2. Study `src/modules/auth` and `src/modules/account` and match their style exactly (DTOs, `AppException` codes, transactions,
   tests). Do not change the HTTP contract rules or the error format.
3. Build only this module (plus the migration and any new error codes / env vars it needs). If you need something from another
   module that does not exist yet, code against the interface in plan §6 and stub it behind a provider token; do not build the
   other module.
4. Generate **one** migration with `npm run migration:generate` (check it contains only your tables) and run it against a
   local Postgres, not Neon production.
5. Write unit tests for pure logic and an e2e spec (skips without `TEST_DATABASE_URL`).
6. Finish with `npm run typecheck && npm run lint && npm test && npm run test:e2e` green; tick the rows in
   `docs/API_CONTRACT.md`; update the build-order list in `docs/ARCHITECTURE.md`.
7. Report: files added, endpoints done, deviations from the spec (with reasons), open questions, and the exact `isLiveRoute`
   change to make in the mobile app. **Do not commit or push unless asked.**

If the spec and the mobile app's mock disagree, the mobile app wins; say so in your report.
