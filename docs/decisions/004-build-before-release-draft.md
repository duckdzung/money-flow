# 004 — Build mobile packages before drafting a release

Status: agreed. Date: 2026-12-02.

## Context

[Decision 003](003-ci-local-native-builds.md) moved builds to GitHub runners. Its release process still required the maintainer to start a separate build after CI created a draft. Flow needs the test packages ready when the maintainer opens that draft.

## Options

Build native packages on every PR as TableCraft does for desktop, keep a separate manual build for every release, or build packages automatically on version tags.

## Decision

Keep `verify` on PRs, pushes to `main`, and version tags. After verification and validation of an annotated tag on `main`, CI calls the mobile workflow and waits for both platform jobs. The release job collects the Android test APK and iOS simulator ZIP into a draft. Only that job needs permission to write releases. The maintainer reviews and publishes the draft.

## Consequences

PRs retain the current checks and Expo exports. Maintainers can run the native compile workflow when reviewing changes that affect platform builds. A runner or build failure delays the draft until both files are ready. The Android test APK and unsigned iOS simulator ZIP have the same distribution limits as in decision 003.
