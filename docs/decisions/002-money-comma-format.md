# 002 — Money always uses commas as the thousands separator

Status: agreed. Date: 2026-12-01.

Money amounts are always grouped with commas (`1,250,000 ₫`), in both the
Vietnamese and English UI. This overrides the previous locale-aware behaviour,
where `vi-VN` grouped with dots (`1.250.000 ₫`) and `en-US` with commas.

## Implementation

- `formatMoney(value)` in `packages/mobile/src/model.ts` is the single
  display formatter for money amounts. The shared `Money` component in
  `packages/mobile/src/ui.tsx` uses it, so Overview, History, Reports,
  Budgets and Management all change together.
- `displayInput(value)` in the same file is the single input formatter. It
  no longer takes a locale and always regroups with commas. It is used by the
  entry amount field, history amount-range filters, budget limits and
  recurring amounts. `moneyInput` already parses comma-grouped input.
- The remaining locale-aware number formats are unchanged on purpose:
  percent values, compact chart-axis labels (whose units are locale-specific)
  and CSV export, which keeps raw integer amounts.

## Rationale

The owner asked for comma grouping on every screen, so the product rule is
now explicit instead of following the device locale.
