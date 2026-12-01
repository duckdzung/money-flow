import { describe, expect, it, vi } from 'vitest';
import {
  createBackup,
  createCommandSession,
  DomainError,
  emptySnapshot,
  type Settings,
  type SnapshotRepository,
} from '../../packages/core/src';
import { createFlowService } from '../../packages/mobile/src/data/service';
import {
  canRetryUndo,
  observeActivation,
  readPreferences,
} from '../../packages/mobile/src/recovery';

function setup() {
  let snapshot = emptySnapshot();
  let rejectNextWrite = false;
  let sequence = 0;
  let backup = '';
  const repository: SnapshotRepository = {
    read: async () => snapshot,
    async write(update) {
      const pending = update(snapshot);
      if (rejectNextWrite) {
        rejectNextWrite = false;
        throw new Error('disk full');
      }
      snapshot = pending.snapshot;
      return pending.result;
    },
  };
  const service = createFlowService({
    repository,
    session: createCommandSession(repository),
    now: () => new Date(2026, 10, 28, 12),
    newId: () =>
      `10000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`,
    files: {
      pickBackupFile: async () => ({
        read: async () => backup,
        remove: () => {},
      }),
      shareFile: async () => {},
    },
  });
  return {
    service,
    failWrite: () => {
      rejectNextWrite = true;
    },
    restore: async (settings: Settings) => {
      backup = JSON.stringify(createBackup({ ...emptySnapshot(), settings }));
      const candidate = await service.pickBackup();
      if (!candidate) throw new Error('Expected validated backup');
      await service.restoreBackup(candidate);
    },
  };
}

describe('mobile UI recovery', () => {
  it.each([
    [
      { locale: 'vi', theme: 'light', privacy: true, display: { density: 2 } },
      'vi',
      'light',
      true,
    ],
    [{ locale: 'en', theme: 'system', privacy: false }, 'en', 'system', false],
    [
      { language: 'en', theme: 'dark', privacy: { hideAmounts: true } },
      'en',
      'dark',
      true,
    ],
    [
      {
        locale: 'vi',
        language: 'en',
        theme: 'dark',
        privacy: false,
        hideAmounts: true,
      },
      'vi',
      'dark',
      false,
    ],
    [
      { language: 'vi', privacy: { hideAmounts: false }, hideAmounts: true },
      'vi',
      'light',
      false,
    ],
    [{ hideAmounts: true }, 'vi', 'light', true],
  ] satisfies [Settings, string, string, boolean][])(
    'resolves the preferences of a restored backup: %j',
    async (settings, locale, theme, privacy) => {
      const h = setup();
      await h.restore(settings);
      const restored = (await h.service.read()).snapshot.settings;
      expect(restored).toEqual(settings);
      expect(readPreferences(restored)).toEqual({ locale, theme, privacy });
    },
  );

  it('handles activation before and during listener attachment without duplicate calls per active period', () => {
    let state: string | null = 'active';
    let listener!: (state: string | null) => void;
    const remove = vi.fn();
    const onActive = vi.fn();
    const subscribe = (callback: typeof listener) => {
      listener = callback;
      return { remove };
    };
    const stop = observeActivation(() => state, subscribe, onActive);
    expect(onActive).toHaveBeenCalledTimes(1);
    listener('active');
    listener('background');
    listener('active');
    expect(onActive).toHaveBeenCalledTimes(2);
    stop();
    expect(remove).toHaveBeenCalledTimes(1);

    onActive.mockClear();
    state = null;
    observeActivation(
      () => state,
      (callback) => {
        state = 'active';
        callback(state);
        return subscribe(callback);
      },
      onActive,
    );
    expect(onActive).toHaveBeenCalledTimes(1);
  });

  it('keeps the same token on a rolled-back undo and retires permanent or stale failures', async () => {
    const h = setup();
    const { service } = h;
    const { generation, today } = await service.read();
    await service.submit(
      {
        type: 'onboard',
        account: { name: 'Cash', openingBalance: 0, openedOn: today },
        categories: [{ name: 'Food', kind: 'expense' }],
      },
      generation,
    );
    const { snapshot } = await service.read();
    const id = service.newId();
    await service.submit(
      {
        type: 'transaction.create',
        id,
        entry: {
          accountId: snapshot.accounts[0].id,
          categoryId: snapshot.categories[0].id,
          kind: 'expense',
          amount: 20000,
          occurredOn: today,
        },
      },
      generation,
    );
    const { undo } = await service.submit(
      { type: 'transaction.delete', id, expectedRevision: 1 },
      generation,
    );
    if (!undo) throw new Error('Expected undo token');
    const command = { type: 'transaction.undo', token: undo } as const;
    h.failWrite();
    const err: unknown = await service
      .submit(command, generation)
      .catch((error: unknown) => error);
    expect(err).toEqual(new Error('disk full'));
    expect(
      canRetryUndo(err, generation, (await service.read()).generation),
    ).toBe(true);
    expect((await service.read()).snapshot.transactions).toHaveLength(0);
    await service.submit(command, generation);
    expect(
      (await service.read()).snapshot.transactions.map((entry) => entry.id),
    ).toEqual([id]);
    const stale: unknown = await service
      .submit(command, generation)
      .catch((error: unknown) => error);
    expect(stale).toBeInstanceOf(DomainError);
    expect(canRetryUndo(stale, generation, generation)).toBe(false);
    await h.restore({});
    expect(
      canRetryUndo(err, generation, (await service.read()).generation),
    ).toBe(false);
  });
});
