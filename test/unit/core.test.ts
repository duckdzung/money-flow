import { describe, expect, it } from 'vitest';
import {
  accountBalance,
  accountIcon,
  applyCommand,
  balances,
  budgetStatus,
  checkedSum,
  createBackup,
  createCommandSession,
  DomainError,
  emptySnapshot,
  firstDueOn,
  hasFutureActuals,
  history,
  historyCalendar,
  monthlyReport,
  monthlyReview,
  recurrenceDate,
  validateBackup,
  validateSnapshot,
  type Command,
  type CommandContext,
  type EntryInput,
  type MutationCommand,
  type Snapshot,
  type SnapshotRepository,
} from '../../packages/core/src';

const JAN = '2024-01-31';
const FEB = '2024-02-20';
const MAR = '2024-03-31';

function harness(openingBalance = 120) {
  let sequence = 0;
  const context = (today: string): CommandContext => ({
    today,
    now: `${today}T05:00:00.000Z`,
    newId: () =>
      `10000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`,
  });
  let snapshot = emptySnapshot();
  const run = (command: MutationCommand, today: string = JAN) => {
    const result = applyCommand(snapshot, command, context(today));
    snapshot = result.snapshot;
    return result;
  };
  const setup = run({
    type: 'onboard',
    account: { name: 'Ví tiền mặt', openedOn: '2024-01-01', openingBalance },
    settings: { language: 'vi', theme: 'dark', privacy: { hideAmounts: true } },
    categories: [
      { name: 'Ăn uống', kind: 'expense' },
      { name: 'Lương', kind: 'income' },
      { name: 'Đi lại', kind: 'expense' },
    ],
  }).snapshot;
  const accountId = setup.accounts[0].id;
  const [food, salary, travel] = setup.categories.map(({ id }) => id);
  const fruit = run({
    type: 'category.create',
    category: { name: 'Trái cây', kind: 'expense', parentId: food },
  }).snapshot.categories.at(-1)!.id;
  const entry = (changes: Partial<EntryInput> = {}): EntryInput => ({
    accountId,
    categoryId: fruit,
    name: 'Đào tươi',
    note: 'Chợ sáng',
    amount: 50,
    kind: 'expense',
    occurredOn: JAN,
    ...changes,
  });
  return {
    context,
    run,
    accountId,
    food,
    fruit,
    salary,
    travel,
    entry,
    get snapshot() {
      return snapshot;
    },
  };
}

function commandHarness(app: ReturnType<typeof harness>) {
  let snapshot = app.snapshot;
  let fail = false;
  let beforeCommit: (() => Promise<void>) | undefined;
  const repository: SnapshotRepository = {
    read: async () => snapshot,
    async write(update) {
      const pending = update(snapshot);
      if (beforeCommit !== undefined) {
        const pause = beforeCommit;
        beforeCommit = undefined;
        await pause();
      }
      if (fail) {
        fail = false;
        throw new Error('disk full');
      }
      snapshot = pending.snapshot;
      return pending.result;
    },
  };
  const session = createCommandSession(repository);
  return {
    session,
    submit: (command: Command, today = JAN) =>
      session.submit(command, app.context(today)),
    restore: (candidate: unknown, today = JAN) =>
      session.restore(candidate, today),
    failNextCommit: () => {
      fail = true;
    },
    pauseNextCommit() {
      let release!: () => void;
      let reached!: () => void;
      const waiting = new Promise<void>((resolve) => {
        reached = resolve;
      });
      const paused = new Promise<void>((resolve) => {
        release = resolve;
      });
      beforeCommit = () => {
        reached();
        return paused;
      };
      return { waiting, release };
    },
    get snapshot() {
      return snapshot;
    },
  };
}

describe('civil calendar and exact integer arithmetic', () => {
  it('supports leap days without timezone math or recurrence drift', () => {
    expect(recurrenceDate('2024-02', 31)).toBe('2024-02-29');
    expect(recurrenceDate('2100-02', 31)).toBe('2100-02-28');
    expect(recurrenceDate('2000-02', 31)).toBe('2000-02-29');
    expect(firstDueOn('2024-02-29', 28)).toBe('2024-03-28');
    expect(firstDueOn('2024-02-29', 31)).toBe('2024-02-29');
    expect(() => firstDueOn('2023-02-29', 31)).toThrow(DomainError);
    expect(() => recurrenceDate('2024-01', 32)).toThrow(DomainError);
  });

  it('uses exact arithmetic, checks safe-range output, and rejects unsafe values', () => {
    const max = Number.MAX_SAFE_INTEGER;
    expect(checkedSum([max, 1, -1])).toBe(max);
    expect(() => checkedSum([max, 1])).toThrow(/overflow/);
    expect(() => checkedSum([NaN])).toThrow(/invalid/);
    expect(() => checkedSum([0.1])).toThrow(/invalid/);
  });
});

describe('account icons', () => {
  it('stores icons for onboarding and account creation only in settings', () => {
    const app = harness();
    const { snapshot } = applyCommand(
      emptySnapshot(),
      {
        type: 'onboard',
        account: {
          name: 'Cash',
          openedOn: JAN,
          openingBalance: 120,
          icon: 'wallet',
        },
        settings: { theme: 'dark' },
      },
      app.context(JAN),
    );
    const [account] = snapshot.accounts;
    expect(account).not.toHaveProperty('icon');
    expect(snapshot.settings).toEqual({
      onboarded: true,
      theme: 'dark',
      [`accountIcon:${account.id}`]: 'wallet',
    });
    expect(accountBalance(snapshot, account.id, JAN)).toBe(120);

    const created = app.run({
      type: 'account.create',
      account: {
        name: 'Savings',
        openedOn: JAN,
        openingBalance: 20,
        icon: 'piggy-bank',
      },
    }).snapshot;
    const savings = created.accounts.at(-1)!;
    expect(savings).not.toHaveProperty('icon');
    expect(accountIcon(created.settings, savings.id)).toBe('piggy-bank');
    expect(accountIcon(created.settings, app.accountId)).toBeUndefined();
  });

  it('updates icons independently and preserves them on omitted or failed edits', async () => {
    const app = harness();
    const live = commandHarness(app);
    await live.submit({
      type: 'account.create',
      account: { name: 'Savings', openedOn: JAN, openingBalance: 0 },
    });
    const savingsId = live.snapshot.accounts.at(-1)!.id;
    await Promise.all([
      live.submit({
        type: 'account.edit',
        id: savingsId,
        changes: { icon: 'piggy-bank' },
      }),
      live.submit({
        type: 'account.edit',
        id: app.accountId,
        changes: { icon: 'wallet' },
      }),
    ]);
    await live.submit({
      type: 'account.edit',
      id: savingsId,
      changes: { name: 'Emergency fund' },
    });
    expect(accountIcon(live.snapshot.settings, savingsId)).toBe('piggy-bank');
    expect(accountIcon(live.snapshot.settings, app.accountId)).toBe('wallet');
    expect(live.snapshot.settings.theme).toBe('dark');
    expect(accountBalance(live.snapshot, app.accountId, JAN)).toBe(120);

    const committed = live.snapshot;
    live.failNextCommit();
    await expect(
      live.submit({
        type: 'account.edit',
        id: savingsId,
        changes: { name: 'Cash', icon: 'coins' },
      }),
    ).rejects.toThrow('disk full');
    expect(live.snapshot).toBe(committed);
    expect(accountIcon(live.snapshot.settings, savingsId)).toBe('piggy-bank');
  });
});

describe('serialized command session', () => {
  it('rejects older and double-used delete capabilities even when the same ID is absent again', async () => {
    const app = harness();
    const { id } = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    const live = commandHarness(app);
    const a = (
      await live.submit({ type: 'transaction.delete', id, expectedRevision: 1 })
    ).undo!;
    await live.submit({ type: 'transaction.undo', token: a });
    const edit = (
      await live.submit({
        type: 'transaction.edit',
        id,
        expectedRevision: 2,
        entry: app.entry({ amount: 60 }),
      })
    ).undo!;
    const b = (
      await live.submit({ type: 'transaction.delete', id, expectedRevision: 3 })
    ).undo!;
    await expect(
      live.submit({ type: 'transaction.undo', token: a }),
    ).rejects.toThrow(/undoToken/);
    await expect(
      live.submit({ type: 'transaction.undo', token: edit }),
    ).rejects.toThrow(/undoToken/);
    const first = live.submit({ type: 'transaction.undo', token: b });
    const duplicate = expect(
      live.submit({ type: 'transaction.undo', token: b }),
    ).rejects.toThrow(/undoToken/);
    await first;
    await duplicate;
    expect(live.snapshot.transactions[0]).toMatchObject({
      id,
      amount: 60,
      revision: 4,
    });
  });

  it('preserves capabilities and generation on failed mutation, undo or restore commits', async () => {
    const app = harness();
    const { id } = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    const live = commandHarness(app);
    const token = (
      await live.submit({
        type: 'transaction.edit',
        id,
        expectedRevision: 1,
        entry: app.entry({ amount: 60 }),
      })
    ).undo!;
    const generation = live.session.getGeneration();
    live.failNextCommit();
    await expect(
      live.submit({ type: 'transaction.delete', id, expectedRevision: 2 }),
    ).rejects.toThrow('disk full');
    live.failNextCommit();
    await expect(live.restore(createBackup(app.snapshot))).rejects.toThrow(
      'disk full',
    );
    expect(live.session.getGeneration()).toBe(generation);
    live.failNextCommit();
    await expect(
      live.submit({ type: 'transaction.undo', token }),
    ).rejects.toThrow('disk full');
    expect(live.snapshot.transactions[0]).toMatchObject({
      id,
      amount: 60,
      revision: 2,
    });
    await live.submit({ type: 'transaction.undo', token });
    expect(live.snapshot.transactions[0]).toMatchObject({
      id,
      amount: 50,
      revision: 3,
    });
  });

  it('lets a queued mutation proceed against the old dataset when the preceding restore rolls back', async () => {
    const app = harness();
    const { id } = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    const live = commandHarness(app);
    const pause = live.pauseNextCommit();
    live.failNextCommit();
    const restoration = expect(
      live.restore(createBackup(emptySnapshot())),
    ).rejects.toThrow('disk full');
    await pause.waiting;
    const edit = live.submit({
      type: 'transaction.edit',
      id,
      expectedRevision: 1,
      entry: app.entry({ amount: 70 }),
    });
    pause.release();
    await restoration;
    await edit;
    expect(live.snapshot.transactions[0]).toMatchObject({
      id,
      amount: 70,
      revision: 2,
    });
  });

  it.each(['edit', 'delete'] as const)(
    'invalidates the %s capability after a successful restore',
    async (kind) => {
      const app = harness();
      const { id } = app.run({ type: 'transaction.create', entry: app.entry() })
        .snapshot.transactions[0];
      const live = commandHarness(app);
      const command: Command =
        kind === 'edit'
          ? {
              type: 'transaction.edit',
              id,
              expectedRevision: 1,
              entry: app.entry({ amount: 60 }),
            }
          : { type: 'transaction.delete', id, expectedRevision: 1 };
      const token = (await live.submit(command)).undo!;
      const old = live.session.getGeneration();
      await live.restore(createBackup(live.snapshot));
      expect(live.session.getGeneration()).not.toBe(old);
      await expect(
        live.submit({ type: 'transaction.undo', token }),
      ).rejects.toThrow(/undoToken/);
    },
  );

  it('rejects queued pre-restore commands and stale views even when imported IDs and revisions match', async () => {
    const app = harness();
    const original = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    const live = commandHarness(app);
    const old = live.session.getGeneration();
    const replacement: Snapshot = {
      ...app.snapshot,
      transactions: [{ ...original, amount: 91 }],
    };
    const pause = live.pauseNextCommit();
    const restoring = live.restore(createBackup(replacement));
    await pause.waiting;
    expect(live.session.getGeneration()).toBe(old);
    const edit: Command = {
      type: 'transaction.edit',
      id: original.id,
      expectedRevision: original.revision,
      entry: app.entry({ amount: 65 }),
    };
    const deletion: Command = {
      type: 'transaction.delete',
      id: original.id,
      expectedRevision: original.revision,
    };
    const queued = [edit, deletion].map((command) =>
      expect(live.submit(command)).rejects.toThrow(/datasetGeneration/),
    );
    pause.release();
    await restoring;
    await Promise.all(queued);
    await expect(
      live.session.submit(edit, app.context(JAN), old),
    ).rejects.toThrow(/datasetGeneration/);
    expect(live.snapshot.transactions[0]).toMatchObject({
      id: original.id,
      amount: 91,
      revision: 1,
    });
    await live.submit(edit);
    expect(live.snapshot.transactions[0]).toMatchObject({
      amount: 65,
      revision: 2,
    });
  });

  it('does not consume a new UUID or write a duplicate when a logical create is retried', async () => {
    const app = harness();
    const live = commandHarness(app);
    const id = app.context(JAN).newId();
    const command = {
      type: 'transaction.create',
      id,
      entry: app.entry(),
    } as const;
    const context = {
      ...app.context(JAN),
      newId: () => {
        throw new Error('unexpected ID allocation');
      },
    };
    await live.session.submit(command, context);
    await expect(live.session.submit(command, context)).rejects.toThrow(
      /conflict: transactionId/,
    );
    expect(live.snapshot.transactions).toMatchObject([
      { id, amount: 50, revision: 1 },
    ]);
  });
});

describe('local clock regression', () => {
  it.each(['delete', 'edit'] as const)(
    'undoes a %s after a clock rollback using only the original row and its admitted date',
    async (kind) => {
      const app = harness();
      const entry = app.entry({ occurredOn: FEB });
      const [original] = app.run({ type: 'transaction.create', entry }, FEB)
        .snapshot.transactions;
      const { id, revision } = original;
      const live = commandHarness(app);
      const { undo } = await live.submit(
        kind === 'delete'
          ? { type: 'transaction.delete', id, expectedRevision: revision }
          : {
              type: 'transaction.edit',
              id,
              expectedRevision: revision,
              entry: app.entry(),
            },
        JAN,
      );
      const changed = live.snapshot;
      expect(changed.transactions.map(({ occurredOn }) => occurredOn)).toEqual(
        kind === 'delete' ? [] : [JAN],
      );
      const ordinaryReversal: Command =
        kind === 'delete'
          ? { type: 'transaction.create', id, entry }
          : {
              type: 'transaction.edit',
              id,
              expectedRevision: revision + 1,
              entry,
            };
      await expect(live.submit(ordinaryReversal, JAN)).rejects.toThrow(
        /invalid: occurredOn/,
      );
      expect(live.snapshot).toBe(changed);

      await live.submit({ type: 'transaction.undo', token: undo! }, JAN);
      const restored = live.snapshot;
      expect(restored.transactions).toMatchObject([
        {
          ...original,
          revision: kind === 'delete' ? 2 : 3,
          updatedAt: app.context(JAN).now,
        },
      ]);
      await expect(live.restore(createBackup(restored), JAN)).rejects.toThrow(
        /invalid: occurredOn/,
      );
      expect(live.snapshot).toBe(restored);
    },
  );

  it('retains accepted dates and supports launch catch-up and unrelated edits without admitting new future dates', async () => {
    const app = harness();
    app.run(
      {
        type: 'recurring.create',
        rule: { ...app.entry(), startsOn: FEB, anchorDay: 20 },
      },
      FEB,
    );
    app.run({ type: 'recurring.catchUp' }, FEB);
    app.run(
      { type: 'budget.set', categoryId: app.food, limitAmount: 200 },
      FEB,
    );
    app.run({ type: 'account.adjust', id: app.accountId, target: 40 }, FEB);
    const futureAccount = app
      .run(
        {
          type: 'account.create',
          account: { name: 'Later', openingBalance: 200, openedOn: FEB },
        },
        FEB,
      )
      .snapshot.accounts.at(-1)!;
    const live = commandHarness(app);
    const before = live.snapshot;
    const accepted = before.transactions[0];
    expect(hasFutureActuals(before, JAN)).toBe(true);
    expect(hasFutureActuals(before, FEB)).toBe(false);
    await live.submit({ type: 'recurring.catchUp' });
    await live.submit({
      type: 'settings.update',
      settings: { theme: 'light' },
    });
    await live.submit({
      type: 'account.edit',
      id: futureAccount.id,
      changes: { name: 'Renamed' },
    });
    const { undo } = await live.submit({
      type: 'transaction.edit',
      id: accepted.id,
      expectedRevision: 1,
      entry: app.entry({ occurredOn: FEB, name: 'Accepted date' }),
    });
    expect(live.snapshot).toMatchObject({
      transactions: [
        { id: accepted.id, occurredOn: FEB, name: 'Accepted date' },
      ],
      adjustments: before.adjustments,
      recurringOccurrences: before.recurringOccurrences,
      recurringRules: before.recurringRules,
      budgetVersions: before.budgetVersions,
      accounts: [
        { id: app.accountId },
        { id: futureAccount.id, openedOn: FEB, name: 'Renamed' },
      ],
    });
    await expect(
      live.submit({
        type: 'transaction.create',
        entry: app.entry({ occurredOn: FEB }),
      }),
    ).rejects.toThrow(/occurredOn/);
    await expect(
      live.submit({
        type: 'transaction.edit',
        id: accepted.id,
        expectedRevision: 2,
        entry: app.entry({ occurredOn: '2024-02-19' }),
      }),
    ).rejects.toThrow(/occurredOn/);
    await expect(
      live.submit({
        type: 'account.create',
        account: { name: 'New future', openedOn: FEB, openingBalance: 0 },
      }),
    ).rejects.toThrow(/openedOn/);
    await expect(live.restore(createBackup(before))).rejects.toThrow(
      /openedOn/,
    );
    await live.submit({ type: 'transaction.undo', token: undo! });
    expect(live.snapshot.transactions[0]).toMatchObject({
      id: accepted.id,
      occurredOn: FEB,
      name: accepted.name,
      revision: 3,
    });
  });
});

describe('accounts and ledger', () => {
  it('carries balances and separates period funding, activity, and fixed target deltas', () => {
    const app = harness();
    app.run({ type: 'transaction.create', entry: app.entry() });
    app.run({ type: 'account.adjust', id: app.accountId, target: 85 }, FEB);
    expect(app.snapshot.adjustments[0].delta).toBe(15);
    app.run({ type: 'account.adjust', id: app.accountId, target: 85 }, FEB);
    expect(app.snapshot.adjustments).toHaveLength(1);
    const newAccount = app
      .run(
        {
          type: 'account.create',
          account: {
            name: 'Card',
            openedOn: '2024-02-01',
            openingBalance: 200,
          },
        },
        FEB,
      )
      .snapshot.accounts.at(-1)!;
    app.run(
      {
        type: 'transaction.create',
        entry: app.entry({
          accountId: newAccount.id,
          categoryId: app.salary,
          kind: 'income',
          amount: 20,
          occurredOn: FEB,
        }),
      },
      FEB,
    );
    expect(monthlyReport(app.snapshot, '2024-01', FEB)).toMatchObject({
      openingBalance: 0,
      openingFunding: 120,
      expense: 50,
      income: 0,
      adjustments: 0,
      closingBalance: 70,
    });
    expect(monthlyReport(app.snapshot, '2024-02', FEB)).toMatchObject({
      openingBalance: 70,
      openingFunding: 200,
      expense: 0,
      income: 20,
      adjustments: 15,
      closingBalance: 305,
    });
    expect(
      monthlyReport(app.snapshot, '2024-02', FEB, app.accountId),
    ).toMatchObject({ closingBalance: 85 });
    expect(balances(app.snapshot, JAN).total).toBe(70);
    expect(monthlyReview(app.snapshot, '2024-03', FEB)).toEqual({
      status: 'future',
      month: '2024-03',
    });
    const old = app.snapshot.transactions[0];
    app.run(
      {
        type: 'transaction.edit',
        id: old.id,
        expectedRevision: old.revision,
        entry: app.entry({ amount: 60 }),
      },
      FEB,
    );
    expect(app.snapshot.adjustments[0].delta).toBe(15);
    expect(monthlyReport(app.snapshot, '2024-02', FEB)).toMatchObject({
      openingBalance: 60,
      closingBalance: 295,
    });
  });

  it('allows negative balance, blocks nonzero archive and requires reactivation to alter history', () => {
    const app = harness(0);
    const entry = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    expect(accountBalance(app.snapshot, app.accountId, JAN)).toBe(-50);
    expect(() =>
      app.run({ type: 'account.archive', id: app.accountId }),
    ).toThrow(/nonzero-balance/);
    app.run({ type: 'account.adjust', id: app.accountId, target: 0 }, FEB);
    app.run({ type: 'account.archive', id: app.accountId }, FEB);
    expect(balances(app.snapshot, JAN)).toMatchObject({
      total: -50,
      archivedBalance: -50,
      needsReactivation: true,
    });
    expect(() =>
      app.run(
        { type: 'transaction.delete', id: entry.id, expectedRevision: 1 },
        FEB,
      ),
    ).toThrow(/archived/);
    app.run({ type: 'account.reactivate', id: app.accountId }, FEB);
    app.run(
      { type: 'transaction.delete', id: entry.id, expectedRevision: 1 },
      FEB,
    );
    expect(accountBalance(app.snapshot, app.accountId, FEB)).toBe(50);
  });

  it('rejects invalid ledger references, future entries, impossible dates and overflow atomically', () => {
    const app = harness(Number.MAX_SAFE_INTEGER);
    const before = app.snapshot;
    for (const changes of [
      { kind: 'income' },
      { occurredOn: '2024-02-01' },
      { occurredOn: '2023-12-31' },
      { occurredOn: '2024-01-32' },
      { amount: 0 },
      { amount: 1.5 },
      { accountId: '10000000-0000-4000-8000-000000000999' },
    ] as Partial<EntryInput>[]) {
      expect(() =>
        app.run({ type: 'transaction.create', entry: app.entry(changes) }),
      ).toThrow(DomainError);
    }
    expect(() =>
      app.run({
        type: 'transaction.create',
        entry: app.entry({ kind: 'income', categoryId: app.salary, amount: 1 }),
      }),
    ).toThrow(/overflow/);
    expect(() =>
      app.run({ type: 'account.adjust', id: app.accountId, target: -1 }),
    ).toThrow(/overflow/);
    expect(app.snapshot).toBe(before);
    expect(before.transactions).toHaveLength(0);
    expect(before.adjustments).toHaveLength(0);
  });

  it('validates the proposed opening date against existing entries and restores balance after delete undo', async () => {
    const app = harness();
    const entry = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    expect(() =>
      app.run(
        {
          type: 'account.edit',
          id: app.accountId,
          changes: { openedOn: '2024-02-01' },
        },
        FEB,
      ),
    ).toThrow(/occurredOn/);
    const live = commandHarness(app);
    const deleted = await live.submit({
      type: 'transaction.delete',
      id: entry.id,
      expectedRevision: 1,
    });
    expect(accountBalance(live.snapshot, app.accountId, JAN)).toBe(120);
    await live.submit({ type: 'transaction.undo', token: deleted.undo! });
    expect(live.snapshot.transactions[0]).toMatchObject({
      id: entry.id,
      revision: 2,
    });
    expect(accountBalance(live.snapshot, app.accountId, JAN)).toBe(70);
  });

  it('undos only the matching revision and prevents a reassignment into an archived account', async () => {
    const app = harness();
    const target = app
      .run({
        type: 'account.create',
        account: { name: 'Card', openingBalance: 0, openedOn: '2024-01-01' },
      })
      .snapshot.accounts.at(-1)!;
    app.run({ type: 'account.archive', id: target.id });
    const original = app.run({
      type: 'transaction.create',
      entry: app.entry(),
    }).snapshot.transactions[0];
    expect(() =>
      app.run({
        type: 'transaction.edit',
        id: original.id,
        expectedRevision: original.revision,
        entry: app.entry({ accountId: target.id }),
      }),
    ).toThrow(/archived/);
    const live = commandHarness(app);
    const edit = await live.submit({
      type: 'transaction.edit',
      id: original.id,
      expectedRevision: original.revision,
      entry: app.entry({ amount: 60 }),
    });
    await live.submit({ type: 'transaction.undo', token: edit.undo! });
    expect(live.snapshot.transactions[0]).toMatchObject({
      id: original.id,
      amount: 50,
      revision: 3,
    });
    await expect(
      live.submit({ type: 'transaction.undo', token: edit.undo! }),
    ).rejects.toThrow(/undoToken/);
  });

  it('guards total portfolio balance and gross monthly flows independently of per-account net', () => {
    const max = Number.MAX_SAFE_INTEGER;
    const portfolio = harness(max);
    expect(() =>
      portfolio.run({
        type: 'account.create',
        account: { name: 'Overflow', openingBalance: 1, openedOn: JAN },
      }),
    ).toThrow(/overflow/);
    const turnover = harness(0);
    turnover.run({
      type: 'transaction.create',
      entry: turnover.entry({ amount: max }),
    });
    turnover.run({
      type: 'transaction.create',
      entry: turnover.entry({
        amount: max,
        categoryId: turnover.salary,
        kind: 'income',
      }),
    });
    expect(accountBalance(turnover.snapshot, turnover.accountId, JAN)).toBe(0);
    expect(() =>
      turnover.run({
        type: 'transaction.create',
        entry: turnover.entry({ amount: 1 }),
      }),
    ).toThrow(/overflow: expense/);
  });
});

describe('categories, history and budgets', () => {
  it('restores an archived prior category only through a valid edit undo', async () => {
    const app = harness();
    const { id } = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    app.run({ type: 'category.archive', id: app.food });
    const live = commandHarness(app);
    const { undo } = await live.submit({
      type: 'transaction.edit',
      id,
      expectedRevision: 1,
      entry: app.entry({ categoryId: app.travel, amount: 70 }),
    });
    await expect(
      live.submit({
        type: 'transaction.edit',
        id,
        expectedRevision: 2,
        entry: app.entry(),
      }),
    ).rejects.toThrow(/archived: categoryId/);
    await live.submit({ type: 'transaction.undo', token: undo! });
    expect(live.snapshot.transactions[0]).toMatchObject({
      id,
      categoryId: app.fruit,
      amount: 50,
      revision: 3,
    });
  });

  it('retains archived labels on history, allows unchanged category edits, and reassigns atomically', async () => {
    const app = harness();
    expect(() =>
      app.run({
        type: 'category.create',
        category: { name: 'Third level', kind: 'expense', parentId: app.fruit },
      }),
    ).toThrow(/parentId/);
    expect(() =>
      app.run({
        type: 'category.create',
        category: { name: 'Mixed', kind: 'income', parentId: app.food },
      }),
    ).toThrow(/parentId/);
    const tx = app.run({ type: 'transaction.create', entry: app.entry() })
      .snapshot.transactions[0];
    app.run({ type: 'category.archive', id: app.food });
    expect(
      app.snapshot.categories.find(({ id }) => id === app.fruit)?.archivedAt,
    ).not.toBeNull();
    expect(history(app.snapshot, { categoryId: app.food })).toHaveLength(1);
    expect(() =>
      app.run({ type: 'transaction.create', entry: app.entry() }),
    ).toThrow(/archived/);
    const live = commandHarness(app);
    const edit = await live.submit({
      type: 'transaction.edit',
      id: tx.id,
      expectedRevision: 1,
      entry: app.entry({ name: 'Đào chín' }),
    });
    expect(history(live.snapshot, { query: 'dao chin' })).toHaveLength(1);
    await expect(
      live.submit({
        type: 'category.reassign',
        fromId: app.fruit,
        toId: app.salary,
      }),
    ).rejects.toThrow(/toId/);
    await live.submit({
      type: 'category.reassign',
      fromId: app.fruit,
      toId: app.travel,
    });
    expect(live.snapshot.transactions[0]).toMatchObject({
      revision: 3,
      categoryId: app.travel,
    });
    await expect(
      live.submit({ type: 'transaction.undo', token: edit.undo! }),
    ).rejects.toThrow(/revision/);
  });

  it('combines accent-insensitive labels with exact numeric amount and civil period filters', () => {
    const app = harness();
    app.run({
      type: 'transaction.create',
      entry: app.entry({ amount: 1_500 }),
    });
    app.run(
      {
        type: 'transaction.create',
        entry: app.entry({ amount: 15_000, occurredOn: FEB }),
      },
      FEB,
    );
    expect(
      history(app.snapshot, { query: '  DAO TUOI ', month: '2024-01' }),
    ).toHaveLength(1);
    expect(history(app.snapshot, { query: 'cho sang' })).toHaveLength(2);
    expect(
      history(app.snapshot, { query: 'an uong', categoryId: app.food }),
    ).toHaveLength(2);
    expect(
      history(app.snapshot, { query: '1.500' }).map(({ amount }) => amount),
    ).toEqual([1500]);
    expect(
      history(app.snapshot, { query: '150', kind: 'expense' }),
    ).toHaveLength(0);
    expect(history(app.snapshot, { amount: 1500, from: FEB })).toHaveLength(0);
    expect(historyCalendar(app.snapshot, { categoryId: app.food })).toEqual([
      { date: FEB, income: 0, expense: 15000, transactionCount: 1 },
      { date: JAN, income: 0, expense: 1500, transactionCount: 1 },
    ]);
  });

  it('versions limits from the current month, counts children, and floors daily pace including today', () => {
    const app = harness();
    app.run({ type: 'budget.set', categoryId: app.food, limitAmount: 400 });
    expect(() =>
      app.run({ type: 'budget.set', categoryId: app.fruit, limitAmount: 1 }),
    ).toThrow(/categoryId/);
    app.run({ type: 'transaction.create', entry: app.entry() });
    app.run(
      {
        type: 'transaction.create',
        entry: app.entry({ occurredOn: FEB, amount: 101 }),
      },
      FEB,
    );
    expect(budgetStatus(app.snapshot, '2024-02', FEB)).toMatchObject({
      daysLeft: 10,
      budgets: [
        {
          categoryId: app.food,
          limitAmount: 400,
          spent: 101,
          remaining: 299,
          dailyPace: 29,
        },
        {
          categoryId: app.travel,
          limitAmount: null,
          remaining: null,
          dailyPace: null,
        },
      ],
    });
    app.run({ type: 'budget.set', categoryId: app.food, limitAmount: 90 }, FEB);
    app.run({ type: 'budget.set', categoryId: app.food, limitAmount: 80 }, FEB);
    expect(app.snapshot.budgetVersions).toHaveLength(2);
    expect(budgetStatus(app.snapshot, '2024-01', FEB)).toMatchObject({
      daysLeft: 0,
      budgets: [{ limitAmount: 400, spent: 50, dailyPace: null }, {}],
    });
    expect(budgetStatus(app.snapshot, '2024-02', FEB)).toMatchObject({
      budgets: [
        {
          limitAmount: 80,
          spent: 101,
          remaining: -21,
          dailyPace: 0,
          overBudget: 21,
        },
        {},
      ],
    });
    expect(budgetStatus(app.snapshot, '2024-03', MAR)).toMatchObject({
      daysLeft: 1,
      budgets: [{ limitAmount: 80, spent: 0, dailyPace: 80 }, {}],
    });
  });
});

describe('recurrence', () => {
  it('catches up in chronological order, stops inclusively, preserves deletion tombstones, and reattaches on undo', async () => {
    const app = harness();
    app.run({
      type: 'recurring.create',
      rule: {
        ...app.entry(),
        startsOn: '2024-01-01',
        anchorDay: 31,
        endsOn: '2024-03-30',
      },
    });
    app.run({
      type: 'recurring.create',
      rule: { ...app.entry(), startsOn: '2024-02-22', anchorDay: 24 },
    });
    app.run({ type: 'recurring.catchUp' }, MAR);
    expect(app.snapshot.recurringOccurrences.map(({ dueOn }) => dueOn)).toEqual(
      [JAN, '2024-02-24', '2024-02-29', '2024-03-24'],
    );
    const posted = app.snapshot.transactions[0];
    const live = commandHarness(app);
    const deleted = await live.submit(
      { type: 'transaction.delete', id: posted.id, expectedRevision: 1 },
      MAR,
    );
    expect(live.snapshot.recurringOccurrences[0]).toMatchObject({
      status: 'posted',
      transactionId: null,
    });
    await live.submit({ type: 'recurring.catchUp' }, MAR);
    expect(live.snapshot.transactions).toHaveLength(3);
    await live.submit({ type: 'transaction.undo', token: deleted.undo! }, MAR);
    expect(live.snapshot.recurringOccurrences[0].transactionId).toBe(posted.id);
    expect(
      live.snapshot.transactions.find(({ id }) => id === posted.id)?.revision,
    ).toBe(2);
  });

  it('pauses recoverably without advancing, then posts the same due day after references are fixed', () => {
    const app = harness();
    const rule = { ...app.entry(), startsOn: '2024-02-01', anchorDay: 5 };
    const { id } = app.run({ type: 'recurring.create', rule }).snapshot
      .recurringRules[0];
    app.run({ type: 'category.archive', id: app.food }, FEB);
    expect(app.run({ type: 'recurring.catchUp' }, FEB).issues).toEqual([
      { ruleId: id, dueOn: '2024-02-05', reason: 'unavailable-category' },
    ]);
    expect(app.snapshot.recurringRules[0]).toMatchObject({
      status: 'paused',
      nextDueOn: '2024-02-05',
    });
    expect(app.snapshot.recurringOccurrences).toHaveLength(0);
    expect(() => app.run({ type: 'recurring.resume', id }, FEB)).toThrow(
      /archived/,
    );
    app.run(
      { type: 'recurring.edit', id, rule: { ...rule, categoryId: app.travel } },
      FEB,
    );
    app.run({ type: 'recurring.resume', id }, FEB);
    app.run({ type: 'recurring.catchUp' }, FEB);
    expect(app.snapshot.transactions[0]).toMatchObject({
      occurredOn: '2024-02-05',
      categoryId: app.travel,
    });
  });

  it('applies schedule updates only to unclaimed months and surfaces arithmetic errors without a claim', () => {
    const app = harness(Number.MAX_SAFE_INTEGER);
    const rule = { ...app.entry(), startsOn: '2024-01-01', anchorDay: 15 };
    const { id } = app.run({ type: 'recurring.create', rule }).snapshot
      .recurringRules[0];
    app.run({ type: 'recurring.catchUp' });
    app.run(
      {
        type: 'recurring.edit',
        id,
        rule: {
          ...rule,
          anchorDay: 28,
          kind: 'income',
          categoryId: app.salary,
          amount: 51,
        },
      },
      FEB,
    );
    expect(app.snapshot.recurringRules[0].nextDueOn).toBe('2024-02-28');
    expect(app.run({ type: 'recurring.catchUp' }, MAR).issues).toEqual([
      { ruleId: id, dueOn: '2024-02-28', reason: 'overflow' },
    ]);
    expect(app.snapshot.transactions).toHaveLength(1);
    expect(app.snapshot.recurringOccurrences).toHaveLength(1);
    expect(app.snapshot.recurringRules[0]).toMatchObject({
      status: 'paused',
      nextDueOn: '2024-02-28',
    });
  });
});

describe('backup staging and repository boundary', () => {
  it('round-trips account icons and accepts older backups without them', async () => {
    const app = harness();
    const oldBackup = createBackup(app.snapshot);
    const live = commandHarness(app);
    await live.submit({
      type: 'account.edit',
      id: app.accountId,
      changes: { icon: 'wallet' },
    });
    const settings = live.snapshot.settings;
    const backup = createBackup(live.snapshot);
    expect(backup.version).toBe(oldBackup.version);

    await live.restore(JSON.parse(JSON.stringify(oldBackup)));
    expect(accountIcon(live.snapshot.settings, app.accountId)).toBeUndefined();
    await live.restore(JSON.parse(JSON.stringify(backup)));
    expect(live.snapshot.settings).toEqual(settings);
    expect(accountIcon(live.snapshot.settings, app.accountId)).toBe('wallet');
    expect(
      accountIcon({ [`accountIcon:${app.accountId}`]: false }, app.accountId),
    ).toBeUndefined();
  });

  it('rejects NUL in raw SQLite text before live write or backup replacement, but preserves JSON preference values', async () => {
    const app = harness();
    const value = 'Phần một\0Phần hai';
    const [transaction] = app.run({
      type: 'transaction.create',
      entry: app.entry(),
    }).snapshot.transactions;
    app.run({ type: 'account.adjust', id: app.accountId, target: 75 });
    const rule = { ...app.entry(), startsOn: JAN, anchorDay: 31 };
    app.run({ type: 'recurring.create', rule });
    const live = commandHarness(app);
    const { undo } = await live.submit({
      type: 'transaction.edit',
      id: transaction.id,
      expectedRevision: transaction.revision,
      entry: app.entry({ amount: 60 }),
    });
    const preserved = live.snapshot;
    const generation = live.session.getGeneration();
    const invalid: [
      field: string,
      command: Command,
      changes: Partial<Snapshot>,
    ][] = [
      [
        'name',
        { type: 'account.edit', id: app.accountId, changes: { name: value } },
        { accounts: [{ ...preserved.accounts[0], name: value }] },
      ],
      ...(['name', 'icon', 'color'] as const).map(
        (field): [string, Command, Partial<Snapshot>] => [
          field,
          { type: 'category.edit', id: app.food, changes: { [field]: value } },
          {
            categories: preserved.categories.map((row) =>
              row.id === app.food ? { ...row, [field]: value } : row,
            ),
          },
        ],
      ),
      ...(['name', 'note'] as const).flatMap(
        (field): [string, Command, Partial<Snapshot>][] => [
          [
            field,
            {
              type: 'transaction.create',
              entry: app.entry({ [field]: value }),
            },
            {
              transactions: [{ ...preserved.transactions[0], [field]: value }],
            },
          ],
          [
            field,
            { type: 'recurring.create', rule: { ...rule, [field]: value } },
            {
              recurringRules: [
                { ...preserved.recurringRules[0], [field]: value },
              ],
            },
          ],
        ],
      ),
      [
        'note',
        { type: 'account.adjust', id: app.accountId, target: 80, note: value },
        { adjustments: [{ ...preserved.adjustments[0], note: value }] },
      ],
      [
        'settings.key',
        { type: 'settings.update', settings: { [value]: true } },
        { settings: { ...preserved.settings, [value]: true } },
      ],
    ];
    for (const [field, command, changes] of invalid) {
      const error = { code: 'invalid', field };
      const candidate: unknown = JSON.parse(
        JSON.stringify(createBackup({ ...preserved, ...changes })),
      );
      await expect(live.submit(command)).rejects.toMatchObject(error);
      expect(() => validateBackup(candidate, JAN)).toThrow(`invalid: ${field}`);
      await expect(live.restore(candidate)).rejects.toMatchObject(error);
      expect(live.snapshot).toBe(preserved);
      expect(live.session.getGeneration()).toBe(generation);
    }
    await live.submit({ type: 'transaction.undo', token: undo! });
    expect(live.snapshot.transactions[0].amount).toBe(transaction.amount);

    const preferences = { label: value, nested: [{ [value]: value }] };
    await live.submit({ type: 'settings.update', settings: preferences });
    const encoded = JSON.stringify(createBackup(live.snapshot));
    expect(encoded).not.toContain('\0');
    await live.restore(JSON.parse(encoded));
    expect(live.snapshot.settings).toMatchObject(preferences);
  });

  it.each([undefined, false])(
    'normalizes populated datasets with onboarding marker %s',
    async (marker) => {
      const app = harness();
      const live = commandHarness(app);
      const settings = {
        language: 'en',
        ...(marker === undefined ? {} : { onboarded: marker }),
      };
      await live.restore(createBackup({ ...app.snapshot, settings }));
      expect(live.snapshot.settings).toMatchObject({
        onboarded: true,
        language: 'en',
      });
      await expect(
        live.submit({
          type: 'onboard',
          account: { name: 'Duplicate', openedOn: JAN, openingBalance: 0 },
        }),
      ).rejects.toThrow(/onboarded/);
      expect(live.snapshot.accounts).toHaveLength(1);
      expect(() =>
        validateBackup(
          createBackup({ ...emptySnapshot(), settings: { onboarded: true } }),
          JAN,
        ),
      ).toThrow(/onboarded/);
    },
  );

  it('accepts historical claim dates after anchor/template edits, but rejects a second distinct date in the same month before replacement', async () => {
    const app = harness();
    const rule = { ...app.entry(), startsOn: '2024-01-01', anchorDay: 2 };
    const ruleId = app.run({ type: 'recurring.create', rule }).snapshot
      .recurringRules[0].id;
    app.run({ type: 'recurring.catchUp' });
    const tx = app.snapshot.transactions[0];
    app.run({
      type: 'recurring.edit',
      id: ruleId,
      rule: { ...rule, anchorDay: 9, categoryId: app.travel },
    });
    app.run({
      type: 'transaction.edit',
      id: tx.id,
      expectedRevision: tx.revision,
      entry: app.entry(),
    });
    const live = commandHarness(app);
    const valid = createBackup(app.snapshot);
    expect(validateBackup(valid, JAN).recurringOccurrences[0].dueOn).toBe(
      '2024-01-02',
    );
    await live.restore(valid);
    const persisted = live.snapshot;
    const generation = live.session.getGeneration();
    const invalid = createBackup({
      ...app.snapshot,
      recurringOccurrences: [
        ...app.snapshot.recurringOccurrences,
        { ruleId, dueOn: '2024-01-03', status: 'posted', transactionId: null },
      ],
    });
    await expect(live.restore(invalid)).rejects.toThrow(/recurringOccurrences/);
    expect(live.snapshot).toBe(persisted);
    expect(live.session.getGeneration()).toBe(generation);
  });

  it('validates a detached complete versioned payload from unknown', () => {
    const app = harness();
    app.run({ type: 'transaction.create', entry: app.entry() });
    const backup: unknown = JSON.parse(
      JSON.stringify(createBackup(app.snapshot)),
    );
    const restored = validateBackup(backup, JAN);
    expect(restored).toEqual(app.snapshot);
    expect(restored.transactions[0]).not.toBe(app.snapshot.transactions[0]);
    expect(restored.settings.privacy).not.toBe(app.snapshot.settings.privacy);
    expect(() =>
      validateBackup({ version: 2, data: app.snapshot }, JAN),
    ).toThrow(/version/);
    expect(() => validateBackup({ version: 1 }, JAN)).toThrow(/data/);
  });

  it('rejects malformed rows, duplicate IDs, invalid refs, cursor dates, and nonzero archive', () => {
    const app = harness();
    app.run({
      type: 'recurring.create',
      rule: { ...app.entry(), startsOn: '2024-01-01', anchorDay: 31 },
    });
    app.run({ type: 'recurring.catchUp' });
    const source = app.snapshot;
    const variants: unknown[] = [
      { ...source, accounts: [source.accounts[0], source.accounts[0]] },
      {
        ...source,
        accounts: [{ ...source.accounts[0], archivedAt: `${JAN}T23:00:00Z` }],
      },
      { ...source, transactions: [null] },
      {
        ...source,
        transactions: [{ ...source.transactions[0], categoryId: app.salary }],
      },
      {
        ...source,
        transactions: [{ ...source.transactions[0], id: 'not-a-uuid' }],
      },
      {
        ...source,
        recurringRules: [
          { ...source.recurringRules[0], nextDueOn: '2024-02-30' },
        ],
      },
      {
        ...source,
        recurringRules: [
          { ...source.recurringRules[0], nextDueOn: '2024-03-31' },
        ],
      },
      {
        ...source,
        recurringOccurrences: [
          ...source.recurringOccurrences,
          ...source.recurringOccurrences,
        ],
      },
      {
        ...source,
        recurringOccurrences: [
          { ...source.recurringOccurrences[0], status: 'skipped' },
        ],
      },
      { ...source, settings: { language: 'fr' } },
    ];
    for (const candidate of variants)
      expect(() => validateSnapshot(candidate, JAN)).toThrow(DomainError);
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(() => validateSnapshot({ ...source, settings: cycle }, JAN)).toThrow(
      /settings/,
    );
    expect(source.accounts[0].archivedAt).toBeNull();
  });

  it('does not change a repository when a command or commit fails', async () => {
    const app = harness();
    const live = commandHarness(app);
    live.failNextCommit();
    const command = { type: 'transaction.create', entry: app.entry() } as const;
    await expect(live.submit(command)).rejects.toThrow('disk full');
    expect(live.snapshot).toBe(app.snapshot);
    await expect(live.submit(command)).resolves.toEqual({
      undo: null,
      issues: [],
    });
    expect(live.snapshot.transactions).toHaveLength(1);
    await expect(
      live.submit({
        type: 'transaction.create',
        entry: app.entry({ amount: -1 }),
      }),
    ).rejects.toThrow(DomainError);
    expect(live.snapshot.transactions).toHaveLength(1);
  });
});
