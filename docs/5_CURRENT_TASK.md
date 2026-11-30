# Current Task: T117 — T117 Translate the administrative screens to Hindi
Phase: Phase 23: Analytics, language & polish · Started: 2026-11-30T06:22:02.475Z

## Acceptance criteria
dashboard, products, inventory, stock counts, movements, orders, purchasing, customers, suppliers, warehouses, inbox, settings, users, analytics, assistant, billing, data rights, plan and usage, activity log and the platform console read fully in Hindi through useT(), key-parity test passing, axe checks still zero in Hindi

## Files to touch
src/web/src/pages/*.tsx, src/web/src/components/*.tsx, src/web/src/i18n/en.ts, src/web/src/i18n/hi.ts

## Context (auto-extracted — read this instead of whole documents)
> ⚠ ref not found: T116

## Procedure
1. Write a failing test for the acceptance criteria; run it and confirm it fails for the right reason.
2. Implement the minimum code to pass. Surgical edits only.
3. Run `node engine/engine.mjs gate`. On failure fix the root cause — max 3 attempts, then `node engine/engine.mjs block T117 "<reason>"` and stop.
4. Finish with `node engine/engine.mjs done T117 "<what was built + any decision, 2 sentences>"` (re-runs gates, logs, commits).

## Gates
- typecheck: `npm run typecheck`
- lint: `npm run lint`
- test: `npm test`
- build: `npm run build`
- audit: `npm audit --omit=dev --audit-level=high` _(optional)_
