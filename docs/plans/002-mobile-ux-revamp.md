# Plan: Flow mobile UX revamp

Status: in progress. The user authorized direct implementation of a new design.

## Goal and non-goals

Make the offline ledger easier to read and faster to use for manual VND entry. Preserve financial semantics, existing data, localization, light/dark modes, privacy controls, and access to all MVP features. Do not add accounts, bank sync, or remote dependencies.

## Acceptance criteria

- Home makes balance, daily spending pace, and the entry action easy to find without showing masked amounts indirectly.
- The entry flow makes amount, type, account, and category discoverable; optional fields do not compete with required ones. Saving, editing, and undo preserve existing behavior.
- History makes date scope and active filters obvious, and clearing filters is discoverable. Keep calendar access and the ability to edit an entry.
- Budget, reports, accounts, recurring transactions, and backups remain reachable. Useful empty states offer a relevant next action.
- Primary controls have at least 48 dp touch targets on Android; exercise compact layout, keyboard handling, and Vietnamese/English in light/dark.

## Implementation and verification

1. Benchmark existing finance products and platform guidance, and audit Flow's existing journeys.
2. Apply the findings to the shared UI and primary journeys; review adjacent routes for regressions.
3. Run focused UI tests, `bun run verify`, and both Expo bundle exports. Build an embedded Android APK and exercise offline entry, history/filtering, editing and persistence on the emulator. Capture before/after evidence. Document any device, accessibility, or locale coverage not run.

## Research and design direction

Use a daily ledger rather than a dashboard dominated by charts. This makes recording and confirming a transaction the primary job; account balances and category-specific pacing remain easy to find.

- [Copilot’s Transactions guide](https://help.copilot.money/en/articles/9554412-transactions-tab-overview) documents search and combinable transaction filters. Give the ledger visible search and an obvious way to clear scope, with calendar and analysis available separately.
- [Copilot’s manual entry guide](https://help.copilot.money/en/articles/4038706-creating-manual-transactions) and [Monarch’s manual entry guide](https://help.monarch.com/hc/en-us/articles/360058441811-Manual-transactions) document explicit save and editable account, date, and category. Use those conventions, but prioritize the amount and do not add transfers, tags, or balance-adjustment toggles.
- [YNAB’s method](https://www.ynab.com/ynab-method) demonstrates category-level planning. Show planned, spent, and remaining amounts; label daily pace as guidance for the named category, not an affordability guarantee.
- Apply [Android accessibility guidance](https://developer.android.com/guide/topics/ui/accessibility/apps) for 48 dp targets and text contrast, and [Apple’s accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility) for adaptable text and status cues beyond color.

This comparison uses published documentation, not hands-on competitor tests. Local VND formatting is a Flow requirement; competitor keypad conventions, user task timings, and preferences have not been established.

## Risk and rollback

Navigation and compact layouts can regress even when automated checks pass. Keep the revamp isolated from persistence and financial logic so an earlier APK can still read the same data. Native iOS verification requires Xcode.
