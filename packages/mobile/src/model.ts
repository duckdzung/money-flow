import {
  daysInMonth,
  DomainError,
  history,
  type Category,
  type EntryInput,
  type Kind,
  type Snapshot,
} from '@flow/core';
import type { Label } from './i18n';

export const seedCategories = [
  { name: 'Ăn uống', kind: 'expense', icon: 'food', color: 'food' },
  { name: 'Học tập', kind: 'expense', icon: 'book', color: 'learn' },
  { name: 'Nhà ở', kind: 'expense', icon: 'home', color: 'house' },
  { name: 'Di chuyển', kind: 'expense', icon: 'car', color: 'move' },
  { name: 'Mua sắm', kind: 'expense', icon: 'bag', color: 'shop' },
  { name: 'Khác', kind: 'expense', icon: 'layers', color: 'cash' },
  { name: 'Thu nhập', kind: 'income', icon: 'cash', color: 'cash' },
] as const;

export function categoryName(
  c: Category | undefined,
  t: (key: Label) => string,
) {
  const seed = seedCategories.findIndex(
    (item) =>
      item.name === c?.name && item.kind === c.kind && c.parentId === null,
  );
  const keys = [
    'food',
    'learning',
    'housing',
    'transport',
    'shopping',
    'other',
    'income',
  ] as const;
  return c ? (keys[seed] ? t(keys[seed]) : c.name) : t('category');
}

export function categoryMeta(snapshot: Snapshot, id: string) {
  const category = snapshot.categories.find((value) => value.id === id);
  const parent = category?.parentId
    ? snapshot.categories.find((value) => value.id === category.parentId)
    : category;
  return { category, parent };
}

export function categoryPath(
  snapshot: Snapshot,
  id: string,
  t: (key: Label) => string,
) {
  const { category, parent } = categoryMeta(snapshot, id);
  return category?.parentId
    ? `${categoryName(parent, t)} / ${categoryName(category, t)}`
    : categoryName(category, t);
}

export function activeCategory(snapshot: Snapshot, id: string) {
  const { category, parent } = categoryMeta(snapshot, id);
  return category?.archivedAt === null && parent?.archivedAt === null;
}

export function recentEntryCategories(
  snapshot: Snapshot,
  kind: Kind,
  today: string,
) {
  const choices = new Set<string>();
  for (const entry of history(snapshot, { kind, through: today })) {
    if (activeCategory(snapshot, entry.categoryId))
      choices.add(entry.categoryId);
    if (choices.size === 2) break;
  }
  return [...choices];
}

export function shiftMonth(month: string, delta: number) {
  const value =
    (Number(month.slice(0, 4)) - 1) * 12 + Number(month.slice(5)) - 1 + delta;
  if (value < 0 || value >= 9999 * 12) return month;
  const year = Math.floor(value / 12) + 1;
  return `${String(year).padStart(4, '0')}-${String((value % 12) + 1).padStart(2, '0')}`;
}

export function civilDate(value: string) {
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(
    Number(value.slice(0, 4)),
    Number(value.slice(5, 7)) - 1,
    Number(value.slice(8) || 1),
  );
  return date;
}

export function civilKey(date: Date) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function monthTitle(month: string, locale: string) {
  const label = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(civilDate(month));
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}

export function dateTitle(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(civilDate(date));
}

export function axisDateTitle(date: string, locale: string) {
  const formatter = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
  });
  return formatter
    .formatToParts(civilDate(date))
    .filter((part) => part.type === 'day' || part.type === 'month')
    .map((part) => part.value)
    .join('/');
}

export function monthDays(month: string) {
  return Array.from(
    { length: daysInMonth(month) },
    (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`,
  );
}

export function validMonth(month: string) {
  return /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

export function validDate(value: string) {
  const month = value.slice(0, 7);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    validMonth(month) &&
    Number(value.slice(8)) >= 1 &&
    Number(value.slice(8)) <= daysInMonth(month)
  );
}

export function dateInRange(value: string, min?: string, max?: string) {
  return validDate(value) && (!min || value >= min) && (!max || value <= max);
}

export function monthChoices(year: string, min?: string, max?: string) {
  if (!validMonth(`${year}-01`)) return [];
  const firstMonth = min?.slice(0, 7);
  const lastMonth = max?.slice(0, 7);
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    return {
      month,
      disabled:
        (!!firstMonth && month < firstMonth) ||
        (!!lastMonth && month > lastMonth),
    };
  });
}

export function moneyInput(value: string, signed = false) {
  const whole = value.trim().replace(/^−/, '-');
  const magnitude = signed ? whole.replace(/^-/, '') : whole;
  const clean = whole.replace(/[. ,]/g, '');
  if (
    !(
      /^\d+$/.test(magnitude) ||
      /^\d{1,3}([., ])\d{3}(?:\1\d{3})*$/.test(magnitude)
    ) ||
    !Number.isSafeInteger(Number(clean))
  ) {
    throw new DomainError('invalid', 'amount');
  }
  return Number(clean);
}

export function formatMoney(value: number) {
  // Money always uses commas as the thousands separator, in every locale.
  return new Intl.NumberFormat('en-US').format(value);
}

export function displayInput(value: string) {
  return value
    .replace(/[^\d]/g, '')
    .replace(/^0+(?=\d)/, '')
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export type EntryDraft = Omit<EntryInput, 'amount'> & {
  amount: string;
  name: string;
  note: string;
};

export function hasEntryDraftChanges(draft: EntryDraft, initial: EntryDraft) {
  return (
    (displayInput(draft.amount) || '0') !==
      (displayInput(initial.amount) || '0') ||
    draft.kind !== initial.kind ||
    draft.accountId !== initial.accountId ||
    draft.categoryId !== initial.categoryId ||
    draft.occurredOn !== initial.occurredOn ||
    draft.name !== initial.name ||
    draft.note !== initial.note
  );
}
