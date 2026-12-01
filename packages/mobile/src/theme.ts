import { createContext, useContext } from 'react';
import { type TextStyle, useColorScheme } from 'react-native';
import { create } from 'zustand';
import type { Kind } from '@flow/core';

export const palettes = {
  light: {
    bg: '#fcf7f3',
    paper: '#fffdfa',
    surface: '#fffdfa',
    ink: '#392932',
    muted: '#785b66',
    mutedOnTint: '#785b66',
    line: '#ebded9',
    green: '#35684e',
    forest: '#9f3655',
    soft: '#f5e5e7',
    red: '#a63245',
    sand: '#f5e5cf',
    accent: '#9f3655',
    rose: '#9f3655',
    sage: '#6c9677',
    gold: '#d4a56e',
    income: '#35684e',
    expense: '#a63245',
    onAccent: '#ffffff',
    roseTrack: '#ac778e',
  },
  dark: {
    bg: '#21191f',
    paper: '#30242c',
    surface: '#30242c',
    ink: '#f7e9e8',
    muted: '#c6abb5',
    mutedOnTint: '#c6abb5',
    line: '#513d48',
    green: '#a8d7b5',
    forest: '#743047',
    soft: '#4b303e',
    red: '#f1a5ba',
    sand: '#4b392d',
    accent: '#f1a5ba',
    rose: '#f1a5ba',
    sage: '#6c9677',
    gold: '#d4a56e',
    income: '#a8d7b5',
    expense: '#f1a5ba',
    onAccent: '#392932',
    roseTrack: '#ac778e',
  },
};

export type ThemeMode = 'light' | 'dark' | 'system';
export const heroInk = '#ffffff';
export const heroMuted = '#f7e9e8';
export const heroLine = '#be7891';
export const heroFill = '#f1a5ba';

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const type = {
  caption: { fontSize: 11, lineHeight: 15 },
  small: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 21 },
  label: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  section: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  amount: { fontSize: 30, lineHeight: 37, fontWeight: '700' },
} satisfies Record<string, TextStyle>;

export const BrandFontContext = createContext(false);

export function useFontStyle(
  weight?: TextStyle['fontWeight'],
): TextStyle | undefined {
  const loaded = useContext(BrandFontContext);
  if (!loaded) return undefined;
  const numeric = weight === 'bold' ? 700 : Number(weight);
  return {
    fontFamily:
      numeric >= 700
        ? 'FlowInterBold'
        : numeric >= 600
          ? 'FlowInterSemiBold'
          : numeric >= 500
            ? 'FlowInterMedium'
            : 'FlowInterRegular',
    fontWeight: 'normal',
    includeFontPadding: false,
  };
}

export const useUi = create<{
  theme: ThemeMode;
  hidden: boolean;
  month: string;
  entryKind: Kind;
  prefs: Partial<Record<Kind, { accountId: string; categoryId: string }>>;
}>(() => ({
  theme: 'light',
  hidden: false,
  month: '',
  entryKind: 'expense',
  prefs: {},
}));

export function usePalette() {
  const selected = useUi((state) => state.theme);
  const platform = useColorScheme();
  const dark =
    selected === 'dark' || (selected === 'system' && platform === 'dark');
  return { ...palettes[dark ? 'dark' : 'light'], dark };
}
