import {
  createBackup,
  DomainError,
  validateBackup,
  type Backup,
  type CivilDate,
  type Command,
  type CommandContext,
  type CommandResult,
  type CommandSession,
  type DatasetGeneration,
  type RecurringIssue,
  type Snapshot,
  type SnapshotRepository,
} from '@flow/core';
import { transactionsCsv } from './csv';

export interface PreparedBackup {
  readonly preview: {
    readonly accountCount: number;
    readonly transactionCount: number;
  };
}

export interface FlowService {
  read(): Promise<{
    snapshot: Snapshot;
    generation: DatasetGeneration;
    today: CivilDate;
    issues: RecurringIssue[];
    /** An infrastructure failure, distinct from issues for paused rules. */
    catchUpFailed?: boolean;
  }>;
  /**
   * Do not mutate a queued command. Creates must supply one preallocated ID
   * per intent. Never replay acknowledged or ambiguous writes.
   */
  submit(
    command: Command,
    generation: DatasetGeneration,
  ): Promise<CommandResult>;
  newId(): string;
  catchUp(): Promise<RecurringIssue[]>;
  pickBackup(): Promise<PreparedBackup | null>;
  /** A committed restore resolves even if catch-up fails; see read().catchUpFailed. */
  restoreBackup(prepared: PreparedBackup): Promise<void>;
  shareBackup(): Promise<void>;
  shareTransactionsCsv(): Promise<void>;
}

export interface FlowFiles {
  pickBackupFile(): Promise<{
    read(): Promise<string>;
    remove(): void | Promise<void>;
  } | null>;
  shareFile(
    name: string,
    contents: string,
    mimeType: 'application/json' | 'text/csv',
  ): Promise<void>;
}

interface FlowDependencies {
  repository: SnapshotRepository;
  session: CommandSession;
  now(): Date;
  newId(): string;
  files: FlowFiles;
}

export function localCivilDate(date: Date): CivilDate {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createFlowService(deps: FlowDependencies): FlowService {
  const { repository, session, files } = deps;
  const issues = new Map<string, RecurringIssue>();
  let catchUpFailed = false;
  let activePick: symbol | undefined;
  let activePreview:
    | {
        token: PreparedBackup;
        candidate: Backup;
        generation: DatasetGeneration;
      }
    | undefined;
  let tail = Promise.resolve();

  // Also fence reads against the interval between SQLite commit and the
  // command session publishing its new generation on a successful restore.
  function sequential<T>(operation: () => Promise<T>): Promise<T> {
    const next = tail.then(operation);
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  function context(): CommandContext {
    const date = deps.now();
    return {
      today: localCivilDate(date),
      now: date.toISOString(),
      newId: () => deps.newId(),
    };
  }

  function checkGeneration(generation: DatasetGeneration): void {
    if (generation !== session.getGeneration())
      throw new DomainError('conflict', 'datasetGeneration');
  }

  function currentIssues(): RecurringIssue[] {
    return [...issues.values()].map((issue) => ({ ...issue }));
  }

  async function submit(
    command: Command,
    generation: DatasetGeneration,
  ): Promise<CommandResult> {
    checkGeneration(generation);
    if (command.type === 'transaction.create' && command.id === undefined)
      throw new DomainError('invalid', 'transactionId');
    try {
      const result = await session.submit(command, context(), generation);
      switch (command.type) {
        case 'recurring.edit':
        case 'recurring.resume':
        case 'recurring.archive':
          issues.delete(command.id);
          break;
        case 'recurring.catchUp':
          catchUpFailed = false;
          for (const issue of result.issues)
            issues.set(issue.ruleId, { ...issue });
          break;
      }
      return result;
    } catch (error) {
      if (command.type === 'recurring.catchUp') catchUpFailed = true;
      throw error;
    }
  }

  async function runCatchUp(): Promise<RecurringIssue[]> {
    await submit({ type: 'recurring.catchUp' }, session.getGeneration());
    return currentIssues();
  }

  const service: FlowService = {
    read: () =>
      sequential(async () => {
        const generation = session.getGeneration();
        const snapshot = await repository.read();
        checkGeneration(generation);
        return {
          snapshot,
          generation,
          today: localCivilDate(deps.now()),
          issues: currentIssues(),
          catchUpFailed,
        };
      }),

    submit: (command, generation) =>
      sequential(() => submit(command, generation)),

    newId: () => deps.newId(),

    catchUp: () => sequential(runCatchUp),

    async pickBackup() {
      const pick = Symbol();
      activePick = pick;
      activePreview = undefined;
      const generation = session.getGeneration();
      const file = await files.pickBackupFile();
      if (file === null) return null;
      let contents: string;
      try {
        contents = await file.read();
      } finally {
        try {
          await file.remove();
        } catch {
          // Failure to remove a temporary copy must not hide the real outcome.
        }
      }
      return sequential(async () => {
        checkGeneration(generation);
        if (activePick !== pick)
          throw new DomainError('conflict', 'backupPreview');
        let parsed: unknown;
        try {
          parsed = JSON.parse(contents.replace(/^\uFEFF/, ''));
        } catch {
          throw new DomainError('invalid', 'backup');
        }
        const snapshot = validateBackup(parsed, localCivilDate(deps.now()));
        const token = Object.freeze({
          preview: Object.freeze({
            accountCount: snapshot.accounts.length,
            transactionCount: snapshot.transactions.length,
          }),
        });
        activePreview = {
          token,
          candidate: createBackup(snapshot),
          generation,
        };
        return token;
      });
    },

    restoreBackup: (prepared) =>
      sequential(async () => {
        if (activePreview?.token !== prepared)
          throw new DomainError('conflict', 'backupPreview');
        const { generation, candidate } = activePreview;
        checkGeneration(generation);
        await session.restore(candidate, localCivilDate(deps.now()));
        activePreview = undefined;
        issues.clear();
        catchUpFailed = false;
        // Stay in this service queue slot, but use a separate session write
        // on the new generation. A rejected catch-up cannot undo the restore.
        await runCatchUp().catch(() => undefined);
      }),

    async shareBackup() {
      const { snapshot, today } = await service.read();
      await files.shareFile(
        `flow-backup-${today}.json`,
        JSON.stringify(createBackup(snapshot)),
        'application/json',
      );
    },

    async shareTransactionsCsv() {
      const { snapshot, today } = await service.read();
      await files.shareFile(
        `flow-transactions-${today}.csv`,
        transactionsCsv(snapshot),
        'text/csv',
      );
    },
  };
  return service;
}
