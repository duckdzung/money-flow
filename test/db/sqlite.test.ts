import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  accountIcon,
  createBackup,
  emptySnapshot,
  type CommandContext,
} from '@flow/core';
import { afterEach, describe, expect, it } from 'vitest';
import { type SQLiteConnection } from '../../packages/database/src/connection';
import { migrate } from '../../packages/database/src/migrations';
import { initialSql } from '../../packages/database/src/migrations/001-initial';
import { openSQLiteRepository } from '../../packages/database/src/repository';

const TODAY = '2024-02-29';
const NOW = '2024-02-29T12:00:00.000Z';
const newId = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const cleanup: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const release of cleanup.splice(0).reverse()) await release();
});

function openNode(path = ':memory:') {
  const raw = new DatabaseSync(path, { enableForeignKeyConstraints: false });
  let closed = false;
  const connection: SQLiteConnection = {
    async exec(sql) {
      raw.exec(sql);
    },
    async run(sql, params) {
      raw.prepare(sql).run(...params);
    },
    async all(sql, params = []) {
      return raw
        .prepare(sql)
        .all(...params)
        .map((row) => Object.values(row));
    },
    async isInTransaction() {
      if (typeof raw.isTransaction === 'boolean') return raw.isTransaction;
      // Older Node 22.x lacks the property; BEGIN cannot change an active transaction.
      try {
        raw.exec('BEGIN');
      } catch (error) {
        if (
          error instanceof Error &&
          /within a transaction/.test(error.message)
        )
          return true;
        throw error;
      }
      raw.exec('ROLLBACK');
      return false;
    },
    async close() {
      if (!closed) raw.close();
      closed = true;
    },
  };
  cleanup.push(() => connection.close());
  return { raw, connection };
}

const openStage = async () => openNode().connection;

function latch() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

async function openTestApp(
  live = openNode(),
  stage: () => Promise<SQLiteConnection> = openStage,
) {
  const app = await openSQLiteRepository(live.connection, stage);
  let nextId = 1;
  const context: CommandContext = {
    today: TODAY,
    now: NOW,
    newId: () => newId(nextId++),
  };
  await app.session.submit(
    {
      type: 'onboard',
      account: {
        name: "O'Brien's",
        openedOn: '2024-01-01',
        openingBalance: 1000,
      },
      categories: [{ name: 'Food', kind: 'expense' }],
      settings: { language: 'en', sample: null },
    },
    context,
  );
  const entry = {
    accountId: newId(1),
    categoryId: newId(2),
    amount: 31,
    kind: 'expense' as const,
    occurredOn: TODAY,
    name: "'); DROP TABLE transactions; --",
  };
  return { ...app, context, entry, raw: live.raw };
}

describe('Flow SQLite migrations', () => {
  it('migrates an empty database and reopens without changing schema or data', async () => {
    const { raw, connection } = openNode();
    await migrate(connection);
    expect(raw.prepare('PRAGMA user_version').get()).toEqual({
      user_version: 2,
    });
    expect(raw.prepare('PRAGMA foreign_keys').get()).toEqual({
      foreign_keys: 1,
    });
    expect(
      raw
        .prepare("SELECT name FROM sqlite_schema WHERE name = 'ledger_entries'")
        .get(),
    ).toEqual({ name: 'ledger_entries' });
    await migrate(connection);
    expect(raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('upgrades populated version 1 using production DDL and keeps FKs enabled', async () => {
    const { raw, connection } = openNode();
    raw.exec(initialSql);
    raw.exec('PRAGMA user_version = 1');
    raw
      .prepare('INSERT INTO accounts VALUES (?, ?, ?, ?, NULL, ?, ?)')
      .run(newId(1), 'Older account', -200, TODAY, NOW, NOW);
    const app = await openSQLiteRepository(connection, openStage);
    expect((await app.repository.read()).accounts).toMatchObject([
      { name: 'Older account', openingBalance: -200 },
    ]);
    expect(
      raw.prepare('SELECT source, delta FROM ledger_entries').get(),
    ).toEqual({ source: 'opening', delta: -200 });
    expect(raw.prepare('PRAGMA user_version').get()).toEqual({
      user_version: 2,
    });
    expect(() =>
      raw
        .prepare(
          "INSERT INTO balance_adjustments VALUES ('x', 'missing', 1, ?, '', ?)",
        )
        .run(TODAY, NOW),
    ).toThrow(/foreign key/i);
    await app.close();
  });

  it('rolls back DDL and preserves existing data on an upgrade failure', async () => {
    const { raw, connection } = openNode();
    raw.exec(initialSql);
    raw.exec(
      "PRAGMA user_version = 1; INSERT INTO settings VALUES ('language', '\"vi\"'); CREATE INDEX tx_by_category_date ON transactions(amount)",
    );
    await expect(migrate(connection)).rejects.toThrow();
    expect(raw.prepare('PRAGMA user_version').get()).toEqual({
      user_version: 1,
    });
    expect(
      raw
        .prepare("SELECT name FROM sqlite_schema WHERE name = 'tx_by_date'")
        .get(),
    ).toBeUndefined();
    expect(raw.prepare('SELECT value_json FROM settings').get()).toEqual({
      value_json: '"vi"',
    });
  });

  it('rejects unknown version, unversioned non-empty, and an incomplete known schema without resetting it', async () => {
    const { raw, connection } = openNode();
    raw.exec(
      'CREATE TABLE preserved(n); INSERT INTO preserved VALUES (41); PRAGMA user_version = 9',
    );
    await expect(migrate(connection)).rejects.toThrow(/unsupported/i);
    raw.exec('PRAGMA user_version = 0');
    await expect(migrate(connection)).rejects.toThrow(/unversioned/i);
    raw.exec('PRAGMA user_version = 2');
    await expect(migrate(connection)).rejects.toThrow(/incomplete/i);
    expect(raw.prepare('SELECT n FROM preserved').get()).toEqual({ n: 41 });
  });
});

describe('Flow SQLite repository', () => {
  it('runs a current-snapshot callback once, serializes writes, and rolls back a failure after a prior SQL update', async () => {
    const app = await openTestApp();
    const baseline = await app.repository.read();
    app.raw.exec(`
      CREATE TEMP TRIGGER fail_after_account BEFORE INSERT ON settings
      WHEN NEW.key = 'failure' AND (SELECT name FROM accounts LIMIT 1) = 'Updated'
      BEGIN SELECT RAISE(ABORT, 'simulated mid-write'); END;
    `);
    let calls = 0;
    await expect(
      app.repository.write((snapshot) => {
        calls++;
        snapshot.accounts[0].name = 'Updated';
        snapshot.settings.failure = 'not exposed';
        return { snapshot, result: 'unused' };
      }),
    ).rejects.toThrow(/^Flow SQLite query failed$/);
    expect(calls).toBe(1);
    expect(await app.repository.read()).toEqual(baseline);

    const first = app.repository.write((snapshot) => {
      snapshot.accounts[0].openingBalance += 200;
      return { snapshot, result: snapshot.accounts[0].openingBalance };
    });
    const second = app.repository.write((snapshot) => {
      snapshot.accounts[0].openingBalance += 400;
      return { snapshot, result: snapshot.accounts[0].openingBalance };
    });
    expect(await Promise.all([first, second])).toEqual([1200, 1600]);
    expect((await app.repository.read()).accounts[0].openingBalance).toBe(1600);
    await app.close();
  });

  it('rolls back real COMMIT failure and keeps waiting reads out of the write transaction', async () => {
    const handle = openNode();
    const originalRun = handle.connection.run;
    const entered = latch();
    const resume = latch();
    handle.connection.run = async (sql, params) => {
      await originalRun(sql, params);
      if (params.includes('interrupted')) {
        entered.release();
        await resume.promise;
      }
    };
    const app = await openTestApp(handle);
    const baseline = await app.repository.read();
    handle.raw.exec(`
      CREATE TABLE commit_parent(id INTEGER PRIMARY KEY);
      CREATE TABLE commit_child(id INTEGER REFERENCES commit_parent(id) DEFERRABLE INITIALLY DEFERRED);
      CREATE TRIGGER fail_at_commit AFTER INSERT ON settings WHEN NEW.key = 'interrupted'
      BEGIN INSERT INTO commit_child VALUES (1); END;
    `);
    const write = app.repository.write((snapshot) => {
      snapshot.accounts[0].name = 'uncommitted';
      snapshot.settings.interrupted = true;
      return { snapshot, result: null };
    });
    const rejected = expect(write).rejects.toThrow(/foreign key/i);
    await entered.promise;
    try {
      expect(handle.raw.prepare('SELECT name FROM accounts').get()).toEqual({
        name: 'uncommitted',
      });
      let finished = false;
      const read = app.repository.read().then((snapshot) => {
        finished = true;
        return snapshot;
      });
      await Promise.resolve();
      expect(finished).toBe(false);
      resume.release();
      await rejected;
      expect(await read).toEqual(baseline);
      expect(handle.raw.prepare('SELECT id FROM commit_child').all()).toEqual(
        [],
      );
    } finally {
      resume.release();
    }
    await app.close();
  });

  it('remains usable if SQLite has already rolled back the failed transaction', async () => {
    const app = await openTestApp();
    const baseline = await app.repository.read();
    app.raw.exec(`
      CREATE TEMP TRIGGER auto_rollback BEFORE INSERT ON settings WHEN NEW.key = 'failure'
      BEGIN SELECT RAISE(ROLLBACK, 'simulated automatic rollback'); END;
    `);
    await expect(
      app.repository.write((snapshot) => {
        snapshot.accounts[0].name = 'uncommitted';
        snapshot.settings.failure = true;
        return { snapshot, result: null };
      }),
    ).rejects.toThrow(/^Flow SQLite query failed$/);
    expect(await app.repository.read()).toEqual(baseline);
    await app.session.submit(
      { type: 'settings.update', settings: { language: 'vi' } },
      app.context,
    );
    expect((await app.repository.read()).settings.language).toBe('vi');
    await app.close();
  });

  it('persists parameterized data, child references, budgets and recurrence tombstones/undo across restarts', async () => {
    const path = await mkdtemp(
      join(process.env.TMPDIR ?? '/tmp', 'flow-sqlite-'),
    );
    cleanup.push(() => rm(path, { recursive: true, force: true }));
    const file = join(path, 'app.sqlite');
    const live = openNode(file);
    const app = await openTestApp(live);
    await app.session.submit(
      {
        type: 'account.edit',
        id: app.entry.accountId,
        changes: { icon: 'wallet' },
      },
      app.context,
    );
    await app.session.submit(
      {
        type: 'category.create',
        category: {
          kind: 'expense',
          parentId: app.entry.categoryId,
          name: 'Fruit',
        },
      },
      app.context,
    );
    await app.session.submit(
      {
        type: 'budget.set',
        categoryId: app.entry.categoryId,
        limitAmount: 150,
      },
      app.context,
    );
    await app.session.submit(
      { type: 'account.adjust', id: app.entry.accountId, target: 1200 },
      app.context,
    );
    await app.session.submit(
      {
        type: 'recurring.create',
        rule: {
          ...app.entry,
          categoryId: newId(3),
          anchorDay: 31,
          startsOn: TODAY,
        },
      },
      app.context,
    );
    await app.session.submit({ type: 'recurring.catchUp' }, app.context);
    const posted = (await app.repository.read()).transactions[0];
    expect(posted.name).toBe(app.entry.name);
    app.raw.exec('BEGIN');
    try {
      app.raw.prepare('DELETE FROM transactions WHERE id = ?').run(posted.id);
      expect(
        app.raw
          .prepare('SELECT status, transaction_id FROM recurring_occurrences')
          .get(),
      ).toEqual({
        status: 'posted',
        transaction_id: null,
      });
    } finally {
      app.raw.exec('ROLLBACK');
    }
    const removed = await app.session.submit(
      {
        type: 'transaction.delete',
        id: posted.id,
        expectedRevision: posted.revision,
      },
      app.context,
    );
    expect((await app.repository.read()).recurringOccurrences).toMatchObject([
      { status: 'posted', transactionId: null },
    ]);
    if (!removed.undo) throw new Error('Expected delete undo');
    await app.session.submit(
      { type: 'transaction.undo', token: removed.undo },
      app.context,
    );
    expect((await app.repository.read()).recurringOccurrences).toMatchObject([
      { status: 'posted', transactionId: posted.id },
    ]);
    const revision = (await app.repository.read()).transactions[0].revision;
    await app.session.submit(
      { type: 'transaction.delete', id: posted.id, expectedRevision: revision },
      app.context,
    );
    const baseline = await app.repository.read();
    const restored = {
      ...baseline,
      settings: { ...baseline.settings, restored: ['sample', null] },
    };
    await app.session.restore(createBackup(restored), TODAY);
    expect(await app.repository.read()).toEqual(restored);
    await app.close();

    const reopened = openNode(file);
    const restarted = await openSQLiteRepository(
      reopened.connection,
      openStage,
    );
    const persisted = await restarted.repository.read();
    expect(persisted).toEqual(restored);
    expect(accountIcon(persisted.settings, app.entry.accountId)).toBe('wallet');
    expect(baseline.settings.sample).toBeNull();
    expect(
      reopened.raw.prepare('SELECT kind FROM budget_versions').get(),
    ).toEqual({ kind: 'expense' });
    expect(reopened.raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    await restarted.session.submit({ type: 'recurring.catchUp' }, app.context);
    expect(await restarted.repository.read()).toEqual(restored);
    await restarted.close();
  });

  it('rejects strict-invalid backups without staging, then stages and rolls back an actual failed replacement', async () => {
    let stageCount = 0;
    let stageClosed = false;
    const app = await openTestApp(openNode(), async () => {
      stageCount++;
      const stage = await openStage();
      return {
        ...stage,
        async close() {
          await stage.close();
          stageClosed = true;
        },
      };
    });
    const id = newId(20);
    await app.session.submit(
      { type: 'transaction.create', entry: app.entry, id },
      app.context,
    );
    const removed = await app.session.submit(
      { type: 'transaction.delete', id, expectedRevision: 1 },
      app.context,
    );
    if (!removed.undo) throw new Error('Expected delete undo');
    const generation = app.session.getGeneration();
    const baseline = await app.repository.read();
    const invalid = emptySnapshot();
    invalid.transactions.push({
      ...app.entry,
      id: newId(50),
      name: '',
      note: '',
      createdAt: NOW,
      updatedAt: NOW,
      revision: 1,
    });
    await expect(
      app.session.restore(createBackup(invalid), TODAY),
    ).rejects.toMatchObject({ code: 'not-found', field: 'accountId' });
    expect(stageCount).toBe(0);

    app.raw.exec(`
      CREATE TEMP TRIGGER fail_live_replacement BEFORE INSERT ON settings
      WHEN NEW.key = 'replacement' AND (SELECT name FROM accounts LIMIT 1) = 'Imported'
      BEGIN SELECT RAISE(ABORT, 'simulated live replacement failure'); END;
    `);
    const candidate = createBackup({
      ...baseline,
      accounts: baseline.accounts.map((row) => ({ ...row, name: 'Imported' })),
      settings: { ...baseline.settings, replacement: true },
    });
    await expect(app.session.restore(candidate, TODAY)).rejects.toThrow(
      /^Flow SQLite query failed$/,
    );
    expect(stageCount).toBe(1);
    expect(stageClosed).toBe(true);
    expect(app.session.getGeneration()).toBe(generation);
    expect(await app.repository.read()).toEqual(baseline);
    await app.session.submit(
      { type: 'transaction.undo', token: removed.undo },
      app.context,
    );
    expect((await app.repository.read()).transactions).toMatchObject([{ id }]);
    await app.close();
  });

  it('leaves live rows intact when SQLite staging rejects the validated candidate', async () => {
    const live = openNode();
    let stageClosed = false;
    let stageRejected = false;
    let touchedLiveRows = false;
    const app = await openTestApp(live, async () => {
      const { raw, connection } = openNode();
      await migrate(connection);
      raw.function('test_detect_stage', () => Number((stageRejected = true)));
      raw.exec(`
        CREATE TEMP TRIGGER fail_stage BEFORE INSERT ON settings WHEN NEW.key = 'replacement'
        BEGIN SELECT test_detect_stage(); SELECT RAISE(ABORT, 'simulated staging failure'); END;
      `);
      return {
        ...connection,
        async close() {
          await connection.close();
          stageClosed = true;
        },
      };
    });
    live.raw.function('test_detect_live_delete', () =>
      Number((touchedLiveRows = true)),
    );
    live.raw.exec(`
      CREATE TEMP TRIGGER detect_live_delete BEFORE DELETE ON accounts
      BEGIN SELECT test_detect_live_delete(); END;
    `);
    const baseline = await app.repository.read();
    const generation = app.session.getGeneration();
    await expect(
      app.session.restore(
        createBackup({
          ...baseline,
          settings: { ...baseline.settings, replacement: true },
        }),
        TODAY,
      ),
    ).rejects.toThrow(/^Flow SQLite query failed$/);
    expect(stageClosed).toBe(true);
    expect(stageRejected).toBe(true);
    expect(touchedLiveRows).toBe(false);
    expect(app.session.getGeneration()).toBe(generation);
    expect(await app.repository.read()).toEqual(baseline);
    await app.close();
  });

  it('rejects an in-flight pre-restore edit even when the imported ID and revision match', async () => {
    const entered = latch();
    const resume = latch();
    const app = await openTestApp(openNode(), async () => {
      const stage = await openStage();
      return {
        ...stage,
        async close() {
          await stage.close();
          entered.release();
          await resume.promise;
        },
      };
    });
    const id = newId(20);
    await app.session.submit(
      { type: 'transaction.create', entry: app.entry, id },
      app.context,
    );
    const generation = app.session.getGeneration();
    const baseline = await app.repository.read();
    const restore = app.session.restore(
      createBackup({
        ...baseline,
        transactions: baseline.transactions.map((row) => ({
          ...row,
          amount: 44,
        })),
      }),
      TODAY,
    );
    await entered.promise;
    try {
      const stale = app.session.submit(
        {
          type: 'transaction.edit',
          id,
          expectedRevision: baseline.transactions[0].revision,
          entry: { ...app.entry, amount: 50 },
        },
        app.context,
        generation,
      );
      const rejected = expect(stale).rejects.toMatchObject({
        code: 'conflict',
        field: 'datasetGeneration',
      });
      resume.release();
      await restore;
      await rejected;
      expect(app.session.getGeneration()).not.toBe(generation);
      expect((await app.repository.read()).transactions).toMatchObject([
        { id, amount: 44, revision: baseline.transactions[0].revision },
      ]);
    } finally {
      resume.release();
    }
    await app.close();
  });
});
