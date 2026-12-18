# Decisions

Short records of decisions that shaped the project: what we chose, what else we
considered and why. One file per decision, numbered in order. A decision is never
edited after it is accepted — if it changes, a new record supersedes it.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-fresh-public-repository.md) | Publish as a new repository with fresh history | Accepted |
| [0002](0002-environment-specific-data-in-env.md) | Environment-specific and business data live in env, not code | Accepted |
| [0003](0003-issue-driven-workflow.md) | Issue-driven workflow on GitHub | Accepted |
| [0004](0004-baseline-migration.md) | Single baseline migration for the existing schema | Accepted |
| [0005](0005-playwright-test-runner.md) | One Playwright runner with projects per test type | Accepted |
| [0006](0006-locator-strategy.md) | Locator strategy: user-facing first, test ids where needed | Accepted |
| [0007](0007-fixtures-and-test-data.md) | Fixtures own test data and clean it up | Accepted |
| [0008](0008-external-api-mock-server.md) | External APIs are replaced by a local mock server in tests | Accepted |
| [0009](0009-database-and-rls-tests.md) | Database and RLS tests use the anon key and a SQL schema guard | Accepted |
| [0010](0010-staging-in-shared-supabase-project.md) | Staging lives in the public schema of a shared Supabase project | Accepted |

New record: copy [`template.md`](template.md) to `NNNN-short-title.md`.
