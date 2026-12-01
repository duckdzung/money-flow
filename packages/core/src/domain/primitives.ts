import type { CivilDate, Id, Month, Snapshot } from './types';

export class DomainError extends Error {
  constructor(
    public readonly code:
      | 'invalid'
      | 'not-found'
      | 'conflict'
      | 'archived'
      | 'nonzero-balance'
      | 'overflow',
    public readonly field: string,
  ) {
    super(`${code}: ${field}`);
    this.name = 'DomainError';
  }
}

export function requireValue(
  valid: unknown,
  field: string,
  code: DomainError['code'] = 'invalid',
): asserts valid {
  if (!valid) throw new DomainError(code, field);
}

export function integer(
  value: unknown,
  field: string,
  min = -Number.MAX_SAFE_INTEGER,
): number {
  requireValue(
    typeof value === 'number' && Number.isSafeInteger(value) && value >= min,
    field,
  );
  return value;
}

export function safe(value: bigint, field = 'amount'): number {
  const result = Number(value);
  requireValue(Number.isSafeInteger(result), field, 'overflow');
  return result;
}

export function checkedSum(values: Iterable<number>): number {
  let sum = 0n;
  for (const value of values) sum += BigInt(integer(value, 'amount'));
  return safe(sum);
}

export function id(value: unknown, field = 'id'): Id {
  requireValue(
    typeof value === 'string' &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value),
    field,
  );
  return value;
}

export function monthValue(value: unknown, field = 'month'): Month {
  requireValue(
    typeof value === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(value) &&
      !value.startsWith('0000'),
    field,
  );
  return value;
}

export function daysInMonth(month: Month): number {
  monthValue(month);
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5));
  if (number === 2)
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(number) ? 30 : 31;
}

export function dateValue(value: unknown, field = 'date'): CivilDate {
  requireValue(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
    field,
  );
  const month = monthValue(value.slice(0, 7), field);
  const day = Number(value.slice(8));
  requireValue(day >= 1 && day <= daysInMonth(month), field);
  return value;
}

export function nextMonth(month: Month): Month {
  monthValue(month);
  if (month.endsWith('-12')) {
    return monthValue(
      `${String(Number(month.slice(0, 4)) + 1).padStart(4, '0')}-01`,
    );
  }
  return `${month.slice(0, 4)}-${String(Number(month.slice(5)) + 1).padStart(2, '0')}`;
}

export function recurrenceDate(month: Month, anchorDay: number): CivilDate {
  integer(anchorDay, 'anchorDay', 1);
  requireValue(anchorDay <= 31, 'anchorDay');
  return `${month}-${String(Math.min(daysInMonth(month), anchorDay)).padStart(2, '0')}`;
}

export function firstDueOn(onOrAfter: CivilDate, anchorDay: number): CivilDate {
  const month = dateValue(onOrAfter).slice(0, 7);
  const due = recurrenceDate(month, anchorDay);
  return due >= onOrAfter ? due : recurrenceDate(nextMonth(month), anchorDay);
}

export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function emptySnapshot(): Snapshot {
  return {
    accounts: [],
    categories: [],
    transactions: [],
    adjustments: [],
    budgetVersions: [],
    recurringRules: [],
    recurringOccurrences: [],
    settings: {},
  };
}
