import { type Kind } from '@flow/core';
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

const kind = () => text({ enum: ['income', 'expense'] }).$type<Kind>();
const dateShape = '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]';
const monthShape = '[0-9][0-9][0-9][0-9]-[0-9][0-9]';
const safe = 9007199254740991;

const dateCheck = (column: AnySQLiteColumn) =>
  sql`${column} glob ${sql.raw(`'${dateShape}'`)}`;
const integerCheck = (column: AnySQLiteColumn, min: number, max = safe) =>
  sql`typeof(${column}) = 'integer' and ${column} between ${sql.raw(String(min))} and ${sql.raw(String(max))}`;
const kindCheck = (column: AnySQLiteColumn) =>
  sql`${column} in ('income', 'expense')`;

export const accounts = sqliteTable(
  'accounts',
  {
    id: text().primaryKey().notNull(),
    name: text().notNull(),
    openingBalance: integer('opening_balance').notNull(),
    openedOn: text('opened_on').notNull(),
    archivedAt: text('archived_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('account_name', sql`length(trim(${t.name})) > 0`),
    check('account_balance', integerCheck(t.openingBalance, -safe)),
    check('account_date', dateCheck(t.openedOn)),
  ],
);

export const categories = sqliteTable(
  'categories',
  {
    id: text().primaryKey().notNull(),
    name: text().notNull(),
    kind: kind().notNull(),
    parentId: text('parent_id').references(
      (): AnySQLiteColumn => categories.id,
      {
        onDelete: 'restrict',
      },
    ),
    archivedAt: text('archived_at'),
    icon: text(),
    color: text(),
  },
  (t) => [
    check('category_name', sql`length(trim(${t.name})) > 0`),
    check('category_kind', kindCheck(t.kind)),
    check(
      'category_not_self',
      sql`${t.parentId} is null or ${t.parentId} <> ${t.id}`,
    ),
    unique().on(t.id, t.kind),
    index('category_by_parent').on(t.parentId),
  ],
);

export const transactions = sqliteTable(
  'transactions',
  {
    id: text().primaryKey().notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, {
        onDelete: 'restrict',
      }),
    categoryId: text('category_id').notNull(),
    kind: kind().notNull(),
    amount: integer().notNull(),
    occurredOn: text('occurred_on').notNull(),
    name: text().notNull().default(''),
    note: text().notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    revision: integer().notNull().default(1),
  },
  (t) => [
    check('transaction_kind', kindCheck(t.kind)),
    check('transaction_amount', integerCheck(t.amount, 1)),
    check('transaction_date', dateCheck(t.occurredOn)),
    check('transaction_revision', integerCheck(t.revision, 1)),
    foreignKey({
      columns: [t.categoryId, t.kind],
      foreignColumns: [categories.id, categories.kind],
    }).onDelete('restrict'),
    index('tx_by_date').on(sql`${t.occurredOn} desc`, t.id),
    index('tx_by_account_date').on(t.accountId, t.occurredOn),
    index('tx_by_category_date').on(t.categoryId, t.occurredOn),
  ],
);

export const adjustments = sqliteTable(
  'balance_adjustments',
  {
    id: text().primaryKey().notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, {
        onDelete: 'restrict',
      }),
    delta: integer().notNull(),
    effectiveOn: text('effective_on').notNull(),
    note: text().notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    check(
      'adjustment_delta',
      sql`${integerCheck(t.delta, -safe)} and ${t.delta} <> 0`,
    ),
    check('adjustment_date', dateCheck(t.effectiveOn)),
    index('adjustment_by_account_date').on(t.accountId, t.effectiveOn),
  ],
);

export const budgetVersions = sqliteTable(
  'budget_versions',
  {
    categoryId: text('category_id').notNull(),
    kind: text({ enum: ['expense'] })
      .notNull()
      .default('expense'),
    effectiveMonth: text('effective_month').notNull(),
    limitAmount: integer('limit_amount').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.categoryId, t.effectiveMonth] }),
    foreignKey({
      columns: [t.categoryId, t.kind],
      foreignColumns: [categories.id, categories.kind],
    }).onDelete('restrict'),
    check('budget_kind', sql`${t.kind} = 'expense'`),
    check(
      'budget_month',
      sql`${t.effectiveMonth} glob ${sql.raw(`'${monthShape}'`)}`,
    ),
    check('budget_limit', integerCheck(t.limitAmount, 0)),
  ],
);

export const recurringRules = sqliteTable(
  'recurring_rules',
  {
    id: text().primaryKey().notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, {
        onDelete: 'restrict',
      }),
    categoryId: text('category_id').notNull(),
    kind: kind().notNull(),
    amount: integer().notNull(),
    name: text().notNull().default(''),
    note: text().notNull().default(''),
    anchorDay: integer('anchor_day').notNull(),
    startsOn: text('starts_on').notNull(),
    endsOn: text('ends_on'),
    nextDueOn: text('next_due_on').notNull(),
    status: text({ enum: ['active', 'paused', 'archived'] }).notNull(),
  },
  (t) => [
    check('rule_kind', kindCheck(t.kind)),
    check('rule_amount', integerCheck(t.amount, 1)),
    check('rule_anchor', integerCheck(t.anchorDay, 1, 31)),
    check('rule_start', dateCheck(t.startsOn)),
    check(
      'rule_end',
      sql`${t.endsOn} is null or (${dateCheck(t.endsOn)} and ${t.endsOn} >= ${t.startsOn})`,
    ),
    check('rule_next', dateCheck(t.nextDueOn)),
    check('rule_status', sql`${t.status} in ('active', 'paused', 'archived')`),
    foreignKey({
      columns: [t.categoryId, t.kind],
      foreignColumns: [categories.id, categories.kind],
    }).onDelete('restrict'),
    index('recurrence_due').on(t.status, t.nextDueOn),
  ],
);

export const recurringOccurrences = sqliteTable(
  'recurring_occurrences',
  {
    ruleId: text('rule_id')
      .notNull()
      .references(() => recurringRules.id, {
        onDelete: 'restrict',
      }),
    dueOn: text('due_on').notNull(),
    status: text({ enum: ['posted', 'skipped'] }).notNull(),
    transactionId: text('transaction_id')
      .unique()
      .references(() => transactions.id, {
        onDelete: 'set null',
      }),
  },
  (t) => [
    primaryKey({ columns: [t.ruleId, t.dueOn] }),
    check('occurrence_date', dateCheck(t.dueOn)),
    check('occurrence_status', sql`${t.status} in ('posted', 'skipped')`),
    check(
      'occurrence_link',
      sql`${t.status} = 'posted' or ${t.transactionId} is null`,
    ),
  ],
);

export const settings = sqliteTable('settings', {
  key: text().primaryKey().notNull(),
  valueJson: text('value_json').notNull(),
});
