import {
  compareText,
  dateValue,
  firstDueOn,
  id,
  integer,
  monthValue,
  nextMonth,
  requireValue,
  safe,
} from './primitives';
import type {
  CivilDate,
  EntryInput,
  JsonValue,
  Kind,
  Settings,
  Snapshot,
  Timestamp,
  Transaction,
} from './types';

type RecordValue = Record<string, unknown>;

function object(value: unknown, field: string): RecordValue {
  requireValue(
    value !== null && typeof value === 'object' && !Array.isArray(value),
    field,
  );
  const prototype: unknown = Object.getPrototypeOf(value);
  requireValue(prototype === Object.prototype || prototype === null, field);
  return value as RecordValue;
}

function rows<T>(
  value: unknown,
  field: string,
  parse: (row: RecordValue) => T,
): T[] {
  requireValue(Array.isArray(value), field);
  return Array.from(value, (item: unknown) => parse(object(item, field)));
}

/** Native SQLite text bindings may truncate NUL or replace lone surrogates. */
function text(value: unknown, field: string): string {
  // In Unicode mode, a valid surrogate pair is one code point outside this range.
  requireValue(
    typeof value === 'string' &&
      !value.includes('\0') &&
      !/[\uD800-\uDFFF]/u.test(value),
    field,
  );
  return value;
}

export function nonempty(value: unknown, field: string): string {
  const result = text(value, field).trim();
  requireValue(result.length, field);
  return result;
}

function nullable<T>(value: unknown, parse: (input: unknown) => T): T | null {
  return value === null ? null : parse(value);
}

export function timestamp(value: unknown, field: string): Timestamp {
  requireValue(
    typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?Z$/.test(
        value,
      ),
    field,
  );
  dateValue(value.slice(0, 10), field);
  return value;
}

function kindValue(value: unknown): Kind {
  requireValue(value === 'income' || value === 'expense', 'kind');
  return value;
}

function entry(value: RecordValue): Required<Omit<EntryInput, 'occurredOn'>> {
  return {
    accountId: id(value.accountId, 'accountId'),
    categoryId: id(value.categoryId, 'categoryId'),
    kind: kindValue(value.kind),
    amount: integer(value.amount, 'amount', 1),
    name: text(value.name, 'name'),
    note: text(value.note, 'note'),
  };
}

function json(value: unknown, ancestors: Set<object>): JsonValue {
  if (value === null || typeof value === 'boolean' || typeof value === 'string')
    return value;
  if (typeof value === 'number') {
    requireValue(Number.isFinite(value), 'settings');
    return value;
  }
  requireValue(typeof value === 'object' && !ancestors.has(value), 'settings');
  ancestors.add(value);
  const result = Array.isArray(value)
    ? Array.from(value, (item: unknown) => json(item, ancestors))
    : Object.fromEntries(
        Object.entries(object(value, 'settings')).map(([key, item]) => [
          key,
          json(item, ancestors),
        ]),
      );
  ancestors.delete(value);
  return result;
}

export function validateSettings(value: unknown): Settings {
  const input = object(value, 'settings');
  try {
    return Object.fromEntries(
      Object.entries(input).map(([key, item]) => {
        // Only the outer key is raw SQLite TEXT; JSON escapes NUL and lone surrogates in the value.
        nonempty(key, 'settings.key');
        if (key === 'language')
          requireValue(item === 'en' || item === 'vi', 'settings.language');
        if (key === 'theme') {
          requireValue(
            item === 'system' || item === 'light' || item === 'dark',
            'settings.theme',
          );
        }
        if (key === 'onboarded')
          requireValue(typeof item === 'boolean', 'settings.onboarded');
        return [key, json(item, new Set([input]))];
      }),
    );
  } catch (error) {
    if (error instanceof RangeError) requireValue(false, 'settings');
    throw error;
  }
}

function unique<T>(
  values: Iterable<T>,
  key: (value: T) => string,
  field: string,
): Map<string, T> {
  const index = new Map<string, T>();
  for (const value of values) {
    const name = key(value);
    requireValue(!index.has(name), field, 'conflict');
    index.set(name, value);
  }
  return index;
}

type LedgerKind = 'income' | 'expense' | 'funding' | 'adjustments';

interface Delta {
  date: CivilDate;
  kind: LedgerKind;
  amount: number;
}

function checkLedger(deltas: Delta[]) {
  deltas.sort((a, b) => compareText(a.date, b.date));
  let balance = 0n;
  let day = '';
  let month = '';
  let values = { income: 0n, expense: 0n, funding: 0n, adjustments: 0n };
  for (const delta of deltas) {
    if (delta.date !== day) {
      safe(balance, 'balance');
      safe(values.funding, 'openingFunding');
      safe(values.adjustments, 'adjustments');
      day = delta.date;
      const newMonth = day.slice(0, 7);
      if (newMonth !== month) {
        month = newMonth;
        values = { income: 0n, expense: 0n, funding: 0n, adjustments: 0n };
      }
    }
    const amount = BigInt(delta.amount);
    balance += delta.kind === 'expense' ? -amount : amount;
    values[delta.kind] += amount;
    if (delta.kind === 'income' || delta.kind === 'expense')
      safe(values[delta.kind], delta.kind);
  }
  safe(balance, 'balance');
  safe(values.funding, 'openingFunding');
  safe(values.adjustments, 'adjustments');
  return balance;
}

export function validateLedger(snapshot: Snapshot): void {
  const byAccount = new Map<string, Delta[]>();
  const all: Delta[] = [];
  const archived: Delta[] = [];
  for (const account of snapshot.accounts) {
    const opening: Delta = {
      date: account.openedOn,
      kind: 'funding',
      amount: account.openingBalance,
    };
    byAccount.set(account.id, [opening]);
    all.push(opening);
  }
  for (const entry of snapshot.transactions) {
    const delta = {
      date: entry.occurredOn,
      kind: entry.kind,
      amount: entry.amount,
    };
    byAccount.get(entry.accountId)?.push(delta);
    all.push(delta);
  }
  for (const entry of snapshot.adjustments) {
    const delta = {
      date: entry.effectiveOn,
      kind: 'adjustments' as const,
      amount: entry.delta,
    };
    byAccount.get(entry.accountId)?.push(delta);
    all.push(delta);
  }
  for (const { id, archivedAt } of snapshot.accounts) {
    const deltas = byAccount.get(id) ?? [];
    const closing = checkLedger(deltas);
    if (archivedAt !== null) {
      requireValue(closing === 0n, 'archivedBalance', 'nonzero-balance');
      for (const delta of deltas) archived.push(delta);
    }
  }
  checkLedger(all);
  checkLedger(archived);
}

type ActualDateField =
  'openedOn' | 'occurredOn' | 'effectiveOn' | 'effectiveMonth' | 'dueOn';

function parseSnapshot(
  candidate: unknown,
  today: CivilDate,
  retainedDates?: Record<ActualDateField, Set<string>>,
): Snapshot {
  dateValue(today, 'today');
  function actual(field: ActualDateField, key: string, value: string) {
    const cutoff = field === 'effectiveMonth' ? today.slice(0, 7) : today;
    requireValue(
      value <= cutoff || retainedDates?.[field].has(`${key}:${value}`),
      field,
    );
  }
  const input = object(candidate, 'data');
  const snapshot: Snapshot = {
    accounts: rows(input.accounts, 'accounts', (row) => ({
      id: id(row.id),
      name: nonempty(row.name, 'name'),
      openingBalance: integer(row.openingBalance, 'openingBalance'),
      openedOn: dateValue(row.openedOn, 'openedOn'),
      archivedAt: nullable(row.archivedAt, (value) =>
        timestamp(value, 'archivedAt'),
      ),
      createdAt: timestamp(row.createdAt, 'createdAt'),
      updatedAt: timestamp(row.updatedAt, 'updatedAt'),
    })),
    categories: rows(input.categories, 'categories', (row) => ({
      id: id(row.id),
      name: nonempty(row.name, 'name'),
      kind: kindValue(row.kind),
      parentId: nullable(row.parentId, (value) => id(value, 'parentId')),
      archivedAt: nullable(row.archivedAt, (value) =>
        timestamp(value, 'archivedAt'),
      ),
      icon: nullable(row.icon, (value) => text(value, 'icon')),
      color: nullable(row.color, (value) => text(value, 'color')),
    })),
    transactions: rows(input.transactions, 'transactions', (row) => ({
      ...entry(row),
      id: id(row.id),
      occurredOn: dateValue(row.occurredOn, 'occurredOn'),
      createdAt: timestamp(row.createdAt, 'createdAt'),
      updatedAt: timestamp(row.updatedAt, 'updatedAt'),
      revision: integer(row.revision, 'revision', 1),
    })),
    adjustments: rows(input.adjustments, 'adjustments', (row) => ({
      id: id(row.id),
      accountId: id(row.accountId, 'accountId'),
      delta: integer(row.delta, 'delta'),
      effectiveOn: dateValue(row.effectiveOn, 'effectiveOn'),
      note: text(row.note, 'note'),
      createdAt: timestamp(row.createdAt, 'createdAt'),
    })),
    budgetVersions: rows(input.budgetVersions, 'budgetVersions', (row) => ({
      categoryId: id(row.categoryId, 'categoryId'),
      effectiveMonth: monthValue(row.effectiveMonth, 'effectiveMonth'),
      limitAmount: integer(row.limitAmount, 'limitAmount', 0),
    })),
    recurringRules: rows(input.recurringRules, 'recurringRules', (row) => {
      const { status } = row;
      requireValue(
        status === 'active' || status === 'paused' || status === 'archived',
        'status',
      );
      return {
        ...entry(row),
        id: id(row.id),
        anchorDay: integer(row.anchorDay, 'anchorDay', 1),
        startsOn: dateValue(row.startsOn, 'startsOn'),
        endsOn: nullable(row.endsOn, (value) => dateValue(value, 'endsOn')),
        nextDueOn: dateValue(row.nextDueOn, 'nextDueOn'),
        status,
      };
    }),
    recurringOccurrences: rows(
      input.recurringOccurrences,
      'recurringOccurrences',
      (row) => {
        const { status } = row;
        requireValue(status === 'posted' || status === 'skipped', 'status');
        return {
          ruleId: id(row.ruleId, 'ruleId'),
          dueOn: dateValue(row.dueOn, 'dueOn'),
          status,
          transactionId: nullable(row.transactionId, (value) =>
            id(value, 'transactionId'),
          ),
        };
      },
    ),
    settings: validateSettings(input.settings),
  };

  const accounts = unique(snapshot.accounts, ({ id }) => id, 'accounts.id');
  const categories = unique(
    snapshot.categories,
    ({ id }) => id,
    'categories.id',
  );
  const transactions = unique(
    snapshot.transactions,
    ({ id }) => id,
    'transactions.id',
  );
  const rules = unique(
    snapshot.recurringRules,
    ({ id }) => id,
    'recurringRules.id',
  );
  unique(snapshot.adjustments, ({ id }) => id, 'adjustments.id');
  unique(
    snapshot.budgetVersions,
    ({ categoryId, effectiveMonth }) => `${categoryId}:${effectiveMonth}`,
    'budgetVersions',
  );
  unique(
    snapshot.recurringOccurrences,
    ({ ruleId, dueOn }) => `${ruleId}:${dueOn.slice(0, 7)}`,
    'recurringOccurrences',
  );
  requireValue(
    snapshot.settings.onboarded !== true || accounts.size > 0,
    'settings.onboarded',
  );
  if (accounts.size > 0) snapshot.settings.onboarded = true;

  for (const account of accounts.values())
    actual('openedOn', account.id, account.openedOn);
  for (const category of categories.values()) {
    if (category.parentId === null) continue;
    const parent = categories.get(category.parentId);
    requireValue(
      parent?.parentId === null && parent.kind === category.kind,
      'parentId',
    );
    requireValue(
      parent.archivedAt === null || category.archivedAt !== null,
      'parentId',
    );
  }
  for (const transaction of transactions.values()) {
    const account = accounts.get(transaction.accountId);
    requireValue(account, 'accountId', 'not-found');
    requireValue(transaction.occurredOn >= account.openedOn, 'occurredOn');
    actual('occurredOn', transaction.id, transaction.occurredOn);
    requireValue(
      categories.get(transaction.categoryId)?.kind === transaction.kind,
      'categoryId',
    );
  }
  for (const adjustment of snapshot.adjustments) {
    const account = accounts.get(adjustment.accountId);
    requireValue(account, 'accountId', 'not-found');
    requireValue(adjustment.effectiveOn >= account.openedOn, 'effectiveOn');
    actual('effectiveOn', adjustment.id, adjustment.effectiveOn);
    requireValue(adjustment.delta !== 0, 'delta');
  }
  for (const budget of snapshot.budgetVersions) {
    const category = categories.get(budget.categoryId);
    requireValue(
      category?.kind === 'expense' && category.parentId === null,
      'budget.categoryId',
    );
    actual('effectiveMonth', budget.categoryId, budget.effectiveMonth);
  }
  const claimedTransactions = new Set<string>();
  const lastClaimMonths = new Map<string, string>();
  for (const occurrence of snapshot.recurringOccurrences) {
    requireValue(rules.has(occurrence.ruleId), 'ruleId', 'not-found');
    actual('dueOn', occurrence.ruleId, occurrence.dueOn);
    if (occurrence.transactionId !== null) {
      requireValue(
        occurrence.status === 'posted' &&
          transactions.has(occurrence.transactionId),
        'transactionId',
      );
      requireValue(
        !claimedTransactions.has(occurrence.transactionId),
        'transactionId',
        'conflict',
      );
      claimedTransactions.add(occurrence.transactionId);
    }
    const month = occurrence.dueOn.slice(0, 7);
    const previous = lastClaimMonths.get(occurrence.ruleId);
    if (previous === undefined || previous < month)
      lastClaimMonths.set(occurrence.ruleId, month);
  }
  for (const rule of rules.values()) {
    requireValue(accounts.has(rule.accountId), 'accountId', 'not-found');
    requireValue(
      categories.get(rule.categoryId)?.kind === rule.kind,
      'categoryId',
    );
    requireValue(
      rule.endsOn === null || rule.startsOn <= rule.endsOn,
      'endsOn',
    );
    const lastClaimMonth = lastClaimMonths.get(rule.id);
    const floor =
      lastClaimMonth === undefined
        ? rule.startsOn
        : `${nextMonth(lastClaimMonth)}-01`;
    const firstUnclaimedOn = rule.startsOn > floor ? rule.startsOn : floor;
    requireValue(
      rule.nextDueOn === firstDueOn(firstUnclaimedOn, rule.anchorDay),
      'nextDueOn',
    );
  }
  validateLedger(snapshot);
  return snapshot;
}

/** Parse a detached, strict restore candidate before staging and replacing live data. */
export function validateSnapshot(
  candidate: unknown,
  today: CivilDate,
): Snapshot {
  return parseSnapshot(candidate, today);
}

export function validateCommandSnapshot(
  candidate: Snapshot,
  today: CivilDate,
  previous: Snapshot,
  restoredEntry?: Pick<Transaction, 'id' | 'occurredOn'>,
) {
  const month = today.slice(0, 7);
  // A local-day rollback does not change dates already admitted to the ledger.
  const occurredOn = new Set(
    previous.transactions
      .filter((row) => row.occurredOn > today)
      .map(({ id, occurredOn }) => `${id}:${occurredOn}`),
  );
  // Only the live undo capability supplies this exact prior transaction/date.
  if (restoredEntry !== undefined) {
    occurredOn.add(`${restoredEntry.id}:${restoredEntry.occurredOn}`);
  }
  return parseSnapshot(candidate, today, {
    openedOn: new Set(
      previous.accounts
        .filter((row) => row.openedOn > today)
        .map(({ id, openedOn }) => `${id}:${openedOn}`),
    ),
    occurredOn,
    effectiveOn: new Set(
      previous.adjustments
        .filter((row) => row.effectiveOn > today)
        .map(({ id, effectiveOn }) => `${id}:${effectiveOn}`),
    ),
    effectiveMonth: new Set(
      previous.budgetVersions
        .filter((row) => row.effectiveMonth > month)
        .map(
          ({ categoryId, effectiveMonth }) => `${categoryId}:${effectiveMonth}`,
        ),
    ),
    dueOn: new Set(
      previous.recurringOccurrences
        .filter((row) => row.dueOn > today)
        .map(({ ruleId, dueOn }) => `${ruleId}:${dueOn}`),
    ),
  });
}

export interface Backup {
  version: 1;
  data: Snapshot;
}

export function createBackup(snapshot: Snapshot): Backup {
  return { version: 1, data: snapshot };
}

export function validateBackup(candidate: unknown, today: CivilDate): Snapshot {
  const input = object(candidate, 'backup');
  requireValue(input.version === 1, 'version');
  return validateSnapshot(input.data, today);
}
