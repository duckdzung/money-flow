import {
  accountIcon,
  type Category,
  type Settings,
  type Snapshot,
} from '@flow/core';
import type { Label } from './i18n';
import { categoryMeta } from './model';

type IconOption = { icon: string; label: Label; tone?: string };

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

export const categoryIcons = [
  { icon: 'coffee', tone: 'coffee', label: 'coffee' },
  { icon: 'food', tone: 'food', label: 'food' },
  { icon: 'book', tone: 'learn', label: 'learning' },
  { icon: 'home', tone: 'house', label: 'housing' },
  { icon: 'car', tone: 'move', label: 'transport' },
  { icon: 'bag', tone: 'shop', label: 'shopping' },
  { icon: 'health', tone: 'health', label: 'health' },
  { icon: 'travel', tone: 'travel', label: 'travel' },
  { icon: 'bills', tone: 'bills', label: 'billsIcon' },
  { icon: 'salary', tone: 'salary', label: 'salaryIcon' },
  { icon: 'gift', tone: 'gift', label: 'giftIcon' },
  { icon: 'cash', tone: 'currency', label: 'cash' },
  { icon: 'wallet', tone: 'cash', label: 'walletIcon' },
  { icon: 'budget', tone: 'cash', label: 'budget' },
  { icon: 'reports', tone: 'cash', label: 'investmentIcon' },
  { icon: 'repeat', tone: 'cash', label: 'recurring' },
  { icon: 'shield', tone: 'cash', label: 'savingsIcon' },
  { icon: 'layers', tone: 'cash', label: 'general' },
] as const satisfies readonly IconOption[];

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
