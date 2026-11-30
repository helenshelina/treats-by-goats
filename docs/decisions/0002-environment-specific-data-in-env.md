# 0002. Environment-specific and business data live in env, not code

- **Status:** Accepted
- **Date:** 2026-11-30
- **Issue:** #4

## Context

Supplier requisites (legal name, EDRPOU code, IBAN, bank, signatory) were
hard-coded in `lib/nakladna.ts`. They are not secrets — they are printed on every
invoice — but the repository will be public and used by workshop participants.

## Options considered

1. **Keep in code** — simplest; publishes business details and forces every fork
   to edit source code.
2. **Database table** — editable without deploy; adds a migration, seed and admin UI
   for data that changes almost never.
3. **Environment variables** (`SUPPLIER_*`) with fictional values in `.env.example`.

## Decision

Option 3. `getSupplier()` reads the variables and **fails with a clear error**
if any is missing, because an accounting document with empty fields is worse
than no document.

## Consequences

- Real values live in Vercel only; local, CI and workshop use fictional ones.
- A missing variable breaks nakladna generation — covered by a test.
- Same rule for any future business or environment-specific data.
