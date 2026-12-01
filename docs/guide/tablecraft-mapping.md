# TableCraft reference audit

Reference: [tranphucbol/table-craft](https://github.com/tranphucbol/table-craft/tree/83307fd367d4e0fe0eddbd744750a4b328728766), full clone at `83307fd367d4e0fe0eddbd744750a4b328728766`. This is an independently authored mobile adaptation of engineering practices. TableCraft declares GPL-3.0-or-later and includes `LICENSE-EXCEPTION` and `NOTICE`; no upstream implementation, text or configuration is copied. Flow has not selected its own source-code license.

## Repository and agent skills

| TableCraft | Flow |
| --- | --- |
| Bun workspace, `.bun-version`, `bun.lock`, shared TypeScript, ESLint, Prettier and Vitest configuration | Same workspace and shared verification approach, with mobile-specific dependencies and package boundaries |
| `packages/core`, `desktop`, `plugin-api`, `website` | `packages/core`, `database`, `mobile`; Electron, public plugin API and website are outside the MVP |
| `plugins/{duckdb,elasticsearch,etcd,kafka,mssql,mysql,oracle,postgres,redis,sqlite}` and `patches/` | App-private SQLite only; no plugin ecosystem, network database adapters or corresponding upstream patches |
| `AGENTS.md`, contribution/release docs, `docs/` and `test/` | Same separation, with approved finance design, architecture decision, implementation plan, unit/SQLite/device tests and evidence |
| `create-pr`: summary template and evidence upload script | `.github/pull_request_template.md` and `test-evidence`; no automatic evidence upload |
| `local-testing`: databases, manual launch, parallel checkouts, smoke scenarios | `local-testing`: local verification and simulator/device scenarios; no desktop launches or server matrix |

Flow's remaining task-specific skills are `business-rules`, `code-review`, `database-migration`, `feature-development`, `planning`, `release`, `technical-decisions`, and `ui-development`.

## CI/CD and release

| TableCraft workflow | Flow counterpart or exclusion |
| --- | --- |
| `ci.yml`: `verify`, `changes`, `test-db`, `package`, `plugins`, `release` | `ci.yml`: lint, formatting, types, unit and SQLite tests, both mobile bundles, gated draft release. The desktop server matrix, plugin validation and installer packaging do not apply. |
| `publish-channel.yml`: desktop release channel | No automatic distribution channel; use maintainer-approved mobile signing/distribution. |
| `publish-plugins.yml`: plugin publishing | No plugin publishing. |
| `website.yml`: website build and deployment | No deployed runtime website. |
| Desktop packaged-app smoke tests | `native-check.yml` for native validation, distinct from bundle export; device flows must run on an installed build. |
| Release templates, installer notes, signed artifacts, checksums and draft/publish sequence | Flow `.github/release.yml`, `RELEASING.md` and `mobile-build.yml`; EAS is optional, signing/store submission is separately approved, and CI does not automatically publish stores. |

Both projects use pinned tooling and a maintainer-controlled tag/release process as engineering goals. See [GitHub setup](github-setup.md) for Flow checks, protected branches/tags and release environment configuration. Repository settings, hosted runs and signed artifacts are not established by inspecting workflow files.

## Scripts

- Root `lint`, `format`, `typecheck`, `test`, `test:db`, and `verify` cover shared quality controls. Flow uses Expo for development, bundles and native builds, and Maestro for mobile smoke flows when available.
- TableCraft `scripts/api-report/{check,classify,generate,model}.ts` and `scripts/frozen-plugin.ts` protect a plugin API/ABI that Flow does not expose.
- TableCraft `scripts/plugins/{baseline,check,fingerprint,native,pack,publish}.ts` handle plugin validation and releases; Flow has no equivalent release surface.
- TableCraft `scripts/demo-video/{make,pages,storyboard}.ts` and root demo/README/website media commands are documentation/media tooling, not required by the Flow MVP. `scripts/agent-cost/{report,summary}.ts` has no Flow counterpart.
- Flow's `scripts/bootstrap.sh` and `scripts/eas.example.json` address its distinct mobile workspace and optional build infrastructure. The installed app does not depend on GitHub, EAS, or other network services.
