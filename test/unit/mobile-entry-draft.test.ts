import { describe, expect, it } from 'vitest';
import {
  type EntryDraft,
  hasEntryDraftChanges,
} from '../../packages/mobile/src/model';

const initial: EntryDraft = {
  amount: '',
  kind: 'expense',
  accountId: 'cash',
  categoryId: '',
  occurredOn: '2026-12-03',
  name: '',
  note: '',
};

describe('unsaved transaction changes', () => {
  it('ignores opening defaults, reselecting a value and the empty amount placeholder', () => {
    expect(hasEntryDraftChanges({ ...initial }, initial)).toBe(false);
    expect(
      hasEntryDraftChanges({ ...initial, accountId: 'cash' }, initial),
    ).toBe(false);
    expect(hasEntryDraftChanges({ ...initial, amount: '0' }, initial)).toBe(
      false,
    );
  });

  it('ignores amount formatting without hiding actual changes to whole VND values', () => {
    const saved = { ...initial, amount: '1250' };
    expect(hasEntryDraftChanges({ ...saved, amount: '1,250' }, saved)).toBe(
      false,
    );
    expect(hasEntryDraftChanges({ ...saved, amount: '' }, saved)).toBe(true);
    expect(
      hasEntryDraftChanges(
        { ...saved, amount: '9,007,199,254,740,993' },
        { ...saved, amount: '9,007,199,254,740,992' },
      ),
    ).toBe(true);
  });

  it.each<Partial<EntryDraft>>([
    { amount: '1' },
    { kind: 'income' },
    { accountId: 'bank' },
    { categoryId: 'food' },
    { occurredOn: '2026-12-02' },
    { name: 'Coffee' },
    { note: 'Coffee with a friend' },
  ])('protects changes to %j even before the entry can be saved', (change) => {
    const draft = { ...initial, ...change };
    expect(hasEntryDraftChanges(draft, initial)).toBe(true);
    expect(hasEntryDraftChanges({ ...draft, ...initial }, initial)).toBe(false);
  });
});
