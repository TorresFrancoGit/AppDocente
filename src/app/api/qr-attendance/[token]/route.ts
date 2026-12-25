import { NextResponse } from 'next/server';
import { getQrSession, saveQrSession } from '@/lib/server/store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const session = await getQrSession(token);
  if (!session) {
    return NextResponse.json({ error: 'Sesión QR no encontrada' }, { status: 404 });
  }
  const expired = new Date(session.expiresAt).getTime() < Date.now();
  return NextResponse.json({ session, expired });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const session = await getQrSession(token);
  if (!session) {
    return NextResponse.json({ error: 'Sesión QR no encontrada' }, { status: 404 });
  }
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    return NextResponse.json({ error: 'El código QR ya expiró.' }, { status: 410 });
  }

  try {
    const body = (await request.json()) as { studentId?: string };
    const studentId = body.studentId?.trim();
    if (!studentId || !session.students.some((s) => s.id === studentId)) {
      return NextResponse.json({ error: 'Alumno no encontrado en este curso.' }, { status: 400 });
    }

    if (!session.checkedInStudentIds.includes(studentId)) {
      session.checkedInStudentIds.push(studentId);
      await saveQrSession(session);
    }

    return NextResponse.json({ ok: true, session });
  } catch {
    return NextResponse.json({ error: 'Error al registrar asistencia' }, { status: 500 });
  }
}
