export type Id = string;
export type CivilDate = string;
export type Month = string;
export type Timestamp = string;
export type Kind = 'income' | 'expense';
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type Settings = Record<string, JsonValue>;

export interface Account {
  id: Id;
  name: string;
  openingBalance: number;
  openedOn: CivilDate;
  archivedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Category {
  id: Id;
  name: string;
  kind: Kind;
  parentId: Id | null;
  archivedAt: Timestamp | null;
  icon: string | null;
  color: string | null;
}

export interface EntryInput {
  accountId: Id;
  categoryId: Id;
  kind: Kind;
  amount: number;
  name?: string;
  note?: string;
  occurredOn: CivilDate;
}

export interface Transaction extends Required<EntryInput> {
  id: Id;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  revision: number;
}

export interface BalanceAdjustment {
  id: Id;
  accountId: Id;
  delta: number;
  effectiveOn: CivilDate;
  note: string;
  createdAt: Timestamp;
}

export interface BudgetVersion {
  categoryId: Id;
  effectiveMonth: Month;
  limitAmount: number;
}

export interface RecurringInput extends Omit<EntryInput, 'occurredOn'> {
  anchorDay: number;
  startsOn: CivilDate;
  endsOn?: CivilDate | null;
}

export interface RecurringRule extends Required<RecurringInput> {
  id: Id;
  nextDueOn: CivilDate;
  status: 'active' | 'paused' | 'archived';
}

export interface RecurringOccurrence {
  ruleId: Id;
  dueOn: CivilDate;
  status: 'posted' | 'skipped';
  transactionId: Id | null;
}

export interface Snapshot {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  adjustments: BalanceAdjustment[];
  budgetVersions: BudgetVersion[];
  recurringRules: RecurringRule[];
  recurringOccurrences: RecurringOccurrence[];
  settings: Settings;
}

export interface SnapshotRepository {
  read(): Promise<Snapshot>;
  /** Invoke update once inside the atomic write. Resolve after commit; rejection means no commit. */
  write<T>(
    update: (snapshot: Snapshot) => { snapshot: Snapshot; result: T },
  ): Promise<T>;
  /** Same atomic guarantees as write, with optional adapter-side restore staging. */
  writeRestore?(
    update: (snapshot: Snapshot) => { snapshot: Snapshot; result: void },
  ): Promise<void>;
}

export interface AccountInput {
  name: string;
  openingBalance: number;
  openedOn: CivilDate;
  icon?: string;
}

export interface CategoryInput {
  name: string;
  kind: Kind;
  parentId?: Id | null;
  icon?: string | null;
  color?: string | null;
}

export interface CommandContext {
  today: CivilDate;
  now: Timestamp;
  newId: () => Id;
}

declare const undoBrand: unique symbol;
export type UndoToken = { readonly [undoBrand]: true };
export type DatasetGeneration = symbol;

export type MutationCommand =
  | {
      type: 'onboard';
      account: AccountInput;
      settings?: Settings;
      categories?: CategoryInput[];
    }
  | { type: 'settings.update'; settings: Settings }
  | { type: 'account.create'; account: AccountInput }
  | {
      type: 'account.edit';
      id: Id;
      changes: Partial<AccountInput>;
    }
  | { type: 'account.adjust'; id: Id; target: number; note?: string }
  | { type: 'account.archive' | 'account.reactivate'; id: Id }
  | { type: 'category.create'; category: CategoryInput }
  | {
      type: 'category.edit';
      id: Id;
      changes: Partial<Pick<Category, 'name' | 'icon' | 'color'>>;
    }
  | { type: 'category.archive'; id: Id }
  | { type: 'category.reassign'; fromId: Id; toId: Id }
  | { type: 'transaction.create'; entry: EntryInput; id?: Id }
  | {
      type: 'transaction.edit';
      id: Id;
      expectedRevision: number;
      entry: EntryInput;
    }
  | { type: 'transaction.delete'; id: Id; expectedRevision: number }
  | { type: 'budget.set'; categoryId: Id; limitAmount: number }
  | { type: 'recurring.create'; rule: RecurringInput }
  | { type: 'recurring.edit'; id: Id; rule: RecurringInput }
  | {
      type: 'recurring.pause' | 'recurring.resume' | 'recurring.archive';
      id: Id;
    }
  | { type: 'recurring.catchUp' };

export type Command =
  MutationCommand | { type: 'transaction.undo'; token: UndoToken };

export interface RecurringIssue {
  ruleId: Id;
  dueOn: CivilDate;
  reason:
    | 'unavailable-account'
    | 'unavailable-category'
    | 'before-opening'
    | 'overflow';
}

export interface CommandResult {
  undo: UndoToken | null;
  issues: RecurringIssue[];
}

export interface CommandSession {
  getGeneration(): DatasetGeneration;
  submit(
    command: Command,
    context: CommandContext,
    generation?: DatasetGeneration,
  ): Promise<CommandResult>;
  restore(candidate: unknown, today: CivilDate): Promise<void>;
}
