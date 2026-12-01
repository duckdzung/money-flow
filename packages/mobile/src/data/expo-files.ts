import { randomUUID } from 'expo-crypto';
import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';
import type { FlowFiles } from './service';

const shareGraceMs = 10 * 60 * 1000;

function shareCache(): Directory {
  return new Directory(Paths.cache, 'flow-exports');
}

function remove(file: Directory | File): void {
  try {
    if (file.exists) file.delete();
  } catch {
    // Cache cleanup must not mask the result of picking or sharing.
  }
}

export function cleanExpiredExports(): void {
  try {
    const cache = shareCache();
    if (!cache.exists) return;
    const expiresBefore = Date.now() - shareGraceMs;
    for (const entry of cache.list()) {
      if (!(entry instanceof Directory)) continue;
      const { modificationTime } = entry.info();
      if (modificationTime !== undefined && modificationTime < expiresBefore)
        remove(entry);
    }
  } catch {
    // Only disposable artifacts in the dedicated cache are touched.
  }
}

export const expoFiles: FlowFiles = {
  async pickBackupFile() {
    // Providers may label JSON as an unknown binary or plain-text document.
    const result = await getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) return null;
    const file = new File(result.assets[0].uri);
    return { read: () => file.text(), remove: () => remove(file) };
  },

  async shareFile(name, contents, mimeType) {
    if (!(await isAvailableAsync())) throw new Error('Sharing unavailable');
    const folder = new Directory(shareCache(), randomUUID());
    let shared = false;
    try {
      folder.create({ intermediates: true });
      const file = new File(folder, name);
      file.create();
      await file.write(contents);
      await shareAsync(file.uri, {
        mimeType,
        UTI:
          mimeType === 'application/json'
            ? 'public.json'
            : 'public.comma-separated-values-text',
      });
      shared = true;
    } finally {
      // Android can resolve when the chooser returns, before the recipient
      // opens the granted URI. Allow a grace period and sweep on next launch.
      if (shared && Platform.OS === 'android')
        setTimeout(() => remove(folder), shareGraceMs);
      else remove(folder);
    }
  },
};
