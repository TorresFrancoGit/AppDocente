import { NextResponse } from 'next/server';
import {
  isLocalDiskSupported,
  readLocalPersonalSnapshot,
  writeLocalPersonalSnapshot,
} from '@/lib/server/store';
import type { AppDatabaseSnapshot } from '@/types/domain';

export async function GET() {
  if (!isLocalDiskSupported()) {
    return NextResponse.json({ supported: false, snapshot: null });
  }
  const snapshot = await readLocalPersonalSnapshot();
  return NextResponse.json({ supported: true, snapshot });
}

export async function PUT(request: Request) {
  if (!isLocalDiskSupported()) {
    return NextResponse.json({ supported: false, saved: false });
  }
  try {
    const body = (await request.json()) as { snapshot?: AppDatabaseSnapshot };
    if (!body.snapshot || typeof body.snapshot !== 'object') {
      return NextResponse.json({ error: 'Snapshot inválido' }, { status: 400 });
    }
    const saved = await writeLocalPersonalSnapshot(body.snapshot);
    return NextResponse.json({ supported: true, saved });
  } catch {
    return NextResponse.json({ error: 'Error al guardar en disco local' }, { status: 500 });
  }
}
