# Evidence: 003 — Money Flow Figma UI revamp

- Checkout: local source snapshot without Git metadata.
- Environment: macOS arm64, Bun 1.3.10, Java 17, Android API 36 arm64 emulator at 320 × 640. Android runtime checks used synthetic data with Wi-Fi and mobile data disabled.

| Check | Command or steps | Actual result |
| --- | --- | --- |
| Repository checks | `bun run verify` | ESLint, formatting, type checks, 58 unit tests and 11 SQLite tests passed. |
| Mobile bundles | `bun x expo export --platform android --platform ios` from `packages/mobile` | Both Hermes bundles exported successfully. |
| Android build | `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --offline` from `packages/mobile/android` | Build and installation on the emulator passed; this is a local APK, not a published release. |
| Android update and privacy | Installed the revamp over an emulator build with test data. Opened privacy mode, Calendar, Planning → Recurring, Money Map → Android Back, and Management → Dark. | Existing synthetic data was retained; masked Home amounts were absent from the accessibility tree. Checked navigation and opened the dark Management screen. This pass preceded the final onboarding-art size correction. |
| Android create and edit | From a clean Cash account, opened entry, used the keypad and illustrated category picker, saved, opened the item from History, edited and saved again. | Latest APK saved the synthetic expense; History reflected the edit from 5 ₫ to 56 ₫. On the compact viewport the save action is below the keypad and reachable by scrolling. |
| Android delete, undo, and restart | Deleted the test expense, confirmed it disappeared, used Undo, force-stopped the app, reopened offline, and visited History. | The restored expense was present both before and after restart. |
| Android onboarding and locale | Cleared only synthetic emulator data, opened onboarding, scrolled to Start Empty, then changed Vietnamese to English in Management. | The primary onboarding action was visible without scrolling; Start Empty opened the dashboard without a transaction composer. Management labels updated to English. |

Screenshots from the final APK: [onboarding](artifacts/figma-ui-revamp/final-onboarding.png), [empty dashboard](artifacts/figma-ui-revamp/final-empty-home.png), [History after undo](artifacts/figma-ui-revamp/final-history.png), and [Management in English](artifacts/figma-ui-revamp/final-management-en.png).

## Limitations

- iOS was exported but not installed or exercised; Xcode and the iOS Simulator are unavailable.
- These are representative native checks, not exhaustive visual parity, a full accessibility audit, or native coverage of every budget, recurring, or backup/restore scenario.
