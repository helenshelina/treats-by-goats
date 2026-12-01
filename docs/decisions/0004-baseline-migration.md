# 0004. Single baseline migration for the existing schema

- **Status:** Accepted
- **Date:** 2026-12-01
- **Issue:** #15

## Context

Tests must never touch production data, so local and CI databases have to be
built from code: migrations + seed. The repository had 14 incremental
migrations, but the first tables (`catalog`, `clients`, `orders`) were created
by hand in the Supabase dashboard, so `supabase db reset` could not rebuild the
schema. Migration file names also did not match the versions recorded in
production (`supabase_migrations.schema_migrations`).

## Options considered

1. **`supabase db pull`** — the standard way; needs the production database
   password on the machine that runs it.
2. **Reconstruct the missing first migration** and keep the 14 incremental ones —
   preserves history, but the history is already inconsistent with production.
3. **One baseline migration** generated from the production catalog
   (columns, constraints, indexes, RLS policies), replacing the old files.

## Decision

Option 3. The schema is small (7 tables, no functions or triggers), the old
files never formed a working chain, and production was read via the catalog
only (schema, no data). Seed data is fictional except the catalog, which is the
shop's public product list.

## Consequences

- `supabase start` / `supabase db reset` build a database identical in structure
  to production; RLS behaves the same (anon reads `catalog` only).
- New schema changes go as new migrations after the baseline.
- Before the first `supabase db push` to production, mark the baseline as already
  applied there: `supabase migration repair --status applied 20261201000000`.
