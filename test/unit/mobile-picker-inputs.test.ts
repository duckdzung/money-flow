import { describe, expect, it } from 'vitest';
import {
  formatBalanceInput,
  toggleBalanceSign,
  updateBalanceInput,
} from '../../packages/mobile/src/balance-input';
import {
  categoryName,
  dateInRange,
  moneyInput,
  monthChoices,
} from '../../packages/mobile/src/model';
import {
  accountGlyph,
  categoryIconGroups,
  categoryIconOption,
  categoryIcons,
  suggestCategoryIcons,
} from '../../packages/mobile/src/picker-icons';
import { i18n } from '../../packages/mobile/src/i18n';
import { accountIconKey } from '../../packages/core/src/domain/account-icon';

describe('account balance input', () => {
  it('regroups edited digits and valid pasted groups without rounding', () => {
    expect(updateBalanceInput('999', '9999')).toBe('9,999');
    expect(updateBalanceInput('9,999', '9,9999')).toBe('99,999');
    expect(updateBalanceInput('10,250', '10,25')).toBe('1,025');
    expect(updateBalanceInput('10,250', '1,250')).toBe('1,250');
    expect(updateBalanceInput('', '−12.345.678')).toBe('-12,345,678');
    expect(updateBalanceInput('', '12 345')).toBe('12,345');
    expect(
      moneyInput(formatBalanceInput(String(Number.MAX_SAFE_INTEGER)), true),
    ).toBe(Number.MAX_SAFE_INTEGER);
    const overflow = updateBalanceInput('', '9007199254740993');
    expect(overflow).toBe('9,007,199,254,740,993');
    expect(() => moneyInput(overflow, true)).toThrow();
  });

  it('retains blank and negative drafts without accepting decimals or letters', () => {
    expect(toggleBalanceSign('')).toBe('-');
    expect(updateBalanceInput('-', '-01250')).toBe('-1,250');
    expect(updateBalanceInput('-0', '1234')).toBe('-1,234');
    expect(updateBalanceInput('-3', '')).toBe('-');
    expect(moneyInput('-1,250', true)).toBe(-1250);
    expect(toggleBalanceSign('-1,250')).toBe('1,250');
    expect(updateBalanceInput('100', '2.50')).toBe('100');
    expect(updateBalanceInput('100', '12a3')).toBe('100');
    expect(updateBalanceInput('100', '1,20')).toBe('100');
    expect(updateBalanceInput('1', '')).toBe('');
    expect(() => moneyInput('', true)).toThrow();
  });
});

describe('entry date selection', () => {
  it('only enables months that intersect the account opening to today window', () => {
    const eligible = (year: string) =>
      monthChoices(year, '2024-11-14', '2026-03-22')
        .filter(({ disabled }) => !disabled)
        .map(({ month }) => month);
    expect(eligible('2024')).toEqual(['2024-11', '2024-12']);
    expect(eligible('2025')).toHaveLength(12);
    expect(eligible('2026')).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(eligible('2027')).toEqual([]);
    expect(monthChoices('202')).toEqual([]);
    expect(monthChoices('0000')).toEqual([]);
  });

  it('accepts inclusive boundaries and rejects invalid, future and pre-opening dates', () => {
    const valid = (date: string) =>
      dateInRange(date, '2024-02-28', '2026-03-22');
    expect(valid('2024-02-28')).toBe(true);
    expect(valid('2024-02-29')).toBe(true);
    expect(valid('2025-02-29')).toBe(false);
    expect(valid('2026-03-22')).toBe(true);
    expect(valid('2026-03-23')).toBe(false);
    expect(valid('2024-02-27')).toBe(false);
    expect(valid('2026-04-31')).toBe(false);
  });
});

describe('picker icon data', () => {
  it('looks up the saved account glyph or falls back for older and unknown values', () => {
    expect(accountGlyph({}, 'main')).toBe('cash');
    expect(accountGlyph({ [accountIconKey('main')]: 'vault' }, 'main')).toBe(
      'cash',
    );
    expect(accountGlyph({ [accountIconKey('main')]: 'wallet' }, 'main')).toBe(
      'wallet',
    );
  });

  it('offers all twelve illustrated category variants among broader choices', () => {
    expect(categoryIcons.map(({ icon }) => icon)).toEqual(
      expect.arrayContaining([
        'coffee',
        'food',
        'home',
        'car',
        'book',
        'bag',
        'health',
        'travel',
        'bills',
        'salary',
        'gift',
        'cash',
      ]),
    );
  });

  it('ships grouped options, adds the six Figma icons and keeps legacy choices', () => {
    const icons = categoryIcons.map(({ icon }) => icon);
    expect(icons).toHaveLength(24);
    expect(new Set(icons).size).toBe(icons.length);
    expect(icons).toEqual(
      expect.arrayContaining([
        'parking',
        'fuel',
        'groceries',
        'sports',
        'games',
        'pets',
        'budget',
        'repeat',
        'shield',
        'layers',
      ]),
    );
    expect(categoryIconOption('transport')?.icon).toBe('car');
    expect(categoryIconOption('housing')?.icon).toBe('home');
  });

  it('localizes category icon options, including gifts, in both languages', () => {
    const labels = categoryIconGroups.flatMap(({ label, options }) => [
      label,
      ...options.map((option) => option.label),
    ]);
    for (const locale of ['vi', 'en']) {
      for (const label of labels) {
        expect(i18n.getResource(locale, 'translation', label)).toEqual(
          expect.any(String),
        );
        expect(i18n.getFixedT(locale)(label)).not.toBe(label);
      }
    }
    expect(i18n.getFixedT('vi')('giftIcon')).toBe('Quà tặng');
    expect(i18n.getFixedT('en')('giftIcon')).toBe('Gifts');
  });

  it('suggests icons by type and recognizes unaccented Vietnamese and English names', () => {
    const vi = i18n.getFixedT('vi');
    const en = i18n.getFixedT('en');
    expect(
      suggestCategoryIcons('expense', '', vi).map(({ icon }) => icon),
    ).toEqual(['food', 'car', 'bag', 'sports']);
    expect(
      suggestCategoryIcons('expense', 'Gửi xe sân bóng', vi).map(
        ({ icon }) => icon,
      ),
    ).toEqual(['parking', 'fuel', 'car', 'sports']);
    expect(
      suggestCategoryIcons('expense', 'Parking downtown', en)[0]?.icon,
    ).toBe('parking');
    expect(
      suggestCategoryIcons('income', '', en).map(({ icon }) => icon),
    ).toEqual(['salary', 'cash', 'gift', 'reports']);
    expect(suggestCategoryIcons('income', 'Quà tặng', vi)[0]?.icon).toBe(
      'gift',
    );
  });

  it('keeps a built-in category localized after changing only its icon', () => {
    expect(
      categoryName(
        {
          id: 'food',
          name: 'Ăn uống',
          kind: 'expense',
          parentId: null,
          icon: 'coffee',
          color: 'coffee',
          archivedAt: null,
        },
        (label) => (label === 'food' ? 'Food & drink' : label),
      ),
    ).toBe('Food & drink');
  });
});
