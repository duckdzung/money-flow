import { openFlowDatabase } from '@flow/database';
import { randomUUID } from 'expo-crypto';
import { cleanExpiredExports, expoFiles } from './expo-files';
import { createFlowService, type FlowService } from './service';

export type { FlowService, PreparedBackup } from './service';

let opening: Promise<FlowService> | undefined;

/** Open once per app process, including concurrent callers during startup. */
export function openFlowService(): Promise<FlowService> {
  opening ??= openFlowDatabase()
    .then(async ({ repository, session }) => {
      const service = createFlowService({
        repository,
        session,
        now: () => new Date(),
        newId: randomUUID,
        files: expoFiles,
      });
      cleanExpiredExports();
      // Reading and recovery stay available after a failed catch-up write.
      // The service records the failure for the next read and resume can retry.
      await service.catchUp().catch(() => undefined);
      return service;
    })
    .catch((error: unknown) => {
      opening = undefined;
      throw error;
    });
  return opening;
}
