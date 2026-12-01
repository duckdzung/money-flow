import {
  compareText,
  dateValue,
  daysInMonth,
  integer,
  monthValue,
  requireValue,
  safe,
} from '../domain/primitives';
import type {
  CivilDate,
  Id,
  Kind,
  Month,
  Snapshot,
  Transaction,
} from '../domain/types';

interface LedgerAmounts {
  opening: bigint;
  openingFunding: bigint;
  income: bigint;
  expense: bigint;
  adjustments: bigint;
}

function emptyAmounts(): LedgerAmounts {
  return {
    opening: 0n,
    openingFunding: 0n,
    income: 0n,
    expense: 0n,
    adjustments: 0n,
  };
}

function closing(row: LedgerAmounts): bigint {
  return (
    row.opening +
    row.openingFunding +
    row.income -
    row.expense +
    row.adjustments
  );
}

function ledger(
  snapshot: Snapshot,
  through: CivilDate,
  start?: CivilDate,
  accountId?: Id,
) {
  const result = emptyAmounts();
  const byAccount = new Map<Id, LedgerAmounts>();
  for (const account of snapshot.accounts) {
    if (accountId !== undefined && account.id !== accountId) continue;
    const row = emptyAmounts();
    byAccount.set(account.id, row);
    if (account.openedOn <= through) {
      row[
        start !== undefined && account.openedOn < start
          ? 'opening'
          : 'openingFunding'
      ] = BigInt(account.openingBalance);
    }
  }
  for (const entry of snapshot.transactions) {
    const row = byAccount.get(entry.accountId);
    if (row === undefined || entry.occurredOn > through) continue;
    if (start !== undefined && entry.occurredOn < start) {
      row.opening += BigInt(
        entry.kind === 'income' ? entry.amount : -entry.amount,
      );
    } else row[entry.kind] += BigInt(entry.amount);
  }
  for (const entry of snapshot.adjustments) {
    const row = byAccount.get(entry.accountId);
    if (row === undefined || entry.effectiveOn > through) continue;
    row[
      start !== undefined && entry.effectiveOn < start
        ? 'opening'
        : 'adjustments'
    ] += BigInt(entry.delta);
  }
  let archived = 0n;
  for (const account of snapshot.accounts) {
    const row = byAccount.get(account.id);
    if (row === undefined) continue;
    result.opening += row.opening;
    result.openingFunding += row.openingFunding;
    result.income += row.income;
    result.expense += row.expense;
    result.adjustments += row.adjustments;
    if (account.archivedAt !== null) archived += closing(row);
  }
  return { result, byAccount, archived };
}

export function accountBalance(
  snapshot: Snapshot,
  accountId: Id,
  throughDate: CivilDate,
): number {
  const row = ledger(
    snapshot,
    dateValue(throughDate),
    undefined,
    accountId,
  ).byAccount.get(accountId);
  requireValue(row, 'accountId', 'not-found');
  return safe(closing(row), 'balance');
}

/** A clock/timezone change can put previously accepted local dates ahead of today. */
export function hasFutureActuals(
  snapshot: Snapshot,
  today: CivilDate,
): boolean {
  dateValue(today, 'today');
  const month = today.slice(0, 7);
  return (
    snapshot.accounts.some(({ openedOn }) => openedOn > today) ||
    snapshot.transactions.some(({ occurredOn }) => occurredOn > today) ||
    snapshot.adjustments.some(({ effectiveOn }) => effectiveOn > today) ||
    snapshot.budgetVersions.some(
      ({ effectiveMonth }) => effectiveMonth > month,
    ) ||
    snapshot.recurringOccurrences.some(({ dueOn }) => dueOn > today)
  );
}

export function balances(snapshot: Snapshot, throughDate: CivilDate) {
  const { result, byAccount, archived } = ledger(
    snapshot,
    dateValue(throughDate),
  );
  return {
    accounts: snapshot.accounts.map(({ id, archivedAt }) => ({
      accountId: id,
      balance: safe(closing(byAccount.get(id) ?? emptyAmounts()), 'balance'),
      archived: archivedAt !== null,
    })),
    total: safe(closing(result), 'totalBalance'),
    archivedBalance: safe(archived, 'archivedBalance'),
    needsReactivation: snapshot.accounts.some((account) => {
      const row = byAccount.get(account.id);
      return (
        account.archivedAt !== null && row !== undefined && closing(row) !== 0n
      );
    }),
  };
}

export function monthlyReport(
  snapshot: Snapshot,
  month: Month,
  today: CivilDate,
  accountId?: Id,
) {
  monthValue(month);
  dateValue(today, 'today');
  if (accountId !== undefined) {
    requireValue(
      snapshot.accounts.some(({ id }) => id === accountId),
      'accountId',
      'not-found',
    );
  }
  if (month > today.slice(0, 7)) return { status: 'future' as const, month };
  const start = `${month}-01`;
  const end = `${month}-${daysInMonth(month)}`;
  const throughDate = today < end ? today : end;
  const { result, archived } = ledger(snapshot, throughDate, start, accountId);
  const activity = history(snapshot, {
    from: start,
    through: throughDate,
    accountId,
  });
  const parents = new Map(
    snapshot.categories.map(({ id, parentId }) => [id, parentId ?? id]),
  );
  const totals = new Map<Id, { kind: Kind; amount: bigint }>();
  for (const entry of activity) {
    const categoryId = parents.get(entry.categoryId) ?? entry.categoryId;
    totals.set(categoryId, {
      kind: entry.kind,
      amount: (totals.get(categoryId)?.amount ?? 0n) + BigInt(entry.amount),
    });
  }
  return {
    status: 'actual' as const,
    month,
    throughDate,
    openingBalance: safe(result.opening, 'openingBalance'),
    openingFunding: safe(result.openingFunding, 'openingFunding'),
    income: safe(result.income, 'income'),
    expense: safe(result.expense, 'expense'),
    adjustments: safe(result.adjustments, 'adjustments'),
    closingBalance: safe(closing(result), 'closingBalance'),
    archivedBalance: safe(archived, 'archivedBalance'),
    netIncome: safe(result.income - result.expense, 'netIncome'),
    transactionCount: activity.length,
    categories: [...totals].map(([categoryId, { kind, amount }]) => ({
      categoryId,
      kind,
      amount: safe(amount),
    })),
  };
}

export interface HistoryFilter {
  month?: Month;
  from?: CivilDate;
  through?: CivilDate;
  accountId?: Id;
  categoryId?: Id;
  kind?: Kind;
  amount?: number;
  query?: string;
}

export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .trim();
}

function numericQuery(query: string): bigint | null {
  if (/^\d+$/.test(query)) return BigInt(query);
  if (/^\d{1,3}([., ])\d{3}(?:\1\d{3})*$/.test(query)) {
    return BigInt(query.replace(/[., ]/g, ''));
  }
  return null;
}

export function history(
  snapshot: Snapshot,
  filter: HistoryFilter = {},
): Transaction[] {
  const { month, from, through, accountId, categoryId, kind, amount } = filter;
  if (month !== undefined) monthValue(month);
  if (from !== undefined) dateValue(from, 'from');
  if (through !== undefined) dateValue(through, 'through');
  requireValue(
    from === undefined || through === undefined || from <= through,
    'through',
  );
  if (amount !== undefined) integer(amount, 'amount', 1);
  const query = normalizeSearch(filter.query ?? '');
  const numeric = numericQuery(query);
  const categories = new Map(
    snapshot.categories.map((value) => [value.id, value]),
  );
  const accounts = new Map(
    snapshot.accounts.map((value) => [value.id, value.name]),
  );
  return snapshot.transactions
    .filter((entry) => {
      const category = categories.get(entry.categoryId);
      if (
        (month !== undefined && !entry.occurredOn.startsWith(`${month}-`)) ||
        (from !== undefined && entry.occurredOn < from) ||
        (through !== undefined && entry.occurredOn > through) ||
        (accountId !== undefined && entry.accountId !== accountId) ||
        (categoryId !== undefined &&
          entry.categoryId !== categoryId &&
          category?.parentId !== categoryId) ||
        (kind !== undefined && entry.kind !== kind) ||
        (amount !== undefined && entry.amount !== amount)
      ) {
        return false;
      }
      if (!query) return true;
      if (numeric !== null) return BigInt(entry.amount) === numeric;
      const parent = category?.parentId
        ? categories.get(category.parentId)?.name
        : undefined;
      return [
        entry.name,
        entry.note,
        accounts.get(entry.accountId),
        category?.name,
        parent,
      ].some(
        (value) =>
          value !== undefined && normalizeSearch(value).includes(query),
      );
    })
    .sort(
      (a, b) =>
        compareText(b.occurredOn, a.occurredOn) ||
        compareText(b.createdAt, a.createdAt) ||
        compareText(a.id, b.id),
    );
}

export function budgetStatus(
  snapshot: Snapshot,
  month: Month,
  today: CivilDate,
) {
  monthValue(month);
  dateValue(today, 'today');
  const current = today.slice(0, 7);
  if (month > current) return { status: 'future' as const, month };
  const daysLeft =
    month === current ? daysInMonth(month) - Number(today.slice(8)) + 1 : 0;
  const effective = new Map<Id, Snapshot['budgetVersions'][number]>();
  for (const version of snapshot.budgetVersions) {
    const prior = effective.get(version.categoryId);
    if (
      version.effectiveMonth <= month &&
      (prior === undefined || prior.effectiveMonth < version.effectiveMonth)
    ) {
      effective.set(version.categoryId, version);
    }
  }
  const parents = new Map(
    snapshot.categories.map(({ id, parentId }) => [id, parentId ?? id]),
  );
  const spentByParent = new Map<Id, bigint>();
  for (const entry of history(snapshot, {
    month,
    through: today,
    kind: 'expense',
  })) {
    const parent = parents.get(entry.categoryId) ?? entry.categoryId;
    spentByParent.set(
      parent,
      (spentByParent.get(parent) ?? 0n) + BigInt(entry.amount),
    );
  }
  const budgets = snapshot.categories
    .filter(
      ({ id, parentId, kind, archivedAt }) =>
        parentId === null &&
        kind === 'expense' &&
        (archivedAt === null || effective.has(id) || spentByParent.has(id)),
    )
    .map(({ id: categoryId }) => {
      const version = effective.get(categoryId);
      const spent = spentByParent.get(categoryId) ?? 0n;
      const remaining =
        version === undefined ? null : BigInt(version.limitAmount) - spent;
      return {
        categoryId,
        effectiveMonth: version?.effectiveMonth ?? null,
        limitAmount: version?.limitAmount ?? null,
        spent: safe(spent),
        remaining: remaining === null ? null : safe(remaining),
        overBudget: remaining !== null && remaining < 0n ? safe(-remaining) : 0,
        dailyPace:
          remaining === null || daysLeft === 0
            ? null
            : remaining < 0n
              ? 0
              : safe(remaining / BigInt(daysLeft)),
      };
    });
  return { status: 'actual' as const, month, daysLeft, budgets };
}

export function monthlyReview(
  snapshot: Snapshot,
  month: Month,
  today: CivilDate,
) {
  const report = monthlyReport(snapshot, month, today);
  if (report.status === 'future') return report;
  return {
    ...report,
    budgetStatus: budgetStatus(snapshot, month, today),
  };
}

export function historyCalendar(
  snapshot: Snapshot,
  filter: HistoryFilter = {},
) {
  const byDate = new Map<
    CivilDate,
    { income: bigint; expense: bigint; transactionCount: number }
  >();
  for (const entry of history(snapshot, filter)) {
    const row = byDate.get(entry.occurredOn) ?? {
      income: 0n,
      expense: 0n,
      transactionCount: 0,
    };
    row[entry.kind] += BigInt(entry.amount);
    row.transactionCount += 1;
    byDate.set(entry.occurredOn, row);
  }
  return [...byDate].map(([date, { income, expense, transactionCount }]) => ({
    date,
    income: safe(income, 'income'),
    expense: safe(expense, 'expense'),
    transactionCount,
  }));
}
