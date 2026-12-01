# Flow — System Design v1.0
Status: design baseline, implementation pending. 2026-11-28.

## Architecture
Offline Android/iOS, React Native + Expo + TypeScript. Bun workspaces, Expo Router, Zustand (UI preferences and transient state only), i18next, Reanimated, Expo SQLite + Drizzle. No runtime server, API, login or cloud synchronization. Native build credentials are development/release concerns, not runtime dependencies.

```mermaid
flowchart TD
  UI[Mobile screens / Expo Router] --> UC[Application use cases]
  UC --> CORE[Pure TypeScript domain rules]
  UC --> PORT[Repository contracts]
  DB[SQLite repository implementation] --> PORT
  DB --> SQL[(SQLite)]
  UC --> FS[Backup / export adapter]
  UC --> NOTI[Local notifications]
```

Mobile wires the adapters and owns screen state, navigation, localization and device integration. Core owns validation, finance math, calendar and recurrence rules, and repository contracts. Database owns SQLite schema, migration, transaction boundaries and query implementations. Core imports neither mobile nor SQLite. Database never imports mobile. UI must not write SQL or own an independent authoritative balance. Zustand must not duplicate persistent financial data. After commit invalidate/requery affected screens. Use one serialized writer and consistent read transactions for multi-query reports.

## Package layout (target)
```
packages/
  mobile/
    app/                   # Expo Router routes; thin screen composition
    src/
      features/{onboarding,accounts,transactions,categories,budgets,reports,review,recurring,settings,backup}/
      components/          # shared UI, accessible primitives
      theme/               # Flow v1.6 tokens and light/dark
      i18n/                # vi/en and locale-aware formatting
      app-services/        # dependency wiring, file and notification adapters
      store/               # transient UI state
  core/src/
    domain/                # money, calendar, entities and invariants
    use-cases/             # commands, queries, repository contracts
  database/src/
    schema/                # Drizzle definitions
    migrations/            # versioned generated migration SQL
    repositories/          # query implementations and transaction runner
```
Reference SQL is in schema/001-initial.sql; translate to Drizzle definitions/migrations before native integration. Never run both the reference and generated migration on one database.

## Data model
Use one currency (VND) for MVP, integer dong amounts, positive transaction magnitude with explicit income/expense kind; adjustments use signed deltas. All monetary values and arithmetic must fit JavaScript safe integers; practical product limits can be lower. IDs are stable UUID strings. Financial dates are civil YYYY-MM-DD in the configured local calendar; timestamps are UTC ISO strings. Validate real calendar dates in core (SQL shape constraints are not sufficient), no future actual entries, no entries before account opening. A timezone change never rewrites saved dates. Default date is today on device; recurring catch-up uses the device's current local day. Reports use half-open date intervals [start, next period start), never UTC-midnight conversions.

| Table | Role |
|---|---|
| accounts | Opening balance and opening date; archive instead of delete |
| categories | Income/expense, parent optional, stable references; maximum two levels |
| transactions | Income/expense, amount, date, account, category, optional child via parent link, name/note |
| balance_adjustments | Immutable signed delta, effective date and audit timestamp |
| budget_versions | Effective month and limit per expense parent category; no rollover |
| recurring_rules | Monthly rule with anchor day, start, stop, template fields and next due cursor |
| recurring_occurrences | Unique rule + due date; durable posted/skipped state even if posted transaction deleted |
| settings | Persistent language/theme/onboarding/privacy preferences |

## Balance and accounting
`balance(account, throughDate) = opening balance (if opened by date) + signed transactions + signed adjustments throughDate`. Sum signed entries from source of truth; no persisted balance cache in MVP. All opening balances and adjustments are excluded from income/expense. At month boundary nothing is reset or copied. Opening balance for month = balance strictly before month start; closing = balance strictly before next month start (or as-of today in current month). Account opened within a month contributes an opening funding amount separately to bridge opening and closing. Future months are not actual reports. Total includes any balance of archived accounts if historical edits make it nonzero; show archived balance separately and prompt reactivation. Normal archive requires current balance zero. History remains available. Proposed edge-case behavior: historical edits that affect an archived account require reactivation first; backup validation rejects nonzero current archived balances. No hard delete accounts/categories with references.

Adjust balance: compute delta = requested target - current balance inside a write transaction; record delta once. Later edits to older entries recompute current balance without changing the recorded delta. The target was an as-of observation, not a perpetual balance override. UI explains this. Adjustment audit remains append-only; reverse with a new delta rather than deleting. No transfers/reconciliation screens.

Create/edit/delete: validate referenced account/category and type; edits may retain archived categories but not select new archived ones. For account reassignment validate both accounts. Undo of deletion restores original ID and occurrence association if valid; undo of update replays prior values only if version unchanged. All financial mutation, recurrence claims and restore must be atomic; prevent double-tap with disabled submit and stable command ID. No fake income for carry-forward. Negative balance and over-budget are warnings, not hard blocks.

## Budgets / reporting
A version effective YYYY-MM applies to that month and subsequent months until superseded. Editing limit in current month writes that month; older months remain unchanged. No rollovers. For current month, expense includes all matching parent and child transactions; remaining = limit - spent. Daily spending pace = max(remaining,0) / number of days left including today (round down in VND); over-budget amount shown separately. Archived categories remain in historical reports. Use category IDs not names. Name edits update labels across history; no renaming changes amount. All report filters use same query inputs. History search supports normalized Vietnamese accent-insensitive text and exact numeric amount; build normalized search in app, not SQLite NOCASE alone. No materialized monthly summaries until profiling justifies them.

## Recurring
MVP assumption: monthly recurrence first (other frequencies can be added). Due date uses min(anchor day, days in target month), never drifts after February. At launch/resume, catch up due occurrences up through today in chronological order. Each occurrence has unique (rule_id,due_date); write occurrence and transaction atomically, retain occurrence tombstone after user deletes transaction to avoid re-posting. When a reference is no longer valid, pause and surface a recoverable issue; do not silently advance cursor past unposted entry. Rules edit affects future not-yet-claimed occurrences; deletion stops/archives rule, preserves history. Local notification is a reminder, not guarantee of background execution. No assumption that iOS or Android runs code while app closed.

## Data safety and recovery
Enable foreign keys per connection; WAL may be enabled on native after integration test. Run ordered migrations in transactions, check version and avoid destructive fallback. Use parameterized queries. Store DB inside app-private storage. No automatic cloud sync. OS backup policy must be explicitly configured and verified if strict device-only is required. Device access controls are not database encryption. No financial data in analytics/logs. Export via deliberate user action; backup JSON includes version, all source records and settings, not derived summaries. Validate complete candidate dataset in a staging database (IDs, refs, dates, types, totals, archives, recurrence uniqueness); atomic replace only after confirmation, preserve existing database on failure. Warn that uninstall/device loss can delete local data; manual file export required. Encryption/biometric lock remain optional decisions; do not claim encryption by default.

## Use cases and failure UX
- Onboarding creates initial account and settings atomically; no login.
- Transaction form shows amount/name/category/account/date, suggestions never silently change amount. Save one or save and add another; report validation errors inline; show undo when safe.
- Account adjust, archive/reactivate; explain negative balance and direct adjustment exclusions.
- Category create/rename/archive/reassign; prevent depth >2 or mixed kinds; bulk reassign atomic.
- History month/date/type/account/category/amount/query filters; preserve period between history/review/report.
- Reports and review derive from same ledger and period; empty state, budget unset and future period clearly distinguished.
- Backup/export/restore: cancellation, invalid file, disk full and migration failure leave original data intact; show retry and clear user message.

## Implementation and delivery gates
1. Bootstrap mobile, pin dependencies/lockfile, get CI green; build on Android and iOS.
2. Core money/date invariants, SQLite schema and migration + repository integration tests on native adapter.
3. Accounts, categories, entry/history; edit/delete/undo, reactivity; migration and restore tests.
4. Budgets, reports, review, recurrence and backup; onboarding/settings.
5. High-fidelity UI parity with v1.6, accessibility, offline/restart tests, release readiness.
Agent must read business-rules and this document, plan changes in docs/plans, record actual evidence. Keep TableCraft-inspired GitHub Actions/skills; no weakened gates. Run verify, Expo bundle, native build and targeted device tests. No real secrets or release without approval.

## Open decisions / limits
Proposed VND-only, monthly recurrence first, fixed adjustment deltas, budget effective versions and no stored balance cache. Confirm before implementing if scope changes. Reference SQL verified with desktop SQLite only; not generated Drizzle migration, no native app compiled or CI executed in this task. UI v1.6 is reference, not implemented mobile screens. Backend/cloud/multi-currency/transfer/reconciliation excluded.
