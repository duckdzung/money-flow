# 003 — Money Flow Figma UI revamp

Use the [Figma file](https://www.figma.com/design/IuM1EIfu8R43lY9TWne25k) pages **Brand & Resources** and **FINAL · UI & Prototype** as the visual reference for this change. Preserve the existing offline database, ledger rules, navigation access, and restore/undo safety.

## Acceptance criteria

- Use the reference brand, palette, artwork, iconography, and navigation across the dashboard, entry, history, planning, reports, management, and onboarding.
- Render actual app data and support empty, masked, and applicable warning/error states. Do not leak masked amounts through charts or accessibility labels.
- Keep entry, edit, delete/undo, filters/calendar, budget and recurring forms, accounts/categories, and backup/restore usable. Retain Vietnamese and English, light and dark, and accessible touch targets.

## Implementation and verification

1. Adapt the shared brand and UI components to React Native; bring reference assets into the app for offline use.
2. Adapt screen families and interactions without changing the core/database layers.
3. Verify lint, formatting, type checks, unit and SQLite tests, and Expo exports for Android and iOS. Compare the main flows against the Figma references. On available simulators/devices, exercise fresh onboarding, transaction create/edit/delete with undo, filter/calendar, navigation, settings, and representative masked/theme/locale states at compact widths. Record actual checks and any unavailable platforms in `docs/evidence`.

Watch for interrupted entry, changes to navigation/back behavior, layout clipping in translated screens, and indirect exposure in private mode. Native and visual verification are separate from bundle export. No publication or deployment is part of the change.
