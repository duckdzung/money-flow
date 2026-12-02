# 005 — GitHub CI and release drafts

## Goal

Use the [pinned TableCraft release flow](https://github.com/tranphucbol/table-craft/blob/83307fd367d4e0fe0eddbd744750a4b328728766/RELEASING.md) as a reference for Flow's tag, package, and draft sequence. Keep the work within CI and release documentation. Store distribution and signing for physical iOS devices are outside this change.

## Acceptance and implementation

- Keep the `verify` job and all existing checks, including both Expo mobile bundles. Run it for pull requests, pushes to `main`, and pushes of `v*` tags.
- Require a stable or beta version tag that is annotated and points to the verified commit in the history of `origin/main`.
- Reuse the existing native build workflow. On a validated tag, build the Android test APK and unsigned iOS simulator app in parallel and upload each as a workflow artifact.
- After both builds succeed, check that the remote tag still matches and attach both files to a GitHub Release draft. Mark beta drafts as prereleases. A rerun can fill missing files on an existing draft without replacing uploaded assets. Skip published releases and stop on ambiguous or failed lookups.
- Document the maintainer's tag, draft review, and publication steps. Branch and tag protection are repository settings.

## Verification and risks

- Lint the workflows and run the existing workspace checks and Expo export. Exercise the release steps with a temporary Git repository and mocked GitHub responses, including a moved tag, missing artifacts, and partial uploads.
- On the next authorized release, confirm that both native jobs complete and GitHub creates one draft with both files. Rerun while the draft exists and confirm that it is preserved. Use an Android device and an iOS simulator to inspect the actual release artifacts before publishing.
- A branch push before a PR is open will wait for an open PR to receive CI. The per-tag concurrency group coordinates draft creation. Wait for CI to finish before editing or publishing the draft. Both native runners must succeed, so an unavailable runner or missing artifact blocks draft creation. The workflow change can be reverted independently of app data and published releases.

Local results are recorded in [verification evidence](../evidence/005-github-ci.md).
