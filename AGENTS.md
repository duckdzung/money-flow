# Flow — agent guidelines
Read this file, docs/design/specification.md, docs/design/business-rules.md and relevant decisions before editing. Use the relevant skill under .agents/skills. Inspect existing code and reuse patterns. Keep scope small; write a plan in docs/plans for changes spanning modules or changing data. Include acceptance criteria, automated tests, live tests, and risks. Record durable decisions in docs/decisions and actual results in docs/evidence. Never claim unrun tests passed.
## Boundaries
packages/core is pure TypeScript; no React Native, storage or UI. packages/database owns SQLite access and migrations; mobile consumes it. Keep amounts in integer minor units, use local calendar dates for reporting. No server, user accounts, cloud sync or network requirement at runtime. Do not log real financial data or commit credentials.
## Commands
`bun run verify`, `bun run test`, `bun run test:db`, `bun run dev`, `bun run android`, `bun run ios`. Run from root. Read local-testing before native builds. Do not publish or push tags without explicit maintainer approval. Do not weaken failing checks or change scope silently.

## Delivery gates
CI must verify lint, formatting, type checks, unit tests, SQLite checks and Expo bundle export. For native changes run the appropriate simulator/device build; record actual evidence. For release read RELEASING.md and docs/guide/github-setup.md. Never call smoke tests full integration coverage.

## System design
Read docs/design/system-design.md and docs/design/schema/001-initial.sql before implementing persistence or financial logic. Reference SQL is a design fixture, not a production migration. Follow docs/plans/001-mobile-implementation.md.
