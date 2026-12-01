# 001 — Implement Flow mobile
Status: implementation in progress. Read design/system-design.md, business-rules.md and UI v1.6.
- Bootstrap + lockfile + CI and native smoke builds; keep existing agent gates.
- Domain money/date, repository contracts, schema and migration (reference SQL), integration fixtures.
- Accounts/categories/entry/history incl. edits, undo, and privacy.
- Budget effective versions, reports/review, recurrence and backup.
- UI parity, localization, accessibility, restart/offline and device testing.
Acceptance: opening + signed entries + adjustments = closing; old edits propagate; no duplicate recurrence; old budgets stay stable; no invalid restore mutates existing data; no network dependency. Each change gets automated tests and real-device/simulator evidence where relevant. No publish without approval.

## Verification and risks

- Compare a pinned TableCraft clone by repository structure, skills, workflows, scripts and release controls. Preserve mobile-specific quality gates rather than copying desktop code.
- Verify core invariants with fixed local dates, cross-month, overflow and invalid-reference cases; exercise actual SQLite migrations, transactions, recurrence claims and restore rollback against synthetic fixtures.
- Run `bun run verify` and export both Expo mobile bundles. For each platform, install a native build, exercise onboarding, entry/edit/delete, filters/calendar, budgets/review, recurrence, backup/restore and restart offline. Compare both languages and themes against v1.6 at a small viewport; record actual device/OS and test results.
- Toolchain, native integration and UI parity are independent evidence gates: passing an export or desktop SQLite test is not evidence of native behavior. Record blocked checks and exact prerequisites; do not publish, sign or change remote repository settings.
