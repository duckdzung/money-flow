# 003 — CI builds native apps locally instead of EAS

Status: agreed. Date: 2026-12-01.

Release v0.1.0 shipped without an APK or iOS file because the CI release job
only creates a GitHub release with generated notes, and the manual
mobile-build workflow invoked EAS Build, which was never configured: no Expo
project (no `projectId`), no `EXPO_TOKEN` secret, no signing credentials.

## Decision

The manual `mobile-build` workflow now builds natively in CI, reusing the
steps already proven by the `native-check` workflow and the local evidence
in `docs/evidence`:

- Android (ubuntu): `expo prebuild`, then
  `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`.
  The APK is debug-signed (no release keystore is configured), installable
  for testing, and not for store distribution. It is uploaded as a workflow
  artifact and attached to the GitHub release with `gh release upload`.
- iOS (macOS): `expo prebuild`, `pod install`, then an unsigned simulator
  build (`CODE_SIGNING_ALLOWED=NO`). The resulting `.app` is zipped and
  uploaded as a workflow artifact for simulator testing only.

The workflow stays manual (`workflow_dispatch`) and runs after the draft
release exists, so the APK can be attached to it.

## Follow-up — dispatch from main with a tag input

GitHub runs the workflow definition from the selected ref. Dispatching on
the tag therefore runs the workflow version the tag contains, which for
`v0.1.0` was still the old EAS workflow (run #1 failed on the missing
`EXPO_TOKEN`, see `docs/evidence/005-mobile-build-v010.md`). So the
workflow now takes the release tag as a `workflow_dispatch` input and
checks that tag out: dispatch it from `main` and enter the tag, e.g.
`v0.1.0`. The built code is the tag's code; the workflow definition is
`main`'s. Never move a published tag to work around this.

## What this does not solve

- No installable iOS build for real devices: that needs Apple signing
  (Apple Developer account, certificates, provisioning profile). EAS Build
  remains the optional path for that once an Expo project, signing
  credentials, `EXPO_TOKEN` and the release environment are configured.
- No store artifacts: the Android APK is debug-signed with the default
  version code, and there is no AAB. Store distribution needs release
  signing for Android and App Store signing for iOS.

## Verification

The workflow YAML was parsed locally. The Android and iOS steps mirror
`native-check.yml`, whose jobs are the established compile check, and the
`assembleRelease` command matches the local builds recorded in
`docs/evidence/001-mobile-mvp.md` and `004-mobile-controls.md`. The first
real run is the manual dispatch on `v0.1.0`; its outcome must be recorded
in `docs/evidence` before this is treated as proven.
