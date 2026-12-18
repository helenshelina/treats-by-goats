# Treats by Goats

[![CI](https://github.com/helenshelina/treats-by-goats/actions/workflows/ci.yml/badge.svg)](https://github.com/helenshelina/treats-by-goats/actions/workflows/ci.yml) [![Test report](https://img.shields.io/badge/test%20report-Playwright-2EAD33)](https://helenshelina.github.io/treats-by-goats/)

A real online shop of a small Ukrainian goat farm — and a QA portfolio built on top of it.
The shop is live at **[treats-by-goats.farm](https://treats-by-goats.farm)** and serves real customers;
this repository adds a test framework, CI and a documented QA process to it, run the way a product team would.

## What the product does

| Part | Description |
| --- | --- |
| **Web shop** | Catalog with filters, cart, checkout with Nova Poshta delivery or a courier address |
| **Admin** | Password-protected area for the owner: orders, clients, invoices (PDF), shipping labels |
| **Telegram bot** | Order workflow for the owner (weigh-in, payment, shipping), reminders and profile for clients |
| **Integrations** | Supabase (Postgres + RLS), Nova Poshta API, Telegram Bot API, Vercel Cron |

Stack: Next.js 16 · TypeScript · Supabase · Vercel · Playwright · GitHub Actions.

## Testing

One Playwright Test runner for all levels, with shared fixtures, tags and one HTML report.

| Level | What is checked | Where |
| --- | --- | --- |
| **Unit** | Pure logic without the app: cron schedule vs Kyiv time all year round, which orders the daily digest lists, digest text | `tests/unit` |
| **API** | Status codes, response schemas (Zod), negative cases, data written to the database, requests sent to external APIs | `tests/api` |
| **Bot** | Fake Telegram updates sent to the webhook; state verified in the database | `tests/bot` |
| **DB** | Row Level Security from the anon key, schema guard (RLS on every table), consistency of orders and clients ([ADR 0009](docs/decisions/0009-database-and-rls-tests.md)) | `tests/db` |
| **E2E** | User flows in Desktop Chrome, Android (Pixel 7) and iPhone (WebKit) | `tests/e2e` |

Principles:

- **Tests never touch production.** Local and CI databases are built from migrations and fictional seed data; the `db` fixture refuses any non-local database.
- **Each test owns its data.** Factories create unique data, fixtures clean it up; seed data is read-only.
- **External APIs are mocked.** Nova Poshta and Telegram are replaced by a local mock server, so tests never create real shipments or send real messages ([ADR 0008](docs/decisions/0008-external-api-mock-server.md)).
- **User-facing locators first** (`getByRole`), `data-testid` only where there is no stable role or text.
- **Every bug fix ships with a regression test** that fails on the old code.

### Bugs found and fixed

Found during the initial review of the existing product, each filed with steps to reproduce, fixed in its own PR and covered by regression tests:

| Issue | Severity | Bug |
| --- | --- | --- |
| [#7](https://github.com/helenshelina/treats-by-goats/issues/7) | High | Admin API routes accessible without authentication |
| [#8](https://github.com/helenshelina/treats-by-goats/issues/8) | High | Public endpoint created real Nova Poshta shipments |
| [#9](https://github.com/helenshelina/treats-by-goats/issues/9) | High | Telegram webhook accepted forged updates |
| [#10](https://github.com/helenshelina/treats-by-goats/issues/10) | Medium | Client profile exposed personal data by Telegram id (IDOR) |
| [#11](https://github.com/helenshelina/treats-by-goats/issues/11) | Medium | Owner-only bot buttons did not verify the sender |
| [#12](https://github.com/helenshelina/treats-by-goats/issues/12) | Low | Order API trusted prices sent by the browser |
| [#13](https://github.com/helenshelina/treats-by-goats/issues/13) | Low | No login rate limiting; secret in query string |

## Run locally

Requirements: Node.js 20+, Docker or Podman.

```bash
npm ci
npx playwright install
npm run db:start            # local Supabase: migrations + seed
cp .env.example .env.local  # then copy API_URL, ANON_KEY, SERVICE_ROLE_KEY from `npm run db:status`
npm run dev                 # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm test` | All tests (starts the app and the external API mock automatically; stop your own `npm run dev` first) |
| `npm run test:unit` / `test:api` / `test:bot` / `test:db` / `test:e2e` | One level |
| `npm run test:smoke` | Tests tagged `@smoke` |
| `BASE_URL=<url> npm run test:preview` | Read-only `@preview` tests against a deployed app |
| `npx playwright test --ui` | Interactive mode: run and watch tests step by step |
| `npm run test:report` | HTML report of the last run |
| `npm run db:reset` | Rebuild the local database from migrations and seed |

## CI

Every pull request and every push to `main` runs [`ci.yml`](.github/workflows/ci.yml):

1. **Lint & typecheck** — ESLint, `tsc`
2. **Tests** — local Supabase in the runner, production build of the app, the full Playwright suite in Chromium and WebKit; HTML report and failure traces as artifacts
3. **Preview** — [`preview.yml`](.github/workflows/preview.yml): when Vercel finishes a preview deployment of a PR, the `@preview` tests run against it (Protection Bypass for Automation). Previews use a staging database with fictional data, a test Telegram bot and no Nova Poshta key ([ADR 0010](docs/decisions/0010-staging-in-shared-supabase-project.md))
4. **Test report** — [`report.yml`](.github/workflows/report.yml): after CI finishes on `main`, the Playwright HTML report of that run is published to [GitHub Pages](https://helenshelina.github.io/treats-by-goats/)

## How the work is organised

- Every change starts as an [issue](https://github.com/helenshelina/treats-by-goats/issues) (bug, task or feature form) and lands through a pull request that closes it — see [CONTRIBUTING.md](CONTRIBUTING.md).
- Work is planned on a GitHub Project board with weekly milestones.
- Decisions with trade-offs are recorded in [`docs/decisions`](docs/decisions) (ADRs).
- [`docs/feature-map.md`](docs/feature-map.md) maps pages, API routes, bot commands and data — the input for the test plan.

## Monitoring

[`health.yml`](.github/workflows/health.yml) calls `GET /api/health` on production and reads one catalog row from the staging database three times a day. The endpoint runs one light database query and answers `200` or `503`. A failed run means the site or the database is down, and GitHub emails the owner. The regular queries also keep both Supabase Free plan projects from being paused for inactivity. [`staging-migrations.yml`](.github/workflows/staging-migrations.yml) applies new migrations to staging after they reach `main`.

## Repository structure

```
app/, components/, lib/    Next.js application
supabase/                  migrations (schema as code) and seed data
tests/
  unit/ api/ bot/ db/ e2e/ tests by level
  fixtures/                test.extend: db, cleanup, API clients, externalApis, pages; toMatchSchema
  schemas/                 Zod schemas of API responses
  mocks/                   Nova Poshta and Telegram mock server
  pages/                   Page Objects
  data/                    factories and seed references
  utils/                   database client, API helpers, cleanup
docs/                      feature map, decisions
.github/                   CI workflow, issue forms, PR template
```

## Roadmap

- [x] Local database, Playwright framework, CI on every PR
- [x] Security review of the existing product and fixes
- [ ] API tests for every route with schema validation, DB/RLS tests, full bot workflow
- [x] Staging database and tests against Vercel preview
- [ ] E2E checkout flows (BDD), nightly regression, production smoke
- [ ] Accessibility, visual regression, performance (k6), security scans
- [ ] Monitoring, alerting and runbooks; AWS backups
