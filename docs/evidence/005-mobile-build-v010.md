# Evidence — mobile-build runs for v0.1.0

## Run #1 — failed (old workflow at the tag)

- Date: 2026-12-01. Run: https://github.com/duckdzung/money-flow/actions/runs/46676177506
- Dispatched manually on tag `v0.1.0`. GitHub runs the workflow definition
  from the selected ref, and the tag points at `016fe8b`, which predates the
  new local-build workflow (merged as `9cd3c6b`). So the run executed the
  old EAS workflow: one `build` job that failed at
  `eas build --platform all --profile production --non-interactive` with
  "Either log in with eas login or set the EXPO_TOKEN environment variable"
  and "An Expo user account is required to proceed."
- No artifacts were produced. The published release was unchanged
  (assets still only the two source archives).
- Lesson: dispatching on the tag cannot run a workflow the tag does not
  contain. The workflow now takes the tag as an input and checks it out,
  so it is dispatched from `main` instead (see decision 003 follow-up).

## Run #2 — pending

- To be run after the tag-input fix merges: dispatch from `main` with
  `tag` = `v0.1.0`, then record the outcome here.
