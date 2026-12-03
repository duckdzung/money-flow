import {
  accountIcon,
  normalizeSearch,
  type Category,
  type Kind,
  type Settings,
  type Snapshot,
} from '@flow/core';
import type { Label } from './i18n';
import { categoryMeta } from './model';

type IconOption = { icon: string; label: Label; tone?: string };
export type CategoryIconOption = IconOption & { tone: string };

export const accountIcons = [
  { icon: 'cash', label: 'cash' },
  { icon: 'wallet', label: 'walletIcon' },
  { icon: 'bills', label: 'bankIcon' },
  { icon: 'shield', label: 'savingsIcon' },
  { icon: 'budget', label: 'sharedAccountIcon' },
  { icon: 'reports', label: 'investmentIcon' },
  { icon: 'salary', label: 'salaryIcon' },
  { icon: 'home', label: 'householdIcon' },
  { icon: 'travel', label: 'travel' },
  { icon: 'gift', label: 'giftIcon' },
] as const satisfies readonly IconOption[];

export const categoryIconGroups: readonly {
  label: Label;
  options: readonly CategoryIconOption[];
}[] = [
  {
    label: 'categoryIconsDaily',
    options: [
      { icon: 'food', tone: 'food', label: 'food' },
      { icon: 'coffee', tone: 'coffee', label: 'coffee' },
      { icon: 'groceries', tone: 'food', label: 'groceriesIcon' },
      { icon: 'bag', tone: 'shop', label: 'shopping' },
    ],
  },
  {
    label: 'categoryIconsTravel',
    options: [
      { icon: 'parking', tone: 'move', label: 'parkingIcon' },
      { icon: 'car', tone: 'move', label: 'transport' },
      { icon: 'fuel', tone: 'bills', label: 'fuelIcon' },
      { icon: 'travel', tone: 'travel', label: 'travel' },
    ],
  },
  {
    label: 'categoryIconsLeisure',
    options: [
      { icon: 'sports', tone: 'food', label: 'sportsIcon' },
      { icon: 'games', tone: 'learn', label: 'gamesIcon' },
      { icon: 'pets', tone: 'food', label: 'petsIcon' },
      { icon: 'gift', tone: 'gift', label: 'giftIcon' },
    ],
  },
  {
    label: 'categoryIconsFamily',
    options: [
      { icon: 'home', tone: 'house', label: 'housing' },
      { icon: 'health', tone: 'health', label: 'health' },
      { icon: 'bills', tone: 'bills', label: 'billsIcon' },
      { icon: 'book', tone: 'learn', label: 'learning' },
    ],
  },
  {
    label: 'categoryIconsMoney',
    options: [
      { icon: 'salary', tone: 'salary', label: 'salaryIcon' },
      { icon: 'cash', tone: 'currency', label: 'cash' },
      { icon: 'wallet', tone: 'travel', label: 'walletIcon' },
      { icon: 'reports', tone: 'learn', label: 'investmentIcon' },
    ],
  },
  {
    label: 'other',
    options: [
      { icon: 'layers', tone: 'cash', label: 'general' },
      { icon: 'budget', tone: 'cash', label: 'budget' },
      { icon: 'repeat', tone: 'cash', label: 'recurring' },
      { icon: 'shield', tone: 'cash', label: 'savingsIcon' },
    ],
  },
];

export const categoryIcons = categoryIconGroups.flatMap(
  ({ options }) => options,
);

export function suggestCategoryIcons(
  kind: Kind,
  name: string,
  t: (label: Label) => string,
) {
  const query = normalizeSearch(name);
  const labels = (option: CategoryIconOption) => {
    const label = normalizeSearch(t(option.label));
    return label.length >= 3 && ` ${query} `.includes(` ${label} `);
  };
  const parking = /\b(?:giu xe|gui xe|parking)\b/.test(query);
  const defaults =
    kind === 'income'
      ? ['salary', 'cash', 'gift', 'reports']
      : ['food', 'car', 'bag', 'sports'];
  const matches = categoryIcons.filter(labels).map(({ icon }) => icon);
  const nearby =
    parking && kind === 'expense' ? ['parking', 'fuel', 'car', 'sports'] : [];
  return [...new Set([...nearby, ...matches, ...defaults])]
    .slice(0, 4)
    .flatMap((icon) => {
      const option = categoryIconOption(icon);
      return option ? [option] : [];
    });
}

export function accountGlyph(settings: Settings, id: string) {
  const stored = accountIcon(settings, id);
  return accountIcons.find(({ icon }) => icon === stored)?.icon ?? 'cash';
}

export function categoryIconOption(icon: string) {
  const aliases: Partial<Record<string, string>> = {
    books: 'book',
    housing: 'home',
    transport: 'car',
    shop: 'bag',
  };
  const canonical = Object.hasOwn(aliases, icon) ? aliases[icon] : icon;
  return categoryIcons.find((option) => option.icon === canonical);
}

export function categoryVisual(category?: Category, fallback = 'layers') {
  // The original seeded income category used the cash glyph before salary art was available.
  return {
    icon:
      category?.kind === 'income' &&
      category.icon === 'cash' &&
      category.color === 'cash'
        ? 'salary'
        : (category?.icon ?? fallback),
    tone: category?.color,
  };
}

export function categoryPickerVisual(snapshot: Snapshot, id: string) {
  const { category, parent } = categoryMeta(snapshot, id);
  return categoryVisual(category?.icon ? category : parent);
}
