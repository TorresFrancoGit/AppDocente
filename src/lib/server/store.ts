import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import type { AppDatabaseSnapshot, AuthUser, QRAttendanceSession } from '@/types/domain';

interface StoredUserRecord extends AuthUser {
  passwordHash: string;
}

interface LocalCloudFileShape {
  users: StoredUserRecord[];
  workspaces: Record<string, AppDatabaseSnapshot>;
  qrSessions: Record<string, QRAttendanceSession>;
}

// Memory fallback for read-only serverless environments when DATABASE_URL is not yet configured
const globalStore = globalThis as unknown as {
  __appDocenteFallbackStore?: LocalCloudFileShape;
};

function getMemoryFallback(): LocalCloudFileShape {
  if (!globalStore.__appDocenteFallbackStore) {
    globalStore.__appDocenteFallbackStore = {
      users: [],
      workspaces: {},
      qrSessions: {},
    };
  }
  return globalStore.__appDocenteFallbackStore;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const LOCAL_PERSONAL_FILE = path.join(DATA_DIR, 'appdocente-personal.json');
const LOCAL_CLOUD_FILE = path.join(DATA_DIR, 'cloud-store.json');

let pgInitialized = false;

function getNeonClient() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return neon(url);
}

async function ensurePgTables() {
  const sql = getNeonClient();
  if (!sql || pgInitialized) return sql;
  await sql`
    CREATE TABLE IF NOT EXISTS appdocente_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS appdocente_workspaces (
      user_id TEXT PRIMARY KEY REFERENCES appdocente_users(id) ON DELETE CASCADE,
      snapshot JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS appdocente_qr_sessions (
      token TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL
    )
  `;
  pgInitialized = true;
  return sql;
}

async function readCloudFile(): Promise<LocalCloudFileShape> {
  try {
    const raw = await fs.readFile(LOCAL_CLOUD_FILE, 'utf8');
    return JSON.parse(raw) as LocalCloudFileShape;
  } catch {
    return getMemoryFallback();
  }
}

async function writeCloudFile(data: LocalCloudFileShape): Promise<void> {
  globalStore.__appDocenteFallbackStore = data;
  if (process.env.VERCEL === '1') return;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(LOCAL_CLOUD_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Fallback remains in memory if FS is read-only
  }
}

// ---------- Personal Local Disk Persistence ----------

export function isLocalDiskSupported(): boolean {
  return process.env.VERCEL !== '1';
}

export async function readLocalPersonalSnapshot(): Promise<AppDatabaseSnapshot | null> {
  if (!isLocalDiskSupported()) return null;
  try {
    const raw = await fs.readFile(LOCAL_PERSONAL_FILE, 'utf8');
    return JSON.parse(raw) as AppDatabaseSnapshot;
  } catch {
    return null;
  }
}

export async function writeLocalPersonalSnapshot(
  snapshot: AppDatabaseSnapshot
): Promise<boolean> {
  if (!isLocalDiskSupported()) return false;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(LOCAL_PERSONAL_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

// ---------- Multi-Teacher Cloud Users & Workspaces ----------

export async function findUserByEmail(email: string): Promise<StoredUserRecord | null> {
  const normalized = email.trim().toLowerCase();
  const sql = await ensurePgTables();
  if (sql) {
    const rows = await sql`
      SELECT id, email, name, password_hash, created_at
      FROM appdocente_users
      WHERE LOWER(email) = ${normalized}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
      passwordHash: String(row.password_hash),
      createdAt: String(row.created_at),
    };
  }

  const store = await readCloudFile();
  return store.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
}

export async function createUser(record: StoredUserRecord): Promise<AuthUser> {
  const sql = await ensurePgTables();
  if (sql) {
    await sql`
      INSERT INTO appdocente_users (id, email, name, password_hash, created_at)
      VALUES (${record.id}, ${record.email.toLowerCase()}, ${record.name}, ${record.passwordHash}, ${record.createdAt})
    `;
    return {
      id: record.id,
      email: record.email.toLowerCase(),
      name: record.name,
      createdAt: record.createdAt,
    };
  }

  const store = await readCloudFile();
  store.users.push({ ...record, email: record.email.toLowerCase() });
  await writeCloudFile(store);
  return {
    id: record.id,
    email: record.email.toLowerCase(),
    name: record.name,
    createdAt: record.createdAt,
  };
}

export async function getUserWorkspace(
  userId: string
): Promise<AppDatabaseSnapshot | null> {
  const sql = await ensurePgTables();
  if (sql) {
    const rows = await sql`
      SELECT snapshot
      FROM appdocente_workspaces
      WHERE user_id = ${userId}
      LIMIT 1
    `;
    if (!rows[0]) return null;
    return rows[0].snapshot as AppDatabaseSnapshot;
  }

  const store = await readCloudFile();
  return store.workspaces[userId] ?? null;
}

export async function saveUserWorkspace(
  userId: string,
  snapshot: AppDatabaseSnapshot
): Promise<void> {
  const sql = await ensurePgTables();
  if (sql) {
    await sql`
      INSERT INTO appdocente_workspaces (user_id, snapshot, updated_at)
      VALUES (${userId}, ${JSON.stringify(snapshot)}::jsonb, NOW())
      ON CONFLICT (user_id)
      DO UPDATE SET snapshot = EXCLUDED.snapshot, updated_at = NOW()
    `;
    return;
  }

  const store = await readCloudFile();
  store.workspaces[userId] = snapshot;
  await writeCloudFile(store);
}

// ---------- QR Attendance Sessions ----------

export async function saveQrSession(session: QRAttendanceSession): Promise<void> {
  const sql = await ensurePgTables();
  if (sql) {
    await sql`
      INSERT INTO appdocente_qr_sessions (token, payload, expires_at)
      VALUES (${session.token}, ${JSON.stringify(session)}::jsonb, ${session.expiresAt})
      ON CONFLICT (token)
      DO UPDATE SET payload = EXCLUDED.payload, expires_at = EXCLUDED.expires_at
    `;
    return;
  }

  const store = await readCloudFile();
  store.qrSessions[session.token] = session;
  await writeCloudFile(store);
}

export async function getQrSession(token: string): Promise<QRAttendanceSession | null> {
  const sql = await ensurePgTables();
  if (sql) {
    const rows = await sql`
      SELECT payload
      FROM appdocente_qr_sessions
      WHERE token = ${token}
      LIMIT 1
    `;
    if (!rows[0]) return null;
    return rows[0].payload as QRAttendanceSession;
  }

  const store = await readCloudFile();
  return store.qrSessions[token] ?? null;
}

export function getStorageBackendInfo() {
  return {
    hasPostgres: Boolean(process.env.DATABASE_URL),
    isVercel: process.env.VERCEL === '1',
    defaultMode: (process.env.NEXT_PUBLIC_APP_MODE === 'cloud' ? 'cloud' : 'local') as
      | 'local'
      | 'cloud',
  };
}
