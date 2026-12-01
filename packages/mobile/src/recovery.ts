import {
  DomainError,
  type DatasetGeneration,
  type Settings,
  type UndoToken,
} from '@flow/core';

export function readPreferences(settings: Settings) {
  const legacyPrivacy = settings.privacy;
  const nested =
    legacyPrivacy !== null &&
    typeof legacyPrivacy === 'object' &&
    !Array.isArray(legacyPrivacy)
      ? legacyPrivacy.hideAmounts
      : undefined;
  return {
    locale:
      settings.locale === 'en' || settings.locale === 'vi'
        ? settings.locale
        : settings.language === 'en'
          ? 'en'
          : 'vi',
    theme:
      settings.theme === 'dark' || settings.theme === 'system'
        ? settings.theme
        : 'light',
    privacy:
      typeof legacyPrivacy === 'boolean'
        ? legacyPrivacy
        : typeof nested === 'boolean'
          ? nested
          : settings.hideAmounts === true,
  } as const;
}

/** An already-active app may have resumed while its database was opening. */
export function observeActivation(
  readState: () => string | null,
  subscribe: (listener: (state: string | null) => void) => { remove(): void },
  onActive: () => void,
) {
  let active = false;
  const update = (state: string | null) => {
    const next = state === 'active';
    if (active === next) return;
    active = next;
    if (active) onActive();
  };
  const subscription = subscribe(update);
  update(readState());
  return () => subscription.remove();
}

export function canRetryUndo(
  error: unknown,
  tokenGeneration: DatasetGeneration,
  currentGeneration: DatasetGeneration | undefined,
) {
  // The repository rejects only without a commit; core keeps the token on
  // infrastructure failures and reports unusable capabilities as DomainError.
  return (
    currentGeneration === tokenGeneration && !(error instanceof DomainError)
  );
}

export type UndoNotice = { undo: UndoToken; generation: DatasetGeneration };
