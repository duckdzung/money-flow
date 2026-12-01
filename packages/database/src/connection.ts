export type Bind = string | number | null;

/** Positional results preserve the column order required by Drizzle's SQLite proxy. */
export interface SQLiteConnection {
  exec(sql: string): Promise<void>;
  run(sql: string, params: Bind[]): Promise<void>;
  all(sql: string, params?: Bind[]): Promise<unknown[][]>;
  isInTransaction?(): Promise<boolean>;
  close(): Promise<void>;
}

export async function inTransaction<T>(
  db: SQLiteConnection,
  begin: 'BEGIN' | 'BEGIN IMMEDIATE',
  work: () => Promise<T>,
  onRollbackFailure?: (error: unknown) => void,
): Promise<T> {
  await db.exec(begin);
  try {
    const result = await work();
    await db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      await db.exec('ROLLBACK');
    } catch (rollbackError) {
      // SQLite can already have rolled back the whole transaction on a statement error.
      const stillActive = await db.isInTransaction?.().catch(() => true);
      if (stillActive !== false) onRollbackFailure?.(rollbackError);
    }
    throw error;
  }
}
