import { accountIconKey } from '../domain/account-icon';
import {
  compareText,
  dateValue,
  DomainError,
  firstDueOn,
  id,
  integer,
  nextMonth,
  recurrenceDate,
  requireValue,
  safe,
} from '../domain/primitives';
import {
  timestamp,
  validateBackup,
  validateCommandSnapshot,
  validateLedger,
  validateSettings,
} from '../domain/validation';
import type {
  Account,
  AccountInput,
  Category,
  CategoryInput,
  Command,
  CommandContext,
  CommandSession,
  EntryInput,
  Id,
  MutationCommand,
  RecurringInput,
  RecurringIssue,
  RecurringRule,
  Snapshot,
  SnapshotRepository,
  Transaction,
  UndoToken,
} from '../domain/types';
import { accountBalance } from './queries';

type UndoData =
  | { kind: 'update'; previous: Transaction; expectedRevision: number }
  | {
      kind: 'delete';
      previous: Transaction;
      occurrence: { ruleId: Id; dueOn: string } | null;
    };

function get<T extends { id: Id }>(list: T[], key: Id, field: string): T {
  const item = list.find(({ id }) => id === key);
  requireValue(item, field, 'not-found');
  return item;
}

function replace<T>(list: T[], previous: T, next: T) {
  list[list.indexOf(previous)] = next;
}

function insert<T extends { id: Id }>(list: T[], value: T) {
  requireValue(!list.some(({ id }) => id === value.id), 'id', 'conflict');
  list.push(value);
}

function activeAccount(snapshot: Snapshot, key: Id): Account {
  const account = get(snapshot.accounts, key, 'accountId');
  requireValue(account.archivedAt === null, 'accountId', 'archived');
  return account;
}

function availableCategory(snapshot: Snapshot, category: Category): boolean {
  return (
    category.archivedAt === null &&
    (category.parentId === null ||
      snapshot.categories.some(
        ({ id, archivedAt }) => id === category.parentId && archivedAt === null,
      ))
  );
}

function activeCategory(snapshot: Snapshot, key: Id): Category {
  const category = get(snapshot.categories, key, 'categoryId');
  requireValue(availableCategory(snapshot, category), 'categoryId', 'archived');
  return category;
}

function setAccountIcon(snapshot: Snapshot, id: Id, icon: string | undefined) {
  if (icon === undefined) return;
  requireValue(typeof icon === 'string', 'icon');
  snapshot.settings[accountIconKey(id)] = icon;
}

function addAccount(
  snapshot: Snapshot,
  input: AccountInput,
  context: CommandContext,
) {
  const account: Account = {
    name: input.name,
    openingBalance: input.openingBalance,
    openedOn: input.openedOn,
    id: id(context.newId()),
    archivedAt: null,
    createdAt: context.now,
    updatedAt: context.now,
  };
  insert(snapshot.accounts, account);
  setAccountIcon(snapshot, account.id, input.icon);
}

function addCategory(
  snapshot: Snapshot,
  input: CategoryInput,
  context: CommandContext,
) {
  const parentId = input.parentId ?? null;
  if (parentId !== null) activeCategory(snapshot, parentId);
  insert(snapshot.categories, {
    ...input,
    id: id(context.newId()),
    parentId,
    archivedAt: null,
    icon: input.icon ?? null,
    color: input.color ?? null,
  });
}

function entryValues(input: Omit<EntryInput, 'occurredOn'>) {
  return {
    accountId: input.accountId,
    categoryId: input.categoryId,
    kind: input.kind,
    amount: input.amount,
    name: input.name ?? '',
    note: input.note ?? '',
  };
}

function transactionFrom(
  entry: EntryInput,
  context: CommandContext,
  transactionId = id(context.newId()),
): Transaction {
  return {
    ...entryValues(entry),
    occurredOn: entry.occurredOn,
    id: transactionId,
    createdAt: context.now,
    updatedAt: context.now,
    revision: 1,
  };
}

function validateEntry(
  snapshot: Snapshot,
  entry: EntryInput,
  context: CommandContext,
  retainedCategoryId?: Id,
  retainedDate?: string,
) {
  const account = activeAccount(snapshot, entry.accountId);
  const category =
    entry.categoryId === retainedCategoryId
      ? get(snapshot.categories, entry.categoryId, 'categoryId')
      : activeCategory(snapshot, entry.categoryId);
  requireValue(category.kind === entry.kind, 'kind');
  const occurredOn = dateValue(entry.occurredOn, 'occurredOn');
  requireValue(
    occurredOn >= account.openedOn &&
      (occurredOn <= context.today || occurredOn === retainedDate),
    'occurredOn',
  );
  integer(entry.amount, 'amount', 1);
}

function editTransaction(
  snapshot: Snapshot,
  previous: Transaction,
  entry: EntryInput,
  context: CommandContext,
  trustedPrior?: Transaction,
) {
  activeAccount(snapshot, previous.accountId);
  validateEntry(
    snapshot,
    entry,
    context,
    trustedPrior?.categoryId ?? previous.categoryId,
    trustedPrior?.occurredOn ?? previous.occurredOn,
  );
  const updated: Transaction = {
    ...previous,
    ...entryValues(entry),
    occurredOn: entry.occurredOn,
    revision: safe(BigInt(previous.revision) + 1n, 'revision'),
    updatedAt: context.now,
  };
  replace(snapshot.transactions, previous, updated);
  return updated;
}

function undoTransaction(
  snapshot: Snapshot,
  token: UndoData,
  context: CommandContext,
) {
  const { previous } = token;
  if (token.kind === 'update') {
    const current = get(snapshot.transactions, previous.id, 'transactionId');
    requireValue(
      current.revision === token.expectedRevision,
      'revision',
      'conflict',
    );
    editTransaction(snapshot, current, previous, context, previous);
  } else {
    requireValue(
      !snapshot.transactions.some(({ id }) => id === previous.id),
      'transactionId',
      'conflict',
    );
    validateEntry(
      snapshot,
      previous,
      context,
      previous.categoryId,
      previous.occurredOn,
    );
    if (token.occurrence !== null) {
      const { ruleId, dueOn } = token.occurrence;
      const occurrence = snapshot.recurringOccurrences.find(
        (claim) => claim.ruleId === ruleId && claim.dueOn === dueOn,
      );
      requireValue(
        occurrence?.status === 'posted' && occurrence.transactionId === null,
        'occurrence',
        'conflict',
      );
      replace(snapshot.recurringOccurrences, occurrence, {
        ...occurrence,
        transactionId: previous.id,
      });
    }
    insert(snapshot.transactions, {
      ...previous,
      revision: safe(BigInt(previous.revision) + 1n, 'revision'),
      updatedAt: context.now,
    });
  }
  return previous;
}

function ruleValues(snapshot: Snapshot, input: RecurringInput) {
  activeAccount(snapshot, input.accountId);
  const category = activeCategory(snapshot, input.categoryId);
  requireValue(category.kind === input.kind, 'kind');
  integer(input.amount, 'amount', 1);
  const startsOn = dateValue(input.startsOn, 'startsOn');
  const endsOn =
    input.endsOn == null ? null : dateValue(input.endsOn, 'endsOn');
  requireValue(endsOn === null || endsOn >= startsOn, 'endsOn');
  return {
    ...entryValues(input),
    startsOn,
    endsOn,
    anchorDay: input.anchorDay,
  };
}

function editedCursor(
  snapshot: Snapshot,
  previous: RecurringRule,
  input: RecurringInput,
) {
  if (
    input.startsOn === previous.startsOn &&
    input.anchorDay === previous.anchorDay
  ) {
    return previous.nextDueOn;
  }
  const last = snapshot.recurringOccurrences
    .filter(({ ruleId }) => ruleId === previous.id)
    .map(({ dueOn }) => dueOn)
    .sort()
    .at(-1);
  const floor =
    last === undefined ? input.startsOn : `${nextMonth(last.slice(0, 7))}-01`;
  return firstDueOn(
    input.startsOn > floor ? input.startsOn : floor,
    input.anchorDay,
  );
}

function dueIssue(
  snapshot: Snapshot,
  rule: RecurringRule,
): RecurringIssue['reason'] | null {
  const account = snapshot.accounts.find(({ id }) => id === rule.accountId);
  if (account === undefined || account.archivedAt !== null)
    return 'unavailable-account';
  const category = snapshot.categories.find(({ id }) => id === rule.categoryId);
  if (
    category === undefined ||
    category.kind !== rule.kind ||
    !availableCategory(snapshot, category)
  ) {
    return 'unavailable-category';
  }
  return rule.nextDueOn < account.openedOn ? 'before-opening' : null;
}

function catchUp(
  snapshot: Snapshot,
  context: CommandContext,
): RecurringIssue[] {
  const issues: RecurringIssue[] = [];
  const claims = new Set(
    snapshot.recurringOccurrences.map(
      ({ ruleId, dueOn }) => `${ruleId}:${dueOn}`,
    ),
  );
  while (true) {
    let due: RecurringRule | undefined;
    for (const rule of snapshot.recurringRules) {
      if (
        rule.status !== 'active' ||
        rule.nextDueOn > context.today ||
        (rule.endsOn !== null && rule.nextDueOn > rule.endsOn)
      )
        continue;
      if (
        due === undefined ||
        rule.nextDueOn < due.nextDueOn ||
        (rule.nextDueOn === due.nextDueOn && compareText(rule.id, due.id) < 0)
      )
        due = rule;
    }
    if (due === undefined) break;
    const dueOn = due.nextDueOn;
    const claim = `${due.id}:${dueOn}`;
    const nextDueOn = recurrenceDate(
      nextMonth(dueOn.slice(0, 7)),
      due.anchorDay,
    );
    let reason = claims.has(claim) ? null : dueIssue(snapshot, due);
    if (reason === null && !claims.has(claim)) {
      const entry = transactionFrom({ ...due, occurredOn: dueOn }, context);
      insert(snapshot.transactions, entry);
      try {
        validateLedger(snapshot);
        snapshot.recurringOccurrences.push({
          ruleId: due.id,
          dueOn,
          status: 'posted',
          transactionId: entry.id,
        });
        claims.add(claim);
      } catch (error) {
        if (!(error instanceof DomainError) || error.code !== 'overflow')
          throw error;
        snapshot.transactions.pop();
        reason = 'overflow';
      }
    }
    if (reason !== null) {
      issues.push({ ruleId: due.id, dueOn, reason });
      replace(snapshot.recurringRules, due, { ...due, status: 'paused' });
    } else {
      replace(snapshot.recurringRules, due, { ...due, nextDueOn });
    }
  }
  return issues;
}

function mutate(
  current: Snapshot,
  command: Command,
  context: CommandContext,
  trustedUndo?: UndoData,
) {
  dateValue(context.today, 'today');
  timestamp(context.now, 'now');
  const snapshot: Snapshot = {
    accounts: [...current.accounts],
    categories: [...current.categories],
    transactions: [...current.transactions],
    adjustments: [...current.adjustments],
    budgetVersions: [...current.budgetVersions],
    recurringRules: [...current.recurringRules],
    recurringOccurrences: [...current.recurringOccurrences],
    settings: { ...current.settings },
  };
  let undo: UndoData | null = null;
  let restoredEntry: Transaction | undefined;
  let issues: RecurringIssue[] = [];

  switch (command.type) {
    case 'onboard':
      requireValue(
        current.settings.onboarded !== true && current.accounts.length === 0,
        'onboarded',
        'conflict',
      );
      snapshot.settings = {
        ...snapshot.settings,
        ...command.settings,
        onboarded: true,
      };
      addAccount(snapshot, command.account, context);
      for (const category of command.categories ?? [])
        addCategory(snapshot, category, context);
      break;
    case 'settings.update': {
      const settings = validateSettings(command.settings);
      requireValue(!Object.hasOwn(settings, 'onboarded'), 'settings.onboarded');
      snapshot.settings = { ...snapshot.settings, ...settings };
      break;
    }
    case 'account.create':
      addAccount(snapshot, command.account, context);
      break;
    case 'account.edit': {
      const account = get(snapshot.accounts, command.id, 'accountId');
      const {
        name = account.name,
        openedOn = account.openedOn,
        openingBalance = account.openingBalance,
        icon,
      } = command.changes;
      requireValue(
        account.archivedAt === null ||
          (openedOn === account.openedOn &&
            openingBalance === account.openingBalance),
        'accountId',
        'archived',
      );
      replace(snapshot.accounts, account, {
        ...account,
        name,
        openedOn,
        openingBalance,
        updatedAt: context.now,
      });
      setAccountIcon(snapshot, account.id, icon);
      break;
    }
    case 'account.adjust': {
      const account = activeAccount(snapshot, command.id);
      const target = integer(command.target, 'target');
      const currentBalance = accountBalance(
        snapshot,
        account.id,
        context.today,
      );
      const delta = safe(BigInt(target) - BigInt(currentBalance), 'delta');
      if (delta !== 0) {
        insert(snapshot.adjustments, {
          id: id(context.newId()),
          accountId: account.id,
          delta,
          effectiveOn: context.today,
          note: command.note ?? '',
          createdAt: context.now,
        });
      }
      break;
    }
    case 'account.archive':
    case 'account.reactivate': {
      const account = get(snapshot.accounts, command.id, 'accountId');
      if (command.type === 'account.archive') {
        requireValue(
          accountBalance(snapshot, account.id, context.today) === 0,
          'balance',
          'nonzero-balance',
        );
      }
      const archivedAt =
        command.type === 'account.archive'
          ? (account.archivedAt ?? context.now)
          : null;
      replace(snapshot.accounts, account, {
        ...account,
        archivedAt,
        updatedAt: context.now,
      });
      break;
    }
    case 'category.create':
      addCategory(snapshot, command.category, context);
      break;
    case 'category.edit': {
      const category = get(snapshot.categories, command.id, 'categoryId');
      const {
        name = category.name,
        icon = category.icon,
        color = category.color,
      } = command.changes;
      replace(snapshot.categories, category, {
        ...category,
        name,
        icon,
        color,
      });
      break;
    }
    case 'category.archive': {
      const category = get(snapshot.categories, command.id, 'categoryId');
      snapshot.categories = snapshot.categories.map((row) =>
        row.id === category.id || row.parentId === category.id
          ? { ...row, archivedAt: row.archivedAt ?? context.now }
          : row,
      );
      break;
    }
    case 'category.reassign': {
      const from = get(snapshot.categories, command.fromId, 'fromId');
      const to = activeCategory(snapshot, command.toId);
      requireValue(from.kind === to.kind && from.id !== to.id, 'toId');
      for (const entry of snapshot.transactions) {
        if (entry.categoryId === from.id) {
          editTransaction(
            snapshot,
            entry,
            { ...entry, categoryId: to.id },
            context,
          );
        }
      }
      break;
    }
    case 'transaction.create': {
      const transactionId = id(command.id ?? context.newId());
      requireValue(
        !snapshot.transactions.some((entry) => entry.id === transactionId),
        'transactionId',
        'conflict',
      );
      validateEntry(snapshot, command.entry, context);
      insert(
        snapshot.transactions,
        transactionFrom(command.entry, context, transactionId),
      );
      break;
    }
    case 'transaction.edit': {
      const previous = get(snapshot.transactions, command.id, 'transactionId');
      requireValue(
        previous.revision === command.expectedRevision,
        'revision',
        'conflict',
      );
      const updated = editTransaction(
        snapshot,
        previous,
        command.entry,
        context,
      );
      undo = {
        kind: 'update',
        previous: { ...previous },
        expectedRevision: updated.revision,
      };
      break;
    }
    case 'transaction.delete': {
      const previous = get(snapshot.transactions, command.id, 'transactionId');
      requireValue(
        previous.revision === command.expectedRevision,
        'revision',
        'conflict',
      );
      activeAccount(snapshot, previous.accountId);
      const occurrence = snapshot.recurringOccurrences.find(
        ({ transactionId }) => transactionId === previous.id,
      );
      if (occurrence !== undefined) {
        replace(snapshot.recurringOccurrences, occurrence, {
          ...occurrence,
          transactionId: null,
        });
      }
      snapshot.transactions = snapshot.transactions.filter(
        ({ id }) => id !== previous.id,
      );
      undo = {
        kind: 'delete',
        previous: { ...previous },
        occurrence:
          occurrence === undefined
            ? null
            : { ruleId: occurrence.ruleId, dueOn: occurrence.dueOn },
      };
      break;
    }
    case 'transaction.undo':
      requireValue(trustedUndo, 'undoToken', 'conflict');
      restoredEntry = undoTransaction(snapshot, trustedUndo, context);
      break;
    case 'budget.set': {
      const category = activeCategory(snapshot, command.categoryId);
      requireValue(
        category.kind === 'expense' && category.parentId === null,
        'categoryId',
      );
      const effectiveMonth = context.today.slice(0, 7);
      snapshot.budgetVersions = snapshot.budgetVersions.filter(
        (version) =>
          version.categoryId !== category.id ||
          version.effectiveMonth !== effectiveMonth,
      );
      snapshot.budgetVersions.push({
        categoryId: category.id,
        effectiveMonth,
        limitAmount: command.limitAmount,
      });
      break;
    }
    case 'recurring.create': {
      const rule = ruleValues(snapshot, command.rule);
      const nextDueOn = firstDueOn(rule.startsOn, rule.anchorDay);
      requireValue(
        nextDueOn >= activeAccount(snapshot, rule.accountId).openedOn,
        'nextDueOn',
      );
      insert(snapshot.recurringRules, {
        ...rule,
        id: id(context.newId()),
        nextDueOn,
        status: 'active',
      });
      break;
    }
    case 'recurring.edit': {
      const previous = get(snapshot.recurringRules, command.id, 'ruleId');
      requireValue(previous.status !== 'archived', 'ruleId', 'archived');
      const rule = ruleValues(snapshot, command.rule);
      const nextDueOn = editedCursor(snapshot, previous, command.rule);
      requireValue(
        nextDueOn >= activeAccount(snapshot, rule.accountId).openedOn,
        'nextDueOn',
      );
      replace(snapshot.recurringRules, previous, {
        ...previous,
        ...rule,
        nextDueOn,
      });
      break;
    }
    case 'recurring.pause':
    case 'recurring.resume':
    case 'recurring.archive': {
      const rule = get(snapshot.recurringRules, command.id, 'ruleId');
      const status =
        command.type === 'recurring.pause'
          ? 'paused'
          : command.type === 'recurring.resume'
            ? 'active'
            : 'archived';
      requireValue(
        status === 'archived' || rule.status !== 'archived',
        'ruleId',
        'archived',
      );
      if (status === 'active') {
        const account = activeAccount(snapshot, rule.accountId);
        activeCategory(snapshot, rule.categoryId);
        requireValue(rule.nextDueOn >= account.openedOn, 'nextDueOn');
      }
      replace(snapshot.recurringRules, rule, { ...rule, status });
      break;
    }
    case 'recurring.catchUp':
      issues = catchUp(snapshot, context);
      break;
    default:
      requireValue(false, 'command');
  }

  return {
    snapshot: validateCommandSnapshot(
      snapshot,
      context.today,
      current,
      restoredEntry,
    ),
    undo,
    issues,
  };
}

/** Pure reducer for isolated snapshots. Live writers must use a shared command session. */
export function applyCommand(
  snapshot: Snapshot,
  command: MutationCommand,
  context: CommandContext,
) {
  const outcome = mutate(snapshot, command, context);
  return { snapshot: outcome.snapshot, issues: outcome.issues };
}

/** One instance per live dataset; command and restore commits share this FIFO. */
export function createCommandSession(
  repository: SnapshotRepository,
): CommandSession {
  let generation = Symbol('dataset');
  let liveUndo: { token: UndoToken; data: UndoData } | null = null;
  let tail = Promise.resolve();

  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const pending = tail.then(work);
    tail = pending.then(
      () => undefined,
      () => undefined,
    );
    return pending;
  }

  return {
    getGeneration: () => generation,
    submit(command, context, submittedGeneration = generation) {
      return enqueue(async () => {
        const result = await repository.write((current) => {
          requireValue(
            submittedGeneration === generation,
            'datasetGeneration',
            'conflict',
          );
          let trustedUndo: UndoData | undefined;
          if (command.type === 'transaction.undo') {
            requireValue(
              liveUndo !== null && command.token === liveUndo.token,
              'undoToken',
              'conflict',
            );
            trustedUndo = liveUndo.data;
          }
          const { snapshot, ...result } = mutate(
            current,
            command,
            context,
            trustedUndo,
          );
          return { snapshot, result };
        });
        const undo =
          result.undo === null ? null : (Object.freeze({}) as UndoToken);
        if (result.undo !== null && undo !== null) {
          liveUndo = { token: undo, data: result.undo };
        } else if (command.type === 'transaction.undo') {
          liveUndo = null;
        }
        return { undo, issues: result.issues };
      });
    },
    restore(candidate, today) {
      return enqueue(async () => {
        const update = () => ({
          snapshot: validateBackup(candidate, today),
          result: undefined,
        });
        if (repository.writeRestore) {
          await repository.writeRestore(update);
        } else {
          await repository.write(update);
        }
        generation = Symbol('dataset');
        liveUndo = null;
      });
    },
  };
}
