# 004 — Mobile controls and navigation: verification

- `bun run verify`: passed lint, formatting, and workspace type checks; 68 unit tests and 11 SQLite tests passed. Focused cases cover exact signed VND formatting and overflow, calendar bounds and leap days, icon fallback, icon preservation on edit, and SQLite backup/restore followed by reopening.
- `CI=1 EXPO_OFFLINE=1 bunx --no-install expo export --platform android --platform ios --output-dir <temporary-directory>` from `packages/mobile`: both native bundles exported successfully.
- Source review covered account, category, recurring, history, settings, transaction, and report selectors. The remaining left arrows in mobile screen code paginate the calendar; dismissible pages and forms use close/cancel actions.
- Android APK: `bash ./gradlew --offline :app:assembleRelease -PreactNativeArchitectures=arm64-v8a` passed using JDK 17 and a local Android SDK. `apksigner verify` confirmed the debug-key signature; the APK contains `assets/index.android.bundle`. `adb install -r` succeeded on an Android API 36 ARM64 emulator; a cold start reached `MainActivity` and UI Automator found Flow views.
- Not run: iOS native install (`simctl` unavailable), physical device testing, or interactive coverage of keyboard overlap, transition smoothness, deep links, and the compact-screen theme/locale matrix.
