# 0008. External APIs are replaced by a local mock server in tests

- **Status:** Accepted
- **Date:** 2026-12-09
- **Issue:** #22

## Context

Several routes call Nova Poshta and the Telegram Bot API from the server side:
city and warehouse search, shipment (TTN) creation, owner notifications, the bot.
Tests must not create real shipments or send real messages, must not need real
API keys, and must be able to produce failures (an error answer, an outage) on
demand. `page.route()` cannot help: these requests are made by the Next.js
server, not by the browser.

## Options considered

1. **Call the real APIs with test accounts** — slow, flaky, needs secrets in CI,
   Nova Poshta has no sandbox, failures cannot be triggered.
2. **Mock `fetch` inside the app** (e.g. MSW in the server process) — test code
   would run inside the application, and the app would behave differently under test.
3. **Configurable base URLs + a local HTTP mock server.** The app reads
   `NOVA_POSHTA_API_URL` and `TELEGRAM_API_URL` (defaults: the real APIs); tests
   point them to a small server started by Playwright.

## Decision

Option 3.

- `lib/external-apis.ts` builds every Nova Poshta and Telegram URL.
- `tests/mocks/external-api-server.ts` is started in `globalSetup` on port 4010
  and passed to the app through `webServer.env`.
- Answers are deterministic. Failures are triggered by data, not by shared
  state: a value containing `mock-np-error` gets a Nova Poshta error,
  `mock-np-down` gets HTTP 503. This keeps parallel tests independent.
- The server records every call. Tests read them through the `externalApis`
  fixture and filter by a value unique to the test (a phone, a comment).

## Consequences

- API tests check both sides: the response of our route and the request we sent
  to the external API.
- The app is tested as it runs in production; only two base URLs differ.
- The mock answers only what the app uses. A new Nova Poshta or Telegram method
  needs a handler in the mock.
- Contract drift is not covered: if Nova Poshta changes its API, these tests stay
  green. A separate contract or production smoke check is needed for that.
- Tests that need the mock are skipped when running against an external
  `BASE_URL` (preview, production).
