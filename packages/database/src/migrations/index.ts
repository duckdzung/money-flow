import { inTransaction, type SQLiteConnection } from '../connection';
import { initialSql } from './001-initial';
import { querySupportSql } from './002-query-support';

const migrations = [initialSql, querySupportSql] as const;
const expectedSchema = {
  table: [
    'accounts',
    'categories',
    'transactions',
    'balance_adjustments',
    'budget_versions',
    'recurring_rules',
    'recurring_occurrences',
    'settings',
  ],
  trigger: [
    'category_parent_insert',
    'category_structure_immutable',
    'budget_parent_insert',
    'budget_parent_update',
  ],
  index: [
    'tx_by_date',
    'tx_by_account_date',
    'tx_by_category_date',
    'adjustment_by_account_date',
    'category_by_parent',
    'recurrence_due',
  ],
  view: ['ledger_entries'],
};

export async function checkSQLite(db: SQLiteConnection) {
  const rows = await db.all('PRAGMA quick_check');
  if (rows.length !== 1 || rows[0][0] !== 'ok') {
    throw new Error('Flow SQLite integrity check failed');
  }
  if ((await db.all('PRAGMA foreign_key_check')).length !== 0) {
    throw new Error('Flow SQLite foreign key check failed');
  }
}

export async function migrate(db: SQLiteConnection): Promise<void> {
  await db.exec(
    'PRAGMA foreign_keys = ON; PRAGMA synchronous = FULL; PRAGMA temp_store = MEMORY',
  );
  if ((await db.all('PRAGMA foreign_keys'))[0]?.[0] !== 1) {
    throw new Error('Flow SQLite requires foreign keys');
  }

  await inTransaction(db, 'BEGIN IMMEDIATE', async () => {
    const version = (await db.all('PRAGMA user_version'))[0]?.[0];
    if (
      typeof version !== 'number' ||
      !Number.isInteger(version) ||
      version < 0 ||
      version > migrations.length
    ) {
      throw new Error('Unsupported Flow SQLite schema version');
    }
    if (
      version === 0 &&
      (
        await db.all(
          "SELECT name FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' LIMIT 1",
        )
      ).length !== 0
    ) {
      throw new Error('Unversioned non-empty Flow SQLite database');
    }
    for (let i = version; i < migrations.length; i++) {
      await db.exec(migrations[i]);
    }
    const objects = new Set(
      (await db.all('SELECT type, name FROM sqlite_schema')).map(
        ([type, name]) => `${type}:${name}`,
      ),
    );
    if (
      Object.entries(expectedSchema).some(([type, names]) =>
        names.some((name) => !objects.has(`${type}:${name}`)),
      )
    ) {
      throw new Error('Incomplete Flow SQLite schema');
    }
    await checkSQLite(db);
    if (version !== migrations.length) {
      await db.exec(`PRAGMA user_version = ${migrations.length}`);
    }
  });
}
