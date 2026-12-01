#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v bun >/dev/null
command -v node >/dev/null
expected_bun=$(<.bun-version)
if [[ "$(bun --version)" != "$expected_bun" ]]; then
  printf 'Flow requires Bun %s (see .bun-version).\n' "$expected_bun" >&2
  exit 1
fi

# The mobile source and the workspace lockfile live in the checkout.
bun install --frozen-lockfile
