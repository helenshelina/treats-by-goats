# 0009. Database and RLS tests use the anon key and a SQL schema guard

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue:** #24

## Context

The browser bundle contains the Supabase URL and the anon key, so anyone can
query the database directly with them. Customer data (`clients`, `orders`,
`nakladni`, bot state, login attempts) must only be reachable by server code
with the service role key; the catalog must stay readable. A new table added
without RLS would silently expose its data.

## Options considered

1. **pgTAP tests in `supabase/tests`** (`supabase test db`) — the standard tool
   for policies, but a second test runner, language and report.
2. **Only API tests** — they go through our routes, which use the service role
   key and bypass RLS, so they prove nothing about direct access.
3. **Playwright tests with two clients:** `@supabase/supabase-js` with the anon
   key (exactly what an attacker has) plus a direct SQL connection (`pg`) to the
   local database for checks on the schema itself.

## Decision

Option 3, in the `db` project (`tests/db`).

- For every private table: the service role inserts a row, then the anon key
  tries to read, insert, update and delete it; the row must stay invisible and unchanged.
- The catalog: anon reads every row and cannot change prices or products.
- Schema guard (SQL): the list of tables in `public` must equal the list the
  tests cover, RLS must be enabled on every table, the only policy is the public
  catalog read, and no views or functions are exposed. Adding a table fails
  the suite until the table gets RLS and its own tests.
- Order flow checks that `orders` and `clients` stay consistent (repeat orders,
  saved delivery data, concurrent orders).

## Consequences

- One runner and one report, as in ADR 0005.
- The SQL connection is local-only (`TEST_DATABASE_URL`, default: the local
  Supabase database), with the same guard as the `db` fixture.
- Policies for the `authenticated` role are not tested: the shop has no customer
  accounts. Revisit if they appear.
