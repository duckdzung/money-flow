-- Reference SQLite design, not a generated Drizzle migration.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE accounts (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL CHECK(length(trim(name))>0),
 opening_balance INTEGER NOT NULL CHECK(typeof(opening_balance)='integer' AND opening_balance BETWEEN -9007199254740991 AND 9007199254740991),
 opened_on TEXT NOT NULL CHECK(opened_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
 archived_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE categories (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL CHECK(length(trim(name))>0),
 kind TEXT NOT NULL CHECK(kind IN ('income','expense')), parent_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
 archived_at TEXT, icon TEXT, color TEXT,
 CHECK(parent_id IS NULL OR parent_id<>id), UNIQUE(id,kind)
);
CREATE TABLE transactions (
 id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
 category_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),
 occurred_on TEXT NOT NULL CHECK(occurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
 name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 FOREIGN KEY(category_id,kind) REFERENCES categories(id,kind) ON DELETE RESTRICT
);
CREATE TABLE balance_adjustments (
 id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
 delta INTEGER NOT NULL CHECK(typeof(delta)='integer' AND delta BETWEEN -9007199254740991 AND 9007199254740991 AND delta<>0),
 effective_on TEXT NOT NULL CHECK(effective_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
 note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE budget_versions (
 category_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'expense' CHECK(kind='expense'),
 effective_month TEXT NOT NULL CHECK(effective_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
 limit_amount INTEGER NOT NULL CHECK(typeof(limit_amount)='integer' AND limit_amount BETWEEN 0 AND 9007199254740991),
 PRIMARY KEY(category_id,effective_month), FOREIGN KEY(category_id,kind) REFERENCES categories(id,kind) ON DELETE RESTRICT
);
CREATE TABLE recurring_rules (
 id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
 category_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),
 name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', anchor_day INTEGER NOT NULL CHECK(typeof(anchor_day)='integer' AND anchor_day BETWEEN 1 AND 31),
 starts_on TEXT NOT NULL, ends_on TEXT, next_due_on TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','paused','archived')),
 CHECK(ends_on IS NULL OR ends_on>=starts_on), FOREIGN KEY(category_id,kind) REFERENCES categories(id,kind) ON DELETE RESTRICT
);
CREATE TABLE recurring_occurrences (
 rule_id TEXT NOT NULL REFERENCES recurring_rules(id) ON DELETE RESTRICT, due_on TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('posted','skipped')), transaction_id TEXT UNIQUE REFERENCES transactions(id) ON DELETE SET NULL,
 PRIMARY KEY(rule_id,due_on), CHECK(status='posted' OR transaction_id IS NULL)
);
CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value_json TEXT NOT NULL);
CREATE INDEX tx_by_date ON transactions(occurred_on DESC,id);
CREATE INDEX tx_by_account_date ON transactions(account_id,occurred_on);
CREATE INDEX tx_by_category_date ON transactions(category_id,occurred_on);
CREATE INDEX adjustment_by_account_date ON balance_adjustments(account_id,effective_on);
CREATE INDEX category_by_parent ON categories(parent_id);
CREATE INDEX recurrence_due ON recurring_rules(status,next_due_on);
-- Database-level structural checks supplement core validation.
CREATE TRIGGER category_parent_insert BEFORE INSERT ON categories WHEN NEW.parent_id IS NOT NULL BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM categories p WHERE p.id=NEW.parent_id AND p.parent_id IS NULL AND p.kind=NEW.kind) THEN RAISE(ABORT,'invalid category parent') END;
END;
CREATE TRIGGER category_structure_immutable BEFORE UPDATE OF parent_id,kind ON categories WHEN NEW.parent_id IS NOT OLD.parent_id OR NEW.kind<>OLD.kind BEGIN
 SELECT RAISE(ABORT,'category hierarchy immutable; create and reassign instead');
END;
CREATE TRIGGER budget_parent_insert BEFORE INSERT ON budget_versions WHEN NOT EXISTS(SELECT 1 FROM categories WHERE id=NEW.category_id AND parent_id IS NULL) BEGIN SELECT RAISE(ABORT,'budget requires parent category'); END;
CREATE TRIGGER budget_parent_update BEFORE UPDATE OF category_id ON budget_versions WHEN NOT EXISTS(SELECT 1 FROM categories WHERE id=NEW.category_id AND parent_id IS NULL) BEGIN SELECT RAISE(ABORT,'budget requires parent category'); END;
CREATE VIEW ledger_entries AS
 SELECT id, id AS account_id, opened_on AS effective_on, opening_balance AS delta, 'opening' AS source FROM accounts
 UNION ALL SELECT id, account_id, occurred_on, CASE kind WHEN 'income' THEN amount ELSE -amount END, kind FROM transactions
 UNION ALL SELECT id, account_id, effective_on, delta, 'adjustment' FROM balance_adjustments;
COMMIT;
