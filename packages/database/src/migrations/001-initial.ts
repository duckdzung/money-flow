// Immutable production DDL. Mirrors the Drizzle schema, plus structural triggers.
export const initialSql = `
CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL,
  opening_balance INTEGER NOT NULL, opened_on TEXT NOT NULL,
  archived_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  CONSTRAINT account_name CHECK (length(trim(name)) > 0),
  CONSTRAINT account_balance CHECK (typeof(opening_balance) = 'integer' AND opening_balance BETWEEN -9007199254740991 AND 9007199254740991),
  CONSTRAINT account_date CHECK (opened_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
  parent_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
  archived_at TEXT, icon TEXT, color TEXT,
  CONSTRAINT category_name CHECK (length(trim(name)) > 0),
  CONSTRAINT category_kind CHECK (kind IN ('income', 'expense')),
  CONSTRAINT category_not_self CHECK (parent_id IS NULL OR parent_id <> id),
  UNIQUE(id, kind)
);
CREATE TABLE transactions (
  id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, occurred_on TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY(category_id, kind) REFERENCES categories(id, kind) ON DELETE RESTRICT,
  CONSTRAINT transaction_kind CHECK (kind IN ('income', 'expense')),
  CONSTRAINT transaction_amount CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 9007199254740991),
  CONSTRAINT transaction_date CHECK (occurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  CONSTRAINT transaction_revision CHECK (typeof(revision) = 'integer' AND revision BETWEEN 1 AND 9007199254740991)
);
CREATE TABLE balance_adjustments (
  id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  delta INTEGER NOT NULL, effective_on TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
  CONSTRAINT adjustment_delta CHECK (typeof(delta) = 'integer' AND delta BETWEEN -9007199254740991 AND 9007199254740991 AND delta <> 0),
  CONSTRAINT adjustment_date CHECK (effective_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
CREATE TABLE budget_versions (
  category_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'expense',
  effective_month TEXT NOT NULL, limit_amount INTEGER NOT NULL,
  PRIMARY KEY(category_id, effective_month),
  FOREIGN KEY(category_id, kind) REFERENCES categories(id, kind) ON DELETE RESTRICT,
  CONSTRAINT budget_kind CHECK (kind = 'expense'),
  CONSTRAINT budget_month CHECK (effective_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  CONSTRAINT budget_limit CHECK (typeof(limit_amount) = 'integer' AND limit_amount BETWEEN 0 AND 9007199254740991)
);
CREATE TABLE recurring_rules (
  id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', anchor_day INTEGER NOT NULL,
  starts_on TEXT NOT NULL, ends_on TEXT, next_due_on TEXT NOT NULL, status TEXT NOT NULL,
  FOREIGN KEY(category_id, kind) REFERENCES categories(id, kind) ON DELETE RESTRICT,
  CONSTRAINT rule_kind CHECK (kind IN ('income', 'expense')),
  CONSTRAINT rule_amount CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 9007199254740991),
  CONSTRAINT rule_anchor CHECK (typeof(anchor_day) = 'integer' AND anchor_day BETWEEN 1 AND 31),
  CONSTRAINT rule_start CHECK (starts_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  CONSTRAINT rule_end CHECK (ends_on IS NULL OR (ends_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND ends_on >= starts_on)),
  CONSTRAINT rule_next CHECK (next_due_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  CONSTRAINT rule_status CHECK (status IN ('active', 'paused', 'archived'))
);
CREATE TABLE recurring_occurrences (
  rule_id TEXT NOT NULL REFERENCES recurring_rules(id) ON DELETE RESTRICT, due_on TEXT NOT NULL,
  status TEXT NOT NULL, transaction_id TEXT UNIQUE REFERENCES transactions(id) ON DELETE SET NULL,
  PRIMARY KEY(rule_id, due_on),
  CONSTRAINT occurrence_date CHECK (due_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  CONSTRAINT occurrence_status CHECK (status IN ('posted', 'skipped')),
  CONSTRAINT occurrence_link CHECK (status = 'posted' OR transaction_id IS NULL)
);
CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value_json TEXT NOT NULL);
CREATE TRIGGER category_parent_insert BEFORE INSERT ON categories WHEN NEW.parent_id IS NOT NULL BEGIN
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM categories p WHERE p.id = NEW.parent_id AND p.parent_id IS NULL AND p.kind = NEW.kind
  ) THEN RAISE(ABORT, 'invalid category parent') END;
END;
CREATE TRIGGER category_structure_immutable BEFORE UPDATE OF parent_id, kind ON categories
WHEN NEW.parent_id IS NOT OLD.parent_id OR NEW.kind <> OLD.kind BEGIN
  SELECT RAISE(ABORT, 'category hierarchy immutable; create and reassign instead');
END;
CREATE TRIGGER budget_parent_insert BEFORE INSERT ON budget_versions
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND parent_id IS NULL) BEGIN
  SELECT RAISE(ABORT, 'budget requires parent category');
END;
CREATE TRIGGER budget_parent_update BEFORE UPDATE OF category_id ON budget_versions
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND parent_id IS NULL) BEGIN
  SELECT RAISE(ABORT, 'budget requires parent category');
END;
`;
