import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import { getUserWorkspace, saveUserWorkspace } from '@/lib/server/store';
import type { AppDatabaseSnapshot } from '@/types/domain';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }
  const snapshot = await getUserWorkspace(user.id);
  return NextResponse.json({ snapshot });
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }
  try {
    const body = (await request.json()) as { snapshot?: AppDatabaseSnapshot };
    if (!body.snapshot) {
      return NextResponse.json({ error: 'Snapshot requerido' }, { status: 400 });
    }
    await saveUserWorkspace(user.id, body.snapshot);
    return NextResponse.json({ ok: true, updatedAt: body.snapshot.updatedAt });
  } catch (err) {
    console.error('Cloud sync save error:', err);
    return NextResponse.json({ error: 'Error al sincronizar' }, { status: 500 });
  }
}
