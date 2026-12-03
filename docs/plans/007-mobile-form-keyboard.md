# Plan: Keyboard and compact form layout

## Goal and scope

Review transaction entry and its pickers, accounts, categories, recurring schedules, history filters, budgets, and restore confirmation on compact mobile screens. Fix shared keyboard and scrolling issues and improve the transaction form hierarchy. Prepare stable `v0.1.1` with native build number 4. Data schemas, validation rules, and signing are outside this change.

## Acceptance criteria

- Opening the keyboard keeps the focused input visible, including dates, notes, and fields near the bottom of a long form. Users can scroll to the form actions and tap them with the keyboard open.
- The transaction keypad yields space to the phone keyboard and returns when it closes. Both transaction types remain fully visible at initial entry, and switching types preserves the entered name.
- Recent transactions and quick categories are distinguishable. Save remains visible when the keyboard is closed on portrait phones, and all controls remain scrollable on short viewports.
- Android Back dismisses the keyboard before dismissing the form. Picking a category, account, date, or note preserves the draft and returns to the compose position.
- The iOS Simulator release file contains the JavaScript bundle and launches on the hosted simulator without Metro. The beta 2 simulator ZIP was missing its bundle.

## Implementation and checks

1. Apply keyboard avoidance and focus scrolling at the shared form surfaces and inspect the related screen layouts.
2. Adjust transaction entry layout and use the established Vietnamese and English strings or add translations where needed.
3. Add tests for focus scrolling bounds, run `bun run verify`, and export both Expo bundles. Exercise an Android build with a small viewport, both languages and themes, and a larger text setting where available. Run or record limitations of iOS simulator checks separately.
4. Open the PR, wait for CI, merge to `main`, and wait for CI on the merge commit. Follow the release guide for the annotated tag, both assets, and publication review.

## Risks and evidence

- Keyboard frame and resize events differ by platform. Check positioning and access to the primary action independently. Test long forms, large text, and returning from a picker while scrolled.
- Use synthetic data. Record observed results and screenshots in `docs/evidence`. Keep any platform or environment gaps explicit.
