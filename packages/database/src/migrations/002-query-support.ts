export const querySupportSql = `
CREATE INDEX tx_by_date ON transactions(occurred_on DESC, id);
CREATE INDEX tx_by_account_date ON transactions(account_id, occurred_on);
CREATE INDEX tx_by_category_date ON transactions(category_id, occurred_on);
CREATE INDEX adjustment_by_account_date ON balance_adjustments(account_id, effective_on);
CREATE INDEX category_by_parent ON categories(parent_id);
CREATE INDEX recurrence_due ON recurring_rules(status, next_due_on);
CREATE VIEW ledger_entries AS
  SELECT id, id AS account_id, opened_on AS effective_on, opening_balance AS delta, 'opening' AS source FROM accounts
  UNION ALL SELECT id, account_id, occurred_on, CASE kind WHEN 'income' THEN amount ELSE -amount END, kind FROM transactions
  UNION ALL SELECT id, account_id, effective_on, delta, 'adjustment' FROM balance_adjustments;
`;
