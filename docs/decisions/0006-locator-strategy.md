# 0006. Locator strategy: user-facing first, test ids where needed

- **Status:** Accepted
- **Date:** 2026-12-01
- **Issue:** #18

## Context

UI tests break most often because of locators, not because of real bugs. We
need one rule for how tests find elements, and a convention for test ids.

## Options considered

1. **CSS/XPath selectors** — quick to write, break on any markup or styling change.
2. **`data-testid` everywhere** — stable, but tests stop checking what users see,
   and attributes get added "just in case".
3. **User-facing locators first, `data-testid` only where they cannot work.**

## Decision

Option 3, in this order:

1. `getByRole` with an accessible name (buttons, links, headings, form fields).
2. `getByLabel`, `getByPlaceholder`, `getByText` for elements without a role.
3. `getByTestId` for elements with no stable role or text: containers
   (`product-card`), repeated blocks, dynamic values (`product-price`,
   `cart-count`, `cart-total`). A test id can narrow the scope, and a
   role-based locator finds the element inside it.

Test ids are kebab-case and describe **what** the element is, not how it looks.
They are added in the same PR as the test that needs them. No CSS/XPath selectors.

## Consequences

- Role-based locators also catch accessibility regressions (a heading replaced by a `div` fails the test).
- A small number of `data-testid` attributes in components, each used by a test.
- Locators live in Page Objects (`tests/pages`), not in test bodies.
