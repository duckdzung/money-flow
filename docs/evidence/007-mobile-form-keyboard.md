# Compact mobile form and keyboard review

Checked mobile source `877bdba` and repeated the search and filter checks on `797db9e` on 2026-12-03. The Android emulator ran Android 16 (API 36, ARM64), with a 720 × 1440 px screen at 360 dpi (320 × 640 dp) and three button navigation. Used a test ledger and synthetic input.

## Automated checks and packages

- `bun run verify` passed lint, formatting, type checks, 82 unit tests, and 11 SQLite tests.
- `EXPO_OFFLINE=1 bun run build` exported both Android and iOS Hermes bundles.
- Expo Android prebuild and `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --offline --console=plain` succeeded with JDK 17. The APK installed and reported version `0.1.1`, build `4`, ARM64.
- The beta 2 iOS Simulator ZIP did not contain `Flow.app/main.jsbundle`. This release builds the simulator app in Release mode and verifies the exact package by installing and launching it on a hosted simulator before drafting the release.

## Android interaction checks

| Screen | Observed result |
| --- | --- |
| New transaction | Both type buttons and Save were present on opening. Typing a name hid the app keypad while the phone keyboard was visible. Android Back dismissed the keyboard and kept the draft. Switching between expense and income preserved the name. [Name](artifacts/mobile-form-keyboard/android-name.png) |
| Manual transaction date | Opening manual entry focused the field. The bottom of the field was at y=494 and Done at y=652, above the keyboard at y=778. Tapping Done returned to the draft. [Date](artifacts/mobile-form-keyboard/android-manual-date.png) |
| Transaction note | Typed two lines with the keyboard open. Both the note and Done were visible. Tapping Done dismissed the keyboard and returned to the draft. [Note](artifacts/mobile-form-keyboard/android-note.png) |
| Transaction subcategory | Add new focused the name field. Entered a synthetic name, scrolled the form and tapped Add while the keyboard was still open. Done returned to the original draft with its name intact. |
| Account creation | The opening date at the bottom stayed above the keyboard. Back dismissed the keyboard and left the form open with Save reachable. |
| Recurring schedule | Typed into the note near the bottom. The field stayed above the keyboard. Scrolled and tapped Save with the keyboard open and confirmed the incomplete form showed its validation error. [Recurring note](artifacts/mobile-form-keyboard/android-recurring-note.png) |
| History search and filters | Search accepted text and the navigation bar gave its space to the results while the keyboard was open. On `797db9e`, the history viewport ended at y=778, exactly at the keyboard's top. Typed a maximum amount, scrolled, and applied the filter without closing the keyboard first. |
| Budget and reports | The budget amount and Save were both above the keyboard. Saved a synthetic limit with the keyboard open and opened Reports from the tab bar. [Budget](artifacts/mobile-form-keyboard/android-budget.png) |
| Vietnamese dark theme at 140% system font size | Both transaction types and Save were present. Scrolled to Note, typed with the keyboard visible, and tapped Done without dismissing the keyboard first. [Compose](artifacts/mobile-form-keyboard/android-vi-dark-large.png) |

Compared Android UI Automator bounds with the IME frame reported by `adb shell dumpsys window`. Verified keyboard visibility through `adb shell dumpsys input_method`. Local iOS keyboard interactions were unavailable because the host has Xcode Command Line Tools without `simctl`.
