import { NextResponse } from 'next/server';
import { saveQrSession } from '@/lib/server/store';
import { generateId } from '@/lib/utils';
import type { QRAttendanceSession } from '@/types/domain';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      courseId?: string;
      courseLabel?: string;
      date?: string;
      durationMinutes?: number;
      students?: { id: string; fullName: string }[];
    };

    if (!body.courseId || !body.date || !Array.isArray(body.students)) {
      return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
    }

    const durationMinutes = Math.max(5, Math.min(180, body.durationMinutes ?? 20));
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMinutes * 60_000).toISOString();

    const session: QRAttendanceSession = {
      token: generateId('qr'),
      courseId: body.courseId,
      courseLabel: body.courseLabel || 'Curso',
      date: body.date,
      expiresAt,
      students: body.students,
      checkedInStudentIds: [],
      createdAt: now.toISOString(),
    };

    await saveQrSession(session);
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    console.error('QR session error:', err);
    return NextResponse.json({ error: 'No se pudo generar la sesión QR' }, { status: 500 });
  }
}
