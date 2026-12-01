# Flow mobile UI/UX review

Date: 2026-11-29. Scope: `packages/mobile` (Expo/React Native, offline VND ledger, vi/en, light/dark).
Method: **static source review + computed WCAG contrast only**. No app run, no TalkBack/VoiceOver, no iOS, no user testing. Items marked *verify* need a device check before acting.
Baseline: WCAG 2.2 AA, Android 48dp / Apple 44pt targets, Material 3 + HIG, Nielsen heuristics, finance-app conventions (YNAB, Monarch, Copilot per `docs/plans/002`).

Agent rules: fix by priority; keep scope per item small; follow `AGENTS.md` (core stays pure, no new deps without approval, record results in `docs/evidence`). Do not claim a check passed unless run.

## What is already good (keep)

- Token-based light/dark palette (`theme.ts`); text contrast passes AA: muted/paper 5.9, muted/soft 4.95, accent/paper 6.6, income/expense 6.4–6.5, dark muted 5.5–8.1.
- `Btn` min 44dp, header/icon buttons 48dp, tab bar 70dp; roles/labels/state set on most `Pressable`s (88 a11y props); `InlineError` is `alert` + live region; modal sets `accessibilityViewIsModal`.
- Reduce-motion honoured (tabs, `Reveal`, `Sheet`); privacy mode masks amounts in text and a11y labels; delete has Undo; dirty-close confirmation; keyboard handling (`keyboardShouldPersistTaps`, `KeyboardAvoidingView`); empty state has illustration + CTA.
- Entry is amount-first with a custom VND keypad (`000`, backspace), recent categories/suggestions, budget impact preview.

## Findings (priority order)

### P1 — accessibility / correctness of feedback

**U1. Control boundaries fail non-text contrast (WCAG 1.4.11, need 3:1).**
Measured: `line` vs bg/paper = 1.23/1.29 (light), 1.73/1.49 (dark). `Field`/`Choice`/`PickerField` rely on `p.line` borders (`ui.tsx:561,673`); `filled` variants use a transparent border on `paper` over `bg` (~1.07), so inputs look like plain blocks.
Fix: add `outline` token ≥3:1 against `paper` and `bg` in both themes (use for input/select/chip borders); keep `line` for dividers only. Re-check with a contrast script.

**U2. Status toast is not announced and uses raw colors.** `flow.tsx:250-296` ("Saved", "Deleted", Undo) has no `accessibilityLiveRegion`/`alert`; screen-reader users get no confirmation and may miss Undo. Text uses `#fff`.
Fix: wrap in `accessibilityLiveRegion="polite"` + `accessibilityRole="alert"`; keep Undo toast until dismissed (already), use a `onToast` token. Offset `bottom + 76` hard-codes tab-bar height — derive from the actual bar/insets (*verify* on `recurring` and no-tab screens).

**U3. Text size does not scale safely.** 56 literal `fontSize`s; 22 are 11–12 (tab labels `flow-tab-bar.tsx:120`, field labels, chips, history/entry captions). No `maxFontSizeMultiplier` or `adjustsFontSizeToFit` anywhere; fixed heights (tab bar 70, keypad 50, amount 36/26, history bars 78). `type` tokens used only 8 times; `spacing` tokens 0 times. Only History checks `fontScale`.
Fix: floor body-supporting text at 12 (prefer 13); replace literals with `type.*`; cap multiplier (~1.3) on tab bar, keypad, chips; let rows grow (use `minHeight`); test at 200% font on a 320dp device.

**U4. Large money values can clip.** `Money` (`ui.tsx:257`) never shrinks or limits lines; 10-digit VND at 30sp + 200% font overflows narrow cards (`Metric large`, History hero, Home balance).
Fix: `numberOfLines={1}` + `adjustsFontSizeToFit` + `minimumFontScale≈0.6` for `big`; for lists consider compact notation only if exact value is reachable.

### P2 — flow and discoverability

**U5. Entry form: Save is inside the scrolling content.** `entry.tsx:1278-1294`; on 320×640 Save sits under the keypad (confirmed in `docs/evidence/003`). `Sheet` already supports `footer` (`ui.tsx:948`).
Fix: pin Save (and amount summary) in the `Sheet` footer; keypad + fields scroll above. Collapse secondary fields (name, note, date) behind one "Details" row when untouched. Target: expense logged in ≤4 taps from Home with defaults.

**U6. "Clear filters" is hidden.** Plan `002` required it to be discoverable, but the all-clear button lives in the collapsed "Saved filters" panel (`history.tsx:821-847`); only per-chip clear is visible.
Fix: show a persistent "Clear all" chip next to the active chips when `filterCount>0`; make Empty (`noMatches`) offer the same action.

**U7. History header is control-heavy.** Search, Filter(n), Period, Insights, List/Calendar tabs, Saved filters, Choose day = 7 controls before the first row (`history.tsx:574-820`).
Fix: single sticky row [search field | filter(n)], period as a title dropdown, list/calendar as an icon toggle; move saved filters/day picker into the filter sheet.

**U8. Daily bar chart taps are too small and contradictory.** Day bars are ~10dp wide (30 bars, 2dp gap; `history.tsx:487-518`), and the container is `no-hide-descendants` while each bar has a label+role → not reachable by screen reader and hard to hit.
Fix: make the chart decorative (hidden) and rely on the calendar/day picker for selection, or allow scrub-select of the nearest day with haptic-free visual highlight. Do not keep interactive-but-hidden elements.

**U9. Long lists are not virtualized.** `screen.tsx:195` wraps every screen in one `ScrollView`; History renders `entries.slice(0, shown)` and grows by 50 with a "Load more" button (`history.tsx:467,799`). Fine for hundreds, slow for years of data (*verify* with 5k rows).
Fix: `SectionList`/`FlatList` with sticky date headers and auto-load; keep `Load more` fallback for screen readers if needed.

**U10. Row actions require 3 taps.** No swipe/long-press (0 uses). Delete = row → detail → delete → confirm (`entry.tsx:292-340`), while Undo already exists.
Fix: swipe-to-delete (gesture-handler already installed) with Undo instead of a confirm step for single deletes; keep confirm for bulk/destructive data actions (restore, reset).

**U11. Home "Daily Spending Pace" picks an arbitrary category.** `overview-home.tsx:67-68` chooses the category whose icon is `food`, else the first. This is the product's signature number and reads as global guidance.
Fix: show total "safe to spend today" (overall budget remaining ÷ days left) as the headline and let the user pin one category; label scope explicitly (matches the `002` wording). Needs business-rule check in `docs/design/business-rules.md` before changing logic.

### P3 — consistency and polish

**U12. Two component families.** `Btn`/`Segmented`/`Choice` (`ui.tsx`) vs `FlowButton`/`FlowTabs`/`FlowFieldRow`/`FlowHeading` (`entry-surfaces.tsx`), plus `PickerField`; `Choice` (inline expanding list) and `PickerField` (full picker) solve the same job. 23 hex literals outside `theme.ts` (`#fff` ×5, `#a5c9af`, scrim `#21191f65`, `tileColors`).
Fix: one button/tab/field set built on tokens; retire inline `Choice` for long lists; move literals to theme (`onHero`, `scrim`, `chartBar`).

**U13. Tactile feedback.** Press = opacity only; no `android_ripple`, no haptics. Optional: ripple on Android `Pressable`s; haptics on keypad/save/undo need `expo-haptics` (new dependency → pin a release older than 60 days and get approval).

**U14. Low-contrast decorative/semantic colors.** `heroLine` on hero = 2.0, `gold` on paper = 2.2, `sage` bar on `line` = 2.6. Fine as decoration only; ensure no meaning is carried by them alone (budget over/under, income/expense need text or sign too — *verify* in `overview-plan.tsx`, `report-charts.tsx`).

**U15. Default theme state.** `useUi` initialises `theme: 'light'` (`theme.ts`) while `system` is supported; confirm the saved setting is applied before first paint to avoid a light flash in dark mode (*verify*).

## Suggested order

1. U1, U2, U4 (small, token/component level, low risk).
2. U3 (sweep literals → tokens, then font-scale pass).
3. U5, U6 (highest UX payoff; entry/history only).
4. U7, U8, U10, then U9, U11 (need plan in `docs/plans/` because they change structure or logic).
5. U12–U15 as cleanup.

## Verification gaps to close (not run in this review)

- TalkBack/VoiceOver pass over Home, Entry, History, Reports, Settings.
- 200% font scale and 320dp width, vi + en, light + dark, privacy on.
- Keyboard overlap in Entry/forms on Android and iOS; iOS never installed (`docs/evidence/003,004`).
- Maestro flows (`test/e2e` is empty): add entry, edit, delete+undo, filter+clear, restore.
- Automated checks to add: contrast test over `palettes`; lint rule forbidding literal `fontSize`/hex outside `theme.ts`.

## Acceptance for any fix

All tap targets ≥48dp (≥44 minimum), text ≥4.5:1, control borders ≥3:1, no meaning by color alone, amounts never leak when privacy is on (visual + a11y), layout intact at 200% font, `bun run verify` passes, evidence recorded in `docs/evidence`.
