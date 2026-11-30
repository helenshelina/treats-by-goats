# 0003. Issue-driven workflow on GitHub

- **Status:** Accepted
- **Date:** 2026-11-30
- **Issue:** #3

## Context

One person plays product owner, developer and QA. The repository should show how
work is planned, tracked and verified, the way a team would do it.

## Options considered

1. **External tracker** (Jira, Linear) — familiar in companies; not visible from
   the repository, links between commits and tickets need integrations.
2. **GitHub Issues + Projects** — tickets, board, PRs and commits in one place,
   linked natively (`#N`, `Closes #N`).

## Decision

Option 2. Issue forms for bug / task / feature, labels for type, priority and
severity, milestones per week, a Project board with auto-add. Branches
`<issue>-<slug>`, Conventional Commits with `(#N)`, PRs close issues on merge.
Investigations and decisions are recorded here in `docs/decisions/`, not in PRs.

## Consequences

- Every change is traceable: issue → branch → commits → PR → board.
- Slight overhead for tiny changes — accepted.
