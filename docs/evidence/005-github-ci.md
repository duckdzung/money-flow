# 005 — GitHub CI verification

Base commit `9cd3c6b` with the local workflow and documentation changes. Environment: macOS arm64, Node 22.22.3, Bun 1.3.10.

| Check                                                                                        | Actual result                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run verify`                                                                             | Lint, formatting, type checks, 69 unit tests and 11 SQLite tests passed.                                                                                                                                                                                                                                                                    |
| `CI=1 EXPO_OFFLINE=1 bun run build --output-dir <temporary-directory>`                       | Metro exported both Android and iOS Hermes bundles.                                                                                                                                                                                                                                                                                         |
| `go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 .github/workflows/ci.yml`         | Workflow lint passed.                                                                                                                                                                                                                                                                                                                       |
| Release step bodies run with Bash in a temporary Git repository using a fixture `gh` command | 10 cases passed. Valid stable and beta tags were accepted. Invalid names, lightweight tags and tags outside main history were rejected. Exact tag matches on a later API page preserved both draft and published releases. A new stable or beta draft used the expected flags. A failed list request stopped creation after partial output. |

## Native packaging before the draft

Base commit `9cd3c6b` with local workflow changes. Environment: macOS arm64, Node 22.22.3, Bun 1.3.10.

- `bun run verify` passed lint, formatting, type checks, 69 unit tests, and 11 SQLite tests.
- `CI=1 EXPO_OFFLINE=1 bun run build --output-dir <temporary-directory>` exported both Android and iOS Hermes bundles.
- `go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12` passed for all workflows.
- Checked the job dependencies and artifact names from the YAML. Both platform jobs run without a dependency on each other, and the release requires their reusable workflow to succeed.
- Ran 17 local cases against the actual tag validation and draft Bash steps using a temporary Git repository, fixture artifacts, and stand-ins for `gh` and `curl`. Passed stable and beta draft creation, invalid and lightweight tags, commits outside main or different from the CI event, moved tags, missing files, release lookup failure, duplicate drafts, existing published releases, complete drafts, and resuming a partial upload. An incomplete asset or a release that was published during the retry stopped the repair.

The new workflow has not run on GitHub Actions. This checkout has no configured Android SDK or full Xcode installation. The next authorized tag can verify native builds, artifact transfer, releases API permissions, and draft attachments on hosted runners. No test release or remote tag was created.
