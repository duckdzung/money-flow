# Flow

Offline Android/iOS personal finance, React Native + Expo + TypeScript + SQLite.
This is an original mobile adaptation of TableCraft's engineering workflow, not a fork or complete replica.

## Bootstrap

Install Node 22 LTS and the Bun version in `.bun-version`. Run `bash scripts/bootstrap.sh` from this directory to install the locked dependencies. For native builds, set up the Android SDK or Xcode with an iOS simulator runtime. Run `bun run verify` before pushing. No application backend is required.
The supplied HTML in `docs/design` is the approved UI reference, not the mobile source.
See CONTRIBUTING.md, RELEASING.md and docs/decisions/001-architecture.md. Set GitHub repository rules and the release environment in repository settings. Do not tag before setup and tests pass.

## Repository operations

See `docs/guide/github-setup.md` for branch rules, approvals, signing, and CI. `docs/guide/tablecraft-mapping.md` compares the reference repository with Flow. CI verifies pull requests, pushes to `main`, and version tags, including exporting mobile bundles. Validated version tags also build an Android test APK and an iOS simulator app and attach both files to a release draft. Native compile checks are available as a separate manual workflow.

## System design baseline

See [System Design](docs/design/system-design.md), [reference SQLite schema](docs/design/schema/001-initial.sql), and [implementation plan](docs/plans/001-mobile-implementation.md).
