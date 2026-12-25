import Dexie, { type Table } from 'dexie';
import type { AppDatabaseSnapshot } from '@/types/domain';

interface StoredSnapshotRow {
  namespace: string;
  updatedAt: string;
  data: AppDatabaseSnapshot;
  pendingCloudSync?: boolean;
}

class AppDocenteDexie extends Dexie {
  snapshots!: Table<StoredSnapshotRow, string>;

  constructor() {
    super('AppDocenteDB');
    this.version(1).stores({
      snapshots: 'namespace, updatedAt',
    });
  }
}

let dbInstance: AppDocenteDexie | null = null;

function getBrowserDb(): AppDocenteDexie | null {
  if (typeof window === 'undefined') return null;
  if (!dbInstance) {
    dbInstance = new AppDocenteDexie();
  }
  return dbInstance;
}

export async function idbLoadSnapshot(
  namespace: string
): Promise<{ data: AppDatabaseSnapshot; pendingCloudSync: boolean } | null> {
  const db = getBrowserDb();
  if (!db) return null;
  try {
    const row = await db.snapshots.get(namespace);
    if (!row) return null;
    return {
      data: row.data,
      pendingCloudSync: Boolean(row.pendingCloudSync),
    };
  } catch {
    return null;
  }
}

export async function idbSaveSnapshot(
  namespace: string,
  data: AppDatabaseSnapshot,
  pendingCloudSync = false
): Promise<void> {
  const db = getBrowserDb();
  if (!db) return;
  try {
    await db.snapshots.put({
      namespace,
      updatedAt: data.updatedAt,
      data,
      pendingCloudSync,
    });
  } catch {
    // Ignore quota/private-mode errors gracefully
  }
}

export async function idbDeleteSnapshot(namespace: string): Promise<void> {
  const db = getBrowserDb();
  if (!db) return;
  try {
    await db.snapshots.delete(namespace);
  } catch {
    // Ignore
  }
}
