import { type CommandSession, type SnapshotRepository } from '@flow/core';
import { openDatabaseAsync } from 'expo-sqlite';
import { type Bind, type SQLiteConnection } from './connection';
import { openSQLiteRepository } from './repository';

async function openConnection(name: string): Promise<SQLiteConnection> {
  // A private handle avoids Expo's shared connection/DevTools registry, including for staging.
  const db = await openDatabaseAsync(name, { useNewConnection: true });
  return {
    exec: (sql) => db.execAsync(sql),
    isInTransaction: () => db.isInTransactionAsync(),
    async run(sql, params) {
      await db.runAsync(sql, params);
    },
    async all(sql, params = []) {
      const statement = await db.prepareAsync(sql);
      try {
        const cursor =
          await statement.executeForRawResultAsync<Record<string, Bind>>(
            params,
          );
        return await cursor.getAllAsync();
      } finally {
        await statement.finalizeAsync();
      }
    },
    close: () => db.closeAsync(),
  };
}

interface FlowDatabase {
  repository: SnapshotRepository;
  session: CommandSession;
  close(): Promise<void>;
}

let opening: Promise<FlowDatabase> | undefined;
let closing: Promise<void> | undefined;

/** One live command session per app-private database. Use `session` for every write. */
export async function openFlowDatabase(): Promise<FlowDatabase> {
  if (closing) {
    await closing;
    return openFlowDatabase();
  }
  if (!opening) {
    opening = (async () => {
      const connection = await openConnection('flow.sqlite');
      const live = await openSQLiteRepository(connection, () =>
        openConnection(':memory:'),
      );
      let closed: Promise<void> | undefined;
      return {
        repository: live.repository,
        session: live.session,
        close() {
          if (!closed) {
            closed = live.close().then(() => {
              closing = undefined;
              opening = undefined;
            });
            closing = closed;
          }
          return closed;
        },
      };
    })().catch((error: unknown) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}
