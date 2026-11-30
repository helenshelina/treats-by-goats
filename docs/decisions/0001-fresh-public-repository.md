# 0001. Publish as a new repository with fresh history

- **Status:** Accepted
- **Date:** 2026-11-30
- **Issue:** #4

## Context

The shop was developed in a private repository with ~160 commits. The project is
becoming a public portfolio and a base for a workshop. The history contains
experiments, a commit from a work email, and hard-coded supplier requisites.
A gitleaks scan of the full history found no secrets.

## Options considered

1. **Make the existing repository public** — keeps the full history; exposes
   everything that was ever committed, including data removed later.
2. **Rewrite history** (`git filter-repo`) — keeps commits but changes every SHA;
   easy to miss something, and the result is still a long noisy history.
3. **New repository, single initial commit** from the cleaned current state —
   nothing from the past leaks; history starts where the QA project starts.

## Decision

Option 3. The old repository stays private as an archive. Before the import,
requisites were moved to env and the tree and history were scanned (gitleaks +
search for phones, emails, IBANs, names).

## Consequences

- Clean history that tells the story of this project from day one.
- Old history is available only in the private archive.
- Vercel must be reconnected to the new repository (#6).
