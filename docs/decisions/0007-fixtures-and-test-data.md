# 0007. Fixtures own test data and clean it up

- **Status:** Accepted
- **Date:** 2026-12-01
- **Issue:** #18

## Context

Tests run in parallel against one local database. If a test leaves data behind
or depends on data created by another test, results depend on execution order.

## Decision

- **Seed data is read-only** for tests: shared reference data (catalog, a known
  client and order) with fixed ids in `tests/data/seed.ts`.
- **Everything a test changes, it creates itself** through factories
  (`tests/data/orders.ts`) with unique values (e.g. a random phone per test).
- **Fixtures clean up automatically.** API helpers register what they create in
  the `cleanup` fixture; after the test, it deletes orders and the clients that
  only those orders used, in foreign-key order.
- **The `db` fixture refuses non-local databases** unless the host is explicitly
  allowed with `TEST_DB_ALLOW_REMOTE`, so a misconfigured `.env.local` can never
  write test data to production.

## Consequences

- Tests are independent and can run in any order and in parallel.
- `npm run db:reset` is only needed after manual experiments, not between runs.
- New data types need a cleanup rule when the first test creates them.
