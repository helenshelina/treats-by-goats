# 0005. One Playwright runner with projects per test type

- **Status:** Accepted
- **Date:** 2026-12-01
- **Issue:** #17

## Context

The suite covers API, DB, bot webhook and UI tests. They should share config,
fixtures, tags and one HTML report, and run the same way locally and in CI.

## Options considered

1. **Separate tools per type** (Jest/Supertest for API, Playwright for UI) —
   two runners, two reports, duplicated setup.
2. **Playwright Test for everything**, split into projects — `request` fixture
   for API and bot, browser projects for UI.

## Decision

Option 2. Projects: `api` (no browser), `e2e-chromium` (Desktop Chrome),
`e2e-mobile` (Pixel 7 emulation). Tags (`@smoke`, …) select what runs where.

- `webServer` starts the app automatically: `next dev` locally (reuses a running
  server), `build + start` in CI. Setting `BASE_URL` skips it and targets an
  existing deployment (preview, production smoke).
- Retries only in CI; trace on first retry, screenshot and video on failure.
- Env is read from `.env.local`, the same file the app uses locally.

## Consequences

- One command (`npm test`) and one report for all test types.
- Mobile runs on Chromium emulation for now; a WebKit (Mobile Safari) project
  is added with CI, where the browser can be installed (#26).
