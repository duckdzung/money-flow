import { describe, expect, it, vi } from 'vitest';
import {
  createBackup,
  createCommandSession,
  emptySnapshot,
  type CommandSession,
  type EntryInput,
  type SnapshotRepository,
} from '../../packages/core/src';
import {
  createFlowService,
  type FlowFiles,
} from '../../packages/mobile/src/data/service';

function gate() {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { waiting, release };
}

function harness() {
  let snapshot = emptySnapshot();
  let writeError: Error | undefined;
  let sequence = 0;
  let date = new Date(2026, 10, 28, 23, 45);
  const repository: SnapshotRepository = {
    read: async () => snapshot,
    async write(update) {
      const pending = update(snapshot);
      if (writeError !== undefined) {
        const error = writeError;
        writeError = undefined;
        throw error;
      }
      snapshot = pending.snapshot;
      return pending.result;
    },
  };
  const session = createCommandSession(repository);
  const pickBackupFile = vi.fn<FlowFiles['pickBackupFile']>(async () => null);
  const shareFile = vi.fn<FlowFiles['shareFile']>(async () => {});
  const deps = {
    repository,
    session,
    now: () => date,
    newId: () =>
      `10000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`,
    files: { pickBackupFile, shareFile },
  };
  const service = createFlowService(deps);
  return {
    deps,
    service,
    pickBackupFile,
    shareFile,
    setDate: (next: Date) => {
      date = next;
    },
    failNextWrite: () => {
      writeError = new Error('disk full');
    },
    importText(contents: string, remove = vi.fn()) {
      pickBackupFile.mockResolvedValueOnce({
        read: async () => contents,
        remove,
      });
      return service.pickBackup();
    },
    async onboard() {
      const { generation, today } = await service.read();
      await service.submit(
        {
          type: 'onboard',
          account: {
            name: '  =1+1',
            openingBalance: 0,
            openedOn: today,
          },
          categories: [{ name: '＋2', kind: 'expense' }],
        },
        generation,
      );
      const { snapshot } = await service.read();
      const entry: EntryInput = {
        occurredOn: today,
        kind: 'expense',
        amount: 12500,
        accountId: snapshot.accounts[0].id,
        categoryId: snapshot.categories[0].id,
        name: '\t@SUM(1,2)',
        note: 'Đào "chín", ngọt\nDòng 2',
      };
      return { generation, entry };
    },
  };
}

async function overdueBackup() {
  const source = harness();
  const { generation, entry } = await source.onboard();
  await source.service.submit(
    {
      type: 'recurring.create',
      rule: { ...entry, startsOn: '2026-11-29', anchorDay: 29 },
    },
    generation,
  );
  const { snapshot } = await source.service.read();
  return { contents: JSON.stringify(createBackup(snapshot)), snapshot };
}

describe('mobile flow service', () => {
  it('uses local calendar dates and exposes canonical IDs', async () => {
    const { service, deps } = harness();
    expect((await service.read()).today).toBe('2026-11-28');
    expect(service.newId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(service.newId()).not.toBe(deps.newId());
  });

  it('previews only validated data; cancellation and failed cleanup do not write', async () => {
    const h = harness();
    const { service } = h;
    const before = await service.read();
    expect(await service.pickBackup()).toBeNull();
    const remove = vi.fn(() => {
      throw new Error('cleanup failed');
    });
    await expect(
      h.importText('private malformed JSON', remove),
    ).rejects.toThrow('invalid: backup');
    await expect(h.importText('{"version":0}')).rejects.toThrow(
      'invalid: version',
    );
    const token = await h.importText(
      `\uFEFF${JSON.stringify(createBackup(emptySnapshot()))}`,
      remove,
    );
    expect(token).toEqual({
      preview: { accountCount: 0, transactionCount: 0 },
    });
    expect(remove).toHaveBeenCalledTimes(2);
    expect(await service.read()).toEqual(before);
    expect(token).not.toBeNull();
    if (token === null) throw new Error('missing preview');
    await expect(service.restoreBackup({ ...token })).rejects.toThrow(
      'conflict: backupPreview',
    );
    expect(await service.read()).toEqual(before);
  });

  it('invalidates superseded previews, preserves state on rollback, and consumes a successful preview', async () => {
    const h = harness();
    const { service, importText } = h;
    const { generation, entry } = await h.onboard();
    const candidate = JSON.stringify(createBackup(emptySnapshot()));
    const prior = (await importText(candidate))!;
    const latest = (await importText(candidate))!;

    await expect(service.restoreBackup(prior)).rejects.toThrow('backupPreview');
    h.failNextWrite();
    await expect(service.restoreBackup(latest)).rejects.toThrow('disk full');
    expect(await service.read()).toMatchObject({
      generation,
      snapshot: { accounts: [{ id: entry.accountId }] },
    });

    await service.restoreBackup(latest);
    const after = await service.read();
    expect(after.generation).not.toBe(generation);
    expect(after.snapshot).toEqual(emptySnapshot());
    await expect(service.restoreBackup(latest)).rejects.toThrow(
      'backupPreview',
    );
  });

  it('rejects a backup containing NUL before confirmation, preserving the old ledger, generation, and undo', async () => {
    const h = harness();
    const { service } = h;
    const { generation, entry } = await h.onboard();
    const id = service.newId();
    await service.submit({ type: 'transaction.create', entry, id }, generation);
    const { undo } = await service.submit(
      {
        type: 'transaction.edit',
        id,
        expectedRevision: 1,
        entry: { ...entry, name: 'Live edit' },
      },
      generation,
    );
    if (undo === null) throw new Error('missing undo');
    const before = await service.read();
    const candidate = createBackup({
      ...before.snapshot,
      transactions: before.snapshot.transactions.map((row) => ({
        ...row,
        note: 'Part one\u0000Part two',
      })),
    });

    await expect(h.importText(JSON.stringify(candidate))).rejects.toMatchObject(
      {
        code: 'invalid',
        field: 'note',
      },
    );
    expect(await service.read()).toEqual(before);
    await service.submit({ type: 'transaction.undo', token: undo }, generation);
    expect((await service.read()).snapshot.transactions[0]).toMatchObject({
      id,
      name: entry.name,
      note: entry.note,
    });
  });

  it.each(['\uD800', '\uDC00'])(
    'rejects lone surrogate %j as raw text without changing the ledger or consuming undo',
    async (surrogate) => {
      const h = harness();
      const { service } = h;
      const { generation, entry } = await h.onboard();
      const id = service.newId();
      const raw = `memo${surrogate}suffix`;
      const replacement = 'memo\uFFFDsuffix';
      const emoji = 'memo💸suffix';
      const settings = {
        [replacement]: 'genuine',
        [emoji]: { [raw]: surrogate, [replacement]: 'distinct' },
      };
      await service.submit({ type: 'settings.update', settings }, generation);
      const note = `${replacement} ${emoji}`;
      await service.submit(
        { type: 'transaction.create', id, entry: { ...entry, note } },
        generation,
      );
      const { undo } = await service.submit(
        {
          type: 'transaction.edit',
          id,
          expectedRevision: 1,
          entry: { ...entry, note, name: 'Live edit' },
        },
        generation,
      );
      if (undo === null) throw new Error('missing undo');
      const before = await service.read();
      expect(before.snapshot.settings).toMatchObject(settings);
      expect(before.snapshot.transactions[0].note).toBe(note);

      const invalid = [
        {
          field: 'note',
          command: {
            type: 'transaction.edit',
            id,
            expectedRevision: 2,
            entry: { ...entry, note: raw },
          } as const,
          backup: createBackup({
            ...before.snapshot,
            transactions: [{ ...before.snapshot.transactions[0], note: raw }],
          }),
        },
        {
          field: 'settings.key',
          command: {
            type: 'settings.update',
            settings: { [raw]: 'would collide' },
          } as const,
          backup: createBackup({
            ...before.snapshot,
            settings: { ...before.snapshot.settings, [raw]: 'would collide' },
          }),
        },
      ];
      for (const { field, command, backup } of invalid) {
        const contents = JSON.stringify(backup);
        expect(contents).toContain(JSON.stringify(surrogate).slice(1, -1));
        const invalidText = { code: 'invalid', field };
        await expect(service.submit(command, generation)).rejects.toMatchObject(
          invalidText,
        );
        await expect(h.importText(contents)).rejects.toMatchObject(invalidText);
        await expect(
          h.deps.session.restore(JSON.parse(contents), before.today),
        ).rejects.toMatchObject(invalidText);
        expect(await service.read()).toEqual(before);
      }

      const valid = await h.importText(
        JSON.stringify(createBackup(before.snapshot)),
      );
      if (valid === null) throw new Error('missing preview');
      h.failNextWrite();
      await expect(service.restoreBackup(valid)).rejects.toThrow('disk full');
      expect(await service.read()).toEqual(before);
      await service.submit(
        { type: 'transaction.undo', token: undo },
        generation,
      );
      expect((await service.read()).snapshot.transactions[0]).toMatchObject({
        id,
        note,
        name: entry.name,
        revision: 3,
      });
      await service.restoreBackup(valid);
      const restored = await service.read();
      expect(restored.generation).not.toBe(generation);
      expect(restored.snapshot).toEqual(before.snapshot);
    },
  );

  it('catches up a restored overdue rule before the first read and does not duplicate it on resume', async () => {
    const source = await overdueBackup();
    const h = harness();
    const { deps, pickBackupFile } = h;
    const { generation } = await h.onboard();
    const started = gate();
    const finish = gate();
    let catchUpPaused = false;
    const service = createFlowService({
      ...deps,
      session: {
        ...deps.session,
        async submit(...args) {
          if (
            !catchUpPaused &&
            args[0].type === 'recurring.catchUp' &&
            args[2] !== generation
          ) {
            catchUpPaused = true;
            started.release();
            await finish.waiting;
          }
          return deps.session.submit(...args);
        },
      },
    });
    h.setDate(new Date(2026, 10, 30));
    // The app is already active and has caught up the old dataset.
    await service.catchUp();
    pickBackupFile.mockResolvedValueOnce({
      read: async () => source.contents,
      remove: () => {},
    });
    const token = (await service.pickBackup())!;
    const restore = service.restoreBackup(token);
    const firstRead = service.read();
    let restoreResolved = false;
    let readResolved = false;
    void restore.then(() => {
      restoreResolved = true;
    });
    void firstRead.then(() => {
      readResolved = true;
    });
    const first = await Promise.race([
      started.waiting.then(() => 'catch-up started'),
      restore.then(() => 'restore resolved'),
      firstRead.then(() => 'read resolved'),
    ]);
    const early = restoreResolved || readResolved;
    finish.release();
    expect(first).toBe('catch-up started');
    expect(early).toBe(false);
    await restore;
    const restored = await firstRead;
    expect(restored.generation).not.toBe(generation);
    expect(restored.snapshot.transactions).toHaveLength(1);
    expect(restored.snapshot.transactions[0].occurredOn).toBe('2026-11-29');
    expect(restored.snapshot.recurringRules[0].nextDueOn).toBe('2026-12-29');
    expect(restored.snapshot.recurringOccurrences).toHaveLength(1);
    await service.catchUp();
    expect((await service.read()).snapshot).toEqual(restored.snapshot);
  });

  it('keeps the committed replacement when its catch-up rolls back and allows an explicit retry', async () => {
    const source = await overdueBackup();
    const h = harness();
    const { deps, pickBackupFile } = h;
    const { generation, entry } = await h.onboard();
    const oldId = h.service.newId();
    await h.service.submit(
      { type: 'transaction.create', entry, id: oldId },
      generation,
    );
    let fail = true;
    const service = createFlowService({
      ...deps,
      session: {
        ...deps.session,
        submit(...args) {
          if (fail && args[0].type === 'recurring.catchUp') {
            fail = false;
            h.failNextWrite();
          }
          return deps.session.submit(...args);
        },
      },
    });
    h.setDate(new Date(2026, 10, 30));
    pickBackupFile.mockResolvedValueOnce({
      read: async () => source.contents,
      remove: () => {},
    });
    const token = (await service.pickBackup())!;
    await expect(service.restoreBackup(token)).resolves.toBeUndefined();
    const after = await service.read();
    expect(after.generation).not.toBe(generation);
    expect(after.snapshot).toEqual(source.snapshot);
    expect(after.catchUpFailed).toBe(true);
    await expect(service.restoreBackup(token)).rejects.toThrow('backupPreview');

    await expect(service.catchUp()).resolves.toEqual([]);
    const recovered = await service.read();
    expect(recovered.generation).toBe(after.generation);
    expect(recovered.catchUpFailed).toBe(false);
    expect(
      recovered.snapshot.transactions.map((row) => row.occurredOn),
    ).toEqual(['2026-11-29']);
    expect(recovered.snapshot.recurringOccurrences).toHaveLength(1);
  });

  it('discards a picker result if the dataset changes while the picker is open', async () => {
    const h = harness();
    const { service, deps } = h;
    const wait = gate();
    const remove = vi.fn();
    h.pickBackupFile.mockResolvedValueOnce({
      async read() {
        await wait.waiting;
        return JSON.stringify(createBackup(emptySnapshot()));
      },
      remove,
    });
    const pending = service.pickBackup();
    const rejected = expect(pending).rejects.toThrow('datasetGeneration');
    // Exercise the generation backstop, even if another consumer changes
    // the dataset while the native picker is active.
    await deps.session.restore(createBackup(emptySnapshot()), '2026-11-28');
    wait.release();
    await rejected;
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('revalidates the confirmed backup against the local day without rejecting already committed live data', async () => {
    const h = harness();
    const { service, importText } = h;
    const { generation, entry } = await h.onboard();
    await service.submit(
      { type: 'transaction.create', entry, id: service.newId() },
      generation,
    );
    const { snapshot } = await service.read();
    const token = (await importText(JSON.stringify(createBackup(snapshot))))!;
    expect(token.preview).toEqual({ accountCount: 1, transactionCount: 1 });
    h.setDate(new Date(2026, 10, 27));
    await expect(service.restoreBackup(token)).rejects.toMatchObject({
      code: 'invalid',
    });
    expect(await service.read()).toMatchObject({
      generation,
      snapshot,
      today: '2026-11-27',
    });
  });

  it('never pairs a new snapshot with an old generation while restore finishes', async () => {
    const h = harness();
    const { deps } = h;
    const { generation, entry } = await h.onboard();
    const committed = gate();
    const finish = gate();
    let visibleGeneration = generation;
    const delayed: CommandSession = {
      ...deps.session,
      getGeneration: () => visibleGeneration,
      async restore(candidate, today) {
        await deps.session.restore(candidate, today);
        committed.release();
        await finish.waiting;
        visibleGeneration = deps.session.getGeneration();
      },
    };
    const other = createFlowService({ ...deps, session: delayed });
    h.pickBackupFile.mockResolvedValueOnce({
      read: async () => JSON.stringify(createBackup(emptySnapshot())),
      remove: () => {},
    });
    const token = (await other.pickBackup())!;
    const restore = other.restoreBackup(token);
    await committed.waiting;
    const read = other.read();
    const staleSubmit = expect(
      other.submit(
        { type: 'account.reactivate', id: entry.accountId },
        generation,
      ),
    ).rejects.toThrow('datasetGeneration');
    finish.release();
    await restore;
    expect(await read).toMatchObject({
      snapshot: emptySnapshot(),
      generation: visibleGeneration,
    });
    expect(visibleGeneration).not.toBe(generation);
    await staleSubmit;
  });

  it('does not replay acknowledged or ambiguous creates after an intervening delete', async () => {
    const h = harness();
    const { deps, service } = h;
    const { generation, entry } = await h.onboard();
    const invoke = vi.fn<CommandSession['submit']>(async (...args) => {
      const result = await deps.session.submit(...args);
      if (
        args[0].type === 'transaction.create' &&
        args[0].entry.name === 'ambiguous'
      )
        throw new Error('lost acknowledgement');
      return result;
    });
    const subject = createFlowService({
      ...deps,
      session: { ...deps.session, submit: invoke },
    });
    await expect(
      subject.submit({ type: 'transaction.create', entry }, generation),
    ).rejects.toThrow('transactionId');
    expect(invoke).not.toHaveBeenCalled();
    for (const name of ['acknowledged', 'ambiguous']) {
      const id = subject.newId();
      const create = subject.submit(
        { type: 'transaction.create', id, entry: { ...entry, name } },
        generation,
      );
      if (name === 'ambiguous')
        await expect(create).rejects.toThrow('lost acknowledgement');
      else await create;
      await service.submit(
        { type: 'transaction.delete', id, expectedRevision: 1 },
        generation,
      );
      expect((await subject.read()).snapshot.transactions).toEqual([]);
      await subject.catchUp();
      expect((await subject.read()).snapshot.transactions).toEqual([]);
    }
    expect(
      invoke.mock.calls.filter(
        ([command]) => command.type === 'transaction.create',
      ),
    ).toHaveLength(2);
  });

  it('keeps catch-up failures nonblocking and retains issues until rule recovery commits', async () => {
    const h = harness();
    const { service } = h;
    const { generation, entry } = await h.onboard();
    await service.submit(
      {
        type: 'recurring.create',
        rule: { ...entry, startsOn: '2026-11-29', anchorDay: 29 },
      },
      generation,
    );
    const { snapshot } = await service.read();
    const ruleId = snapshot.recurringRules[0].id;
    await service.submit(
      { type: 'account.archive', id: entry.accountId },
      generation,
    );
    h.setDate(new Date(2026, 10, 30));
    h.failNextWrite();
    await expect(service.catchUp()).rejects.toThrow('disk full');
    expect(await service.read()).toMatchObject({
      catchUpFailed: true,
      issues: [],
    });
    const expected = [
      { ruleId, reason: 'unavailable-account', dueOn: '2026-11-29' },
    ];
    expect(await service.catchUp()).toEqual(expected);
    expect(await service.catchUp()).toEqual(expected);
    expect(await service.read()).toMatchObject({
      catchUpFailed: false,
      issues: expected,
    });
    await service.submit(
      { type: 'account.reactivate', id: entry.accountId },
      generation,
    );
    await service.submit({ type: 'recurring.resume', id: ruleId }, generation);
    expect(await service.catchUp()).toEqual([]);
    expect((await service.read()).snapshot.transactions).toHaveLength(1);
  });

  it('exports the core backup schema and CSV with quoted, formula-safe user text', async () => {
    const h = harness();
    const { service, shareFile } = h;
    const { generation, entry } = await h.onboard();
    const id = service.newId();
    await service.submit({ type: 'transaction.create', entry, id }, generation);
    const { snapshot } = await service.read();
    await service.shareBackup();
    const [backupName, json, backupType] = shareFile.mock.calls[0];
    expect([backupName, backupType]).toEqual([
      'flow-backup-2026-11-28.json',
      'application/json',
    ]);
    expect(JSON.parse(json)).toEqual(createBackup(snapshot));

    await service.shareTransactionsCsv();
    const [csvName, csv, csvType] = shareFile.mock.calls[1];
    expect([csvName, csvType]).toEqual([
      'flow-transactions-2026-11-28.csv',
      'text/csv',
    ]);
    expect(csv).toBe(
      `id,date,kind,amount_vnd,account,category,parent_category,name,note\r\n` +
        `"${id}","2026-11-28","expense",12500,"'=1+1","'＋2","","'\t@SUM(1,2)","Đào ""chín"", ngọt\nDòng 2"\r\n`,
    );
  });
});
