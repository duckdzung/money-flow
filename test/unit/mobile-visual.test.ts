import { describe, expect, it } from 'vitest';
import {
  emptySnapshot,
  type Category,
  type Transaction,
} from '../../packages/core/src';
import {
  axisDateTitle,
  displayInput,
  formatMoney,
  monthDays,
  recentEntryCategories,
} from '../../packages/mobile/src/model';

describe('mobile history date labels', () => {
  it('uses the approved slash separator and locale ordering for the day axis', () => {
    expect(axisDateTitle('2026-11-01', 'vi-VN')).toBe('01/11');
    expect(axisDateTitle('2026-11-30', 'vi-VN')).toBe('30/11');
    expect(axisDateTitle('2026-11-01', 'en-US')).toBe('11/01');
    expect(axisDateTitle('2026-11-30', 'en-US')).toBe('11/30');
  });

  it('uses the same civil date keys and leap-day count for the chart and day selector', () => {
    const february = monthDays('2028-02');
    expect(february[0]).toBe('2028-02-01');
    expect(february[28]).toBe('2028-02-29');
    expect(february).toHaveLength(29);
    expect(monthDays('2027-02')).toHaveLength(28);
    expect(monthDays('2026-01')[30]).toBe('2026-01-31');
  });
});

describe('mobile quick entry presentation', () => {
  it('suggests only distinct eligible categories from current and earlier days', () => {
    const category = (
      id: string,
      overrides: Partial<Category> = {},
    ): Category => ({
      id,
      name: id,
      kind: 'expense',
      parentId: null,
      archivedAt: null,
      icon: null,
      color: null,
      ...overrides,
    });
    const entry = (
      id: string,
      categoryId: string,
      occurredOn: string,
      kind: Transaction['kind'] = 'expense',
    ): Transaction => ({
      id,
      categoryId,
      occurredOn,
      kind,
      amount: 12500,
      accountId: 'cash',
      name: '',
      note: '',
      createdAt: occurredOn,
      updatedAt: occurredOn,
      revision: 1,
    });
    const snapshot = {
      ...emptySnapshot(),
      categories: [
        category('food'),
        category('transport'),
        category('other'),
        category('archive', { archivedAt: '2026-11-01' }),
        category('child', { parentId: 'archive' }),
        category('income', { kind: 'income' }),
      ],
      transactions: [
        entry('future', 'other', '2026-11-30'),
        entry('archived', 'child', '2026-11-29'),
        entry('income', 'income', '2026-11-29', 'income'),
        entry('recent', 'food', '2026-11-28'),
        entry('repeat', 'food', '2026-11-27'),
        entry('next', 'transport', '2026-11-26'),
        entry('old', 'other', '2026-11-25'),
      ],
    };
    expect(recentEntryCategories(snapshot, 'expense', '2026-11-29')).toEqual([
      'food',
      'transport',
    ]);
    expect(recentEntryCategories(snapshot, 'income', '2026-11-29')).toEqual([
      'income',
    ]);
  });

  it('regroups the same integer digits with commas in every locale', () => {
    expect(displayInput('12500')).toBe('12,500');
    expect(displayInput('12.500')).toBe('12,500');
    expect(displayInput('1250000')).toBe('1,250,000');
    expect(displayInput('')).toBe('');
  });

  it('formats money with commas regardless of locale', () => {
    expect(formatMoney(0)).toBe('0');
    expect(formatMoney(12500)).toBe('12,500');
    expect(formatMoney(1250000)).toBe('1,250,000');
  });
});
