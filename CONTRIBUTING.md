# Contributing

This project is run like a team project, even with one person in every role.

## Flow

1. Every piece of work starts as an **issue** (bug, task or feature form) with acceptance criteria.
2. Branch from `main`: `<issue number>-<short-slug>`, e.g. `7-admin-api-auth`.
3. Commits follow [Conventional Commits](https://www.conventionalcommits.org/) and reference the issue:
   `fix(api): require admin session for /api/admin/* (#7)`.
   Types: `feat`, `fix`, `test`, `docs`, `ci`, `chore`, `refactor`.
4. Open a **pull request** using the template, with `Closes #N` so the issue closes on merge.
5. A PR merges only when CI is green and the change has been reviewed.

Longer investigations and design decisions ("which approach and why") live in [`docs/decisions/`](docs/decisions/), not in PR descriptions. A PR links the relevant page when there is one.

## Bugs

- Use the bug report form: steps, expected vs actual, severity, environment, evidence.
- Every bug fix ships with a regression test that fails before the fix.
- Never paste real customer data or secrets into issues, tests or screenshots.

## Tests

- Find elements the way users do: `getByRole` → `getByLabel` / `getByText` → `getByTestId` only where there is no stable role or text ([ADR 0006](docs/decisions/0006-locator-strategy.md)).
- `data-testid` values are kebab-case and describe what the element is (`cart-total`); add them in the PR that adds the test.
- Locators live in Page Objects (`tests/pages`). Tests import `test` and `expect` from `tests/fixtures`.
- Seed data is read-only; a test creates the data it changes and the fixtures clean it up ([ADR 0007](docs/decisions/0007-fixtures-and-test-data.md)).
- No `waitForTimeout`: rely on auto-waiting and web-first assertions.

## Labels

| Group | Labels |
| --- | --- |
| Type | `bug`, `security`, `feature`, `test`, `docs`, `ci`, `infra`, `workshop`, `chore` |
| Priority | `P1` must, `P2` should, `P3` nice to have |
| Bug severity | `sev:high`, `sev:medium`, `sev:low`, `needs-repro` |

Milestones map to weekly iterations.
