# 004 — Mobile controls and navigation

## Goal and acceptance

- Reuse the existing Brand & Resources icon library for account and category choices. Saving an account icon keeps it after reopening or restoring data; existing accounts and backups have a usable fallback. Dropdown triggers and choices show relevant icons without replacing labels.
- Account opening and adjustment fields open a numeric keyboard and group whole VND with commas as the user types. Negative balances remain enterable and financial validation remains unchanged.
- Switching main tabs does not slide or flash the whole screen. No page uses a back arrow as its exit; destinations, dismissal and system navigation still work. Date pagination arrows are not page navigation.
- On compact screens, long expense/income forms scroll. With the keyboard open, focused fields and save controls can be reached. Check both locales, themes and accessible controls.
- Jump directly to a month/year in the transaction date picker and choose any day permitted by the current ledger rules. Future dates and dates before the selected account opened remain invalid.

## Implementation

1. Persist account icon preferences with the account mutation using the existing settings store; no ledger, schema, or backup-version changes.
2. Expand the picker icon catalog and audit the app's selection controls. Reuse the shared calendar for direct date selection. Add formatting for signed account amounts without changing integer VND parsing.
3. Adjust the tab transitions and modal keyboard/scroll layout without introducing a new dependency.

## Verification and risk

- Cover account icon create/edit, omitted changes and backup round trip, plus exact signed amount formatting and parsing with focused tests. Run workspace verification and Android/iOS Expo export.
- Where tooling is available, exercise short and long forms, note keyboard and save, jump to an earlier month and select a day including the account opening boundary, repeat tab switches, close or exit all subpages, and verify selected icons after restart on a simulator/device. Bundle export cannot establish keyboard or animation behavior.
- Watch for grouping that changes the value, hidden-balance leakage, stale restored preferences, inaccessible navigation, and Android/iOS keyboard differences. No release or deployment.
