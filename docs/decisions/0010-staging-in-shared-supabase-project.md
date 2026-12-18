# 0010. Staging lives in the public schema of a shared Supabase project

- **Status:** Accepted
- **Date:** 2026-12-18
- **Issue:** #28

## Context

Every Vercel environment variable had both targets, production and preview, so a preview deployment of any pull request
used the production database, the real Telegram bot and the real Nova Poshta key. Previews need their own database
to run end-to-end tests against a deployed app. The Supabase organization is on the Free plan with a limit of two
active projects, and both slots are taken: `cheese-shop` (production) and `helenshelina's Project`, whose `farm` schema
belongs to another project and whose `archive` schema keeps old tables.

## Options considered

1. **New Supabase project `cheese-shop-staging`** — clean isolation, but needs a paid plan or freeing a slot.
2. **Supabase branching** — per-PR databases, a paid feature.
3. **Preview deployments use the CI database** — the local Supabase lives only inside a CI runner, a Vercel deployment cannot reach it.
4. **Schema `public` of `helenshelina's Project`** — free, available now; the project, keys and migration history are shared.

## Decision

Option 4. The `public` schema of `helenshelina's Project` is the staging database for the shop:

- It is built only from this repository: the migrations and `supabase/seed.sql` (fictional products, clients and orders).
- Vercel variables are split: production keeps the real values; preview gets the staging URL and keys, a separate test
  Telegram bot and owner chat, its own `CRON_SECRET`, `TELEGRAM_WEBHOOK_SECRET`, `ADMIN_PASSWORD`, fictional supplier
  requisites, and no Nova Poshta key or sender data.
- [`staging-migrations.yml`](../../.github/workflows/staging-migrations.yml) applies new migrations to staging after
  they reach `main`. The seed is loaded once by hand and never re-applied automatically.
- [`health.yml`](../../.github/workflows/health.yml) reads one catalog row from staging three times a day, so the
  Free plan project is not paused for inactivity.
- [`preview.yml`](../../.github/workflows/preview.yml) runs `@preview` tests against every successful preview deployment,
  through Vercel Protection Bypass for Automation.

## Consequences

- Only fictional data in staging. Real customer data is never copied there.
- The project and its keys are shared with the `farm` schema: the service role key of staging can read and write `farm`
  too, so it is treated as a secret as strict as a production one and is never used by tests.
- One migration history (`supabase_migrations.schema_migrations`) for the whole project: `farm` must not be managed with
  migrations in this history, otherwise `supabase db push` from this repository fails on unknown versions.
- Preview tests are read-only (`@preview`): fixtures that write and clean up data still refuse any non-local database.
  Tests that need the external API mock are skipped against a deployment.
- Nova Poshta city and branch search does not work on previews; checkout there is tested with courier delivery.
- When the Supabase plan or the slots change, move staging to its own project and supersede this record.
