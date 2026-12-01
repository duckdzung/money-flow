import type { Id, Settings } from './types';

export function accountIconKey(id: Id): string {
  return `accountIcon:${id}`;
}

export function accountIcon(settings: Settings, id: Id): string | undefined {
  const icon = settings[accountIconKey(id)];
  return typeof icon === 'string' ? icon : undefined;
}
