# Releasing

Only a maintainer authorizes a release. Set the app marketing version in a PR and increment the native build numbers. Verify that the checkout is clean and CI is green for the commit on `main`.

1. Create and push an annotated `vX.Y.Z` or `vX.Y.Z-beta.N` tag on the verified commit.
2. Wait for CI to rerun verification, validate the tag, and build Android and iOS in parallel. CI waits for both builds before preparing the draft. A beta draft is marked as a prerelease.
3. Check the draft for both files. `Flow-Android-arm64-<tag>.apk` is a debug-signed test build for ARM64 Android devices. `Flow-iOS-simulator-<tag>.zip` contains an unsigned app with an embedded JavaScript bundle for the simulator. CI installs and launches that app on a hosted iOS Simulator and attaches a launch screenshot to the workflow run. Review the builds on the matching platforms, write highlights, and publish manually.

If a build or upload fails, rerun the failed jobs in GitHub Actions. An existing draft keeps its notes and uploaded files. CI fills in missing files. If GitHub left an incomplete upload, remove that failed asset from the draft first. CI skips already published releases.

Never move a published tag. App Store and real device iOS builds need Apple signing. Android distribution also needs appropriate signing. Local builds are supported. EAS remains optional and requires an Expo project, signing credentials, an `EXPO_TOKEN` secret, and a configured release environment.
