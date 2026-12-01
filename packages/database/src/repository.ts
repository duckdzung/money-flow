import {
  createCommandSession,
  emptySnapshot,
  type JsonValue,
  type Snapshot,
  type SnapshotRepository,
} from '@flow/core';
import { and, DrizzleQueryError, eq, isNotNull, isNull } from 'drizzle-orm';
import { drizzle, type SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy';
import { inTransaction, type SQLiteConnection } from './connection';
import { checkSQLite, migrate } from './migrations';
import {
  accounts,
  adjustments,
  budgetVersions,
  categories,
  recurringOccurrences,
  recurringRules,
  settings,
  transactions,
} from './schema';

type Database = SqliteRemoteDatabase;

function queryDatabase(connection: SQLiteConnection): Database {
  return drizzle(async (sql, params, method) => {
    if (method === 'run') {
      await connection.run(sql, params);
      return { rows: [] };
    }
    const rows = await connection.all(sql, params);
    return { rows: method === 'get' ? rows[0] : rows };
  });
}

async function readSnapshot(db: Database): Promise<Snapshot> {
  // No strict date validation on existing data: clock changes don't un-admit rows.
  return {
    accounts: await db.select().from(accounts).orderBy(accounts.id),
    categories: await db.select().from(categories).orderBy(categories.id),
    transactions: await db.select().from(transactions).orderBy(transactions.id),
    adjustments: await db.select().from(adjustments).orderBy(adjustments.id),
    budgetVersions: await db
      .select({
        categoryId: budgetVersions.categoryId,
        effectiveMonth: budgetVersions.effectiveMonth,
        limitAmount: budgetVersions.limitAmount,
      })
      .from(budgetVersions)
      .orderBy(budgetVersions.categoryId, budgetVersions.effectiveMonth),
    recurringRules: await db
      .select()
      .from(recurringRules)
      .orderBy(recurringRules.id),
    recurringOccurrences: await db
      .select()
      .from(recurringOccurrences)
      .orderBy(recurringOccurrences.ruleId, recurringOccurrences.dueOn),
    settings: Object.fromEntries(
      (await db.select().from(settings).orderBy(settings.key)).map(
        ({ key, valueJson }) => {
          try {
            return [key, JSON.parse(valueJson) as JsonValue];
          } catch {
            throw new Error('Invalid Flow SQLite settings data');
          }
        },
      ),
    ),
  };
}

function changes<Row extends object>(
  before: Row[],
  after: Row[],
  key: (row: Row) => string,
) {
  const old = new Map(before.map((row) => [key(row), row]));
  const next = new Set(after.map(key));
  return {
    removed: before.filter((row) => !next.has(key(row))),
    changed: after.filter((row) => {
      const previous = old.get(key(row));
      return (
        !previous ||
        (Object.keys(row) as (keyof Row)[]).some(
          (field) => previous[field] !== row[field],
        )
      );
    }),
  };
}

const id = (row: { id: string }) => row.id;
const settingRows = (snapshot: Snapshot) =>
  Object.entries(snapshot.settings).map(([key, value]) => ({
    key,
    valueJson: JSON.stringify(value),
  }));

async function persistChanges(db: Database, before: Snapshot, after: Snapshot) {
  const account = changes(before.accounts, after.accounts, id);
  const category = changes(before.categories, after.categories, id);
  const transaction = changes(before.transactions, after.transactions, id);
  const adjustment = changes(before.adjustments, after.adjustments, id);
  const budget = changes(before.budgetVersions, after.budgetVersions, (row) =>
    JSON.stringify([row.categoryId, row.effectiveMonth]),
  );
  const rule = changes(before.recurringRules, after.recurringRules, id);
  const occurrence = changes(
    before.recurringOccurrences,
    after.recurringOccurrences,
    (row) => JSON.stringify([row.ruleId, row.dueOn]),
  );
  const setting = changes(
    settingRows(before),
    settingRows(after),
    (row) => row.key,
  );

  for (const row of occurrence.removed) {
    await db
      .delete(recurringOccurrences)
      .where(
        and(
          eq(recurringOccurrences.ruleId, row.ruleId),
          eq(recurringOccurrences.dueOn, row.dueOn),
        ),
      );
  }
  for (const row of transaction.removed) {
    // SQLite sets linked occurrence.transaction_id to NULL, never removes the claim.
    await db.delete(transactions).where(eq(transactions.id, row.id));
  }
  for (const row of adjustment.removed) {
    await db.delete(adjustments).where(eq(adjustments.id, row.id));
  }
  for (const row of budget.removed) {
    await db
      .delete(budgetVersions)
      .where(
        and(
          eq(budgetVersions.categoryId, row.categoryId),
          eq(budgetVersions.effectiveMonth, row.effectiveMonth),
        ),
      );
  }
  for (const row of rule.removed) {
    await db.delete(recurringRules).where(eq(recurringRules.id, row.id));
  }
  const childrenFirst = (
    a: { parentId: string | null },
    b: { parentId: string | null },
  ) => Number(a.parentId === null) - Number(b.parentId === null);
  for (const row of category.removed.sort(childrenFirst)) {
    await db.delete(categories).where(eq(categories.id, row.id));
  }
  for (const row of account.removed) {
    await db.delete(accounts).where(eq(accounts.id, row.id));
  }
  for (const row of setting.removed) {
    await db.delete(settings).where(eq(settings.key, row.key));
  }

  for (const row of account.changed) {
    await db
      .insert(accounts)
      .values(row)
      .onConflictDoUpdate({ target: accounts.id, set: row });
  }
  for (const row of category.changed.sort((a, b) => childrenFirst(b, a))) {
    await db
      .insert(categories)
      .values(row)
      .onConflictDoUpdate({ target: categories.id, set: row });
  }
  for (const row of transaction.changed) {
    await db
      .insert(transactions)
      .values(row)
      .onConflictDoUpdate({ target: transactions.id, set: row });
  }
  for (const row of adjustment.changed) {
    await db
      .insert(adjustments)
      .values(row)
      .onConflictDoUpdate({ target: adjustments.id, set: row });
  }
  for (const row of budget.changed) {
    const value = { ...row, kind: 'expense' as const };
    await db
      .insert(budgetVersions)
      .values(value)
      .onConflictDoUpdate({
        target: [budgetVersions.categoryId, budgetVersions.effectiveMonth],
        set: value,
      });
  }
  for (const row of rule.changed) {
    await db
      .insert(recurringRules)
      .values(row)
      .onConflictDoUpdate({ target: recurringRules.id, set: row });
  }
  for (const row of occurrence.changed) {
    await db
      .insert(recurringOccurrences)
      .values(row)
      .onConflictDoUpdate({
        target: [recurringOccurrences.ruleId, recurringOccurrences.dueOn],
        set: row,
      });
  }
  for (const row of setting.changed) {
    await db
      .insert(settings)
      .values(row)
      .onConflictDoUpdate({ target: settings.key, set: row });
  }
}

async function clearDataset(db: Database) {
  await db.delete(recurringOccurrences);
  await db.delete(recurringRules);
  await db.delete(budgetVersions);
  await db.delete(adjustments);
  await db.delete(transactions);
  await db.delete(categories).where(isNotNull(categories.parentId));
  await db.delete(categories).where(isNull(categories.parentId));
  await db.delete(accounts);
  await db.delete(settings);
}

type OpenStage = () => Promise<SQLiteConnection>;

async function stageRestore(openStage: OpenStage, candidate: Snapshot) {
  const connection = await openStage();
  try {
    await migrate(connection);
    const db = queryDatabase(connection);
    return await inTransaction(connection, 'BEGIN IMMEDIATE', async () => {
      await persistChanges(db, emptySnapshot(), candidate);
      await checkSQLite(connection);
      return readSnapshot(db);
    });
  } finally {
    // Finish staging and cleanup before any live replacement can commit.
    await connection.close();
  }
}

/** Shared production repository; desktop tests change only the low-level connection. */
export async function openSQLiteRepository(
  connection: SQLiteConnection,
  openStage: OpenStage,
) {
  try {
    await migrate(connection);
  } catch (error) {
    await connection.close().catch(() => undefined);
    throw error;
  }
  const db = queryDatabase(connection);
  let tail = Promise.resolve();
  let closing: Promise<void> | undefined;
  let quarantined = false;
  let connectionClosed = false;

  async function releaseConnection() {
    if (!connectionClosed) {
      await connection.close();
      connectionClosed = true;
    }
  }

  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    if (closing !== undefined)
      return Promise.reject(new Error('Flow database closed'));
    const pending = tail.then(async () => {
      if (quarantined) throw new Error('Flow database unavailable');
      try {
        return await work();
      } catch (error) {
        // Drizzle includes bound values in query errors. Never expose this data.
        if (error instanceof DrizzleQueryError)
          throw new Error('Flow SQLite query failed');
        throw error;
      }
    });
    tail = pending.then(
      () => undefined,
      () => undefined,
    );
    return pending;
  }

  function transact<T>(
    mode: 'BEGIN' | 'BEGIN IMMEDIATE',
    work: () => Promise<T>,
  ) {
    return enqueue(async () => {
      try {
        return await inTransaction(connection, mode, work, () => {
          quarantined = true;
        });
      } catch (error) {
        if (quarantined) await releaseConnection();
        throw error;
      }
    });
  }

  const repository: SnapshotRepository = {
    read: () => transact('BEGIN', () => readSnapshot(db)),
    write: (update) =>
      transact('BEGIN IMMEDIATE', async () => {
        const before = await readSnapshot(db);
        // Keep the comparison snapshot independent even if a repository callback mutates its input.
        const { snapshot, result } = update(
          JSON.parse(JSON.stringify(before)) as Snapshot,
        );
        await persistChanges(db, before, snapshot);
        return result;
      }),
    writeRestore: (update) =>
      transact('BEGIN IMMEDIATE', async () => {
        const { snapshot, result } = update(await readSnapshot(db));
        const staged = await stageRestore(openStage, snapshot);
        await clearDataset(db);
        await persistChanges(db, emptySnapshot(), staged);
        await checkSQLite(connection);
        return result;
      }),
  };

  return {
    repository,
    session: createCommandSession(repository),
    close() {
      closing ??= tail.then(releaseConnection);
      return closing;
    },
  };
}
