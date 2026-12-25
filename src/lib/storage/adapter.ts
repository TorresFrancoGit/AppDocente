import type { AppDatabaseSnapshot, AppMode } from '@/types/domain';
import {
  containsLegacyDemoData,
  createEmptySnapshot,
  normalizeSnapshotCycles,
} from '@/lib/seed';
import { idbDeleteSnapshot, idbLoadSnapshot, idbSaveSnapshot } from './indexeddb';

export interface StorageResult {
  snapshot: AppDatabaseSnapshot;
  synced: boolean;
  source: 'disk' | 'cloud' | 'indexeddb' | 'init';
}

export interface StorageAdapter {
  readonly mode: AppMode;
  readonly namespace: string;
  load(): Promise<StorageResult>;
  save(snapshot: AppDatabaseSnapshot): Promise<{ synced: boolean }>;
  reset?(): Promise<AppDatabaseSnapshot>;
}

/**
 * Local Personal Mode:
 * 1) Persists instantly in IndexedDB (offline-first in browser/PWA).
 * 2) Syncs with /api/local-db when running locally on Node.js (`npm run dev:local`),
 *    keeping a real personal file on disk (`./data/appdocente-personal.json`).
 */
export class LocalPersonalAdapter implements StorageAdapter {
  readonly mode: AppMode = 'local';
  readonly namespace = 'local_personal';

  async load(): Promise<StorageResult> {
    await idbDeleteSnapshot('demo_public');

    const rawIdb = await idbLoadSnapshot(this.namespace);
    const localIdb =
      rawIdb && !containsLegacyDemoData(rawIdb.data)
        ? { ...rawIdb, data: normalizeSnapshotCycles(rawIdb.data) }
        : null;

    if (rawIdb && !localIdb) {
      await idbDeleteSnapshot(this.namespace);
    }

    try {
      const res = await fetch('/api/local-db', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as {
          supported?: boolean;
          snapshot?: AppDatabaseSnapshot | null;
        };
        if (json.supported && json.snapshot && !containsLegacyDemoData(json.snapshot)) {
          const normalizedDisk = normalizeSnapshotCycles(json.snapshot);
          if (
            !localIdb ||
            new Date(normalizedDisk.updatedAt).getTime() >=
              new Date(localIdb.data.updatedAt).getTime()
          ) {
            await idbSaveSnapshot(this.namespace, normalizedDisk, false);
            return { snapshot: normalizedDisk, synced: true, source: 'disk' };
          }
          await this.pushToDisk(localIdb.data);
          return { snapshot: localIdb.data, synced: true, source: 'indexeddb' };
        }
      }
    } catch {
      // Offline or serverless deployment without local disk persistence
    }

    if (localIdb) {
      await idbSaveSnapshot(this.namespace, localIdb.data, false);
      return { snapshot: localIdb.data, synced: true, source: 'indexeddb' };
    }

    const initial = createEmptySnapshot();
    await idbSaveSnapshot(this.namespace, initial, false);
    await this.pushToDisk(initial);
    return { snapshot: initial, synced: true, source: 'init' };
  }

  private async pushToDisk(snapshot: AppDatabaseSnapshot): Promise<boolean> {
    try {
      const res = await fetch('/api/local-db', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async save(snapshot: AppDatabaseSnapshot): Promise<{ synced: boolean }> {
    await idbSaveSnapshot(this.namespace, snapshot, false);
    const diskOk = await this.pushToDisk(snapshot);
    return { synced: diskOk || true };
  }

  async reset(): Promise<AppDatabaseSnapshot> {
    const fresh = createEmptySnapshot();
    await idbSaveSnapshot(this.namespace, fresh, false);
    await this.pushToDisk(fresh);
    return fresh;
  }
}

/**
 * Cloud Multi-Teacher Mode (Vercel):
 * Offline-first with IndexedDB + automatic synchronization to `/api/cloud-sync`
 * isolated strictly by authenticated teacher account.
 */
export class CloudSyncAdapter implements StorageAdapter {
  readonly mode: AppMode = 'cloud';
  readonly namespace: string;

  constructor(userId: string) {
    this.namespace = `cloud_${userId}`;
  }

  async load(): Promise<StorageResult> {
    const rawIdb = await idbLoadSnapshot(this.namespace);
    const localIdb = rawIdb
      ? { ...rawIdb, data: normalizeSnapshotCycles(rawIdb.data) }
      : null;

    try {
      const res = await fetch('/api/cloud-sync', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as { snapshot: AppDatabaseSnapshot | null };
        if (json.snapshot) {
          const normalizedCloud = normalizeSnapshotCycles(json.snapshot);
          if (
            localIdb?.pendingCloudSync &&
            new Date(localIdb.data.updatedAt).getTime() >
              new Date(normalizedCloud.updatedAt).getTime()
          ) {
            const pushed = await this.pushToCloud(localIdb.data);
            await idbSaveSnapshot(this.namespace, localIdb.data, !pushed);
            return { snapshot: localIdb.data, synced: pushed, source: 'indexeddb' };
          }
          await idbSaveSnapshot(this.namespace, normalizedCloud, false);
          return { snapshot: normalizedCloud, synced: true, source: 'cloud' };
        }
      }
    } catch {
      if (localIdb) {
        return { snapshot: localIdb.data, synced: false, source: 'indexeddb' };
      }
    }

    if (localIdb) {
      const pushed = await this.pushToCloud(localIdb.data);
      return { snapshot: localIdb.data, synced: pushed, source: 'indexeddb' };
    }

    const empty = createEmptySnapshot();
    await idbSaveSnapshot(this.namespace, empty, false);
    await this.pushToCloud(empty);
    return { snapshot: empty, synced: true, source: 'init' };
  }

  private async pushToCloud(snapshot: AppDatabaseSnapshot): Promise<boolean> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return false;
    }
    try {
      const res = await fetch('/api/cloud-sync', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async save(snapshot: AppDatabaseSnapshot): Promise<{ synced: boolean }> {
    const synced = await this.pushToCloud(snapshot);
    await idbSaveSnapshot(this.namespace, snapshot, !synced);
    return { synced };
  }
}

export function createStorageAdapter(mode: AppMode, userId?: string): StorageAdapter {
  if (mode === 'cloud' && userId) return new CloudSyncAdapter(userId);
  return new LocalPersonalAdapter();
}
