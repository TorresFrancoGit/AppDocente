import { NextResponse } from 'next/server';
import { hashPassword, setSessionCookie } from '@/lib/server/auth';
import { createUser, findUserByEmail, saveUserWorkspace } from '@/lib/server/store';
import { createEmptySnapshot } from '@/lib/seed';
import { generateId } from '@/lib/utils';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
    };
    const name = body.name?.trim() || '';
    const email = body.email?.trim().toLowerCase() || '';
    const password = body.password || '';

    if (name.length < 2) {
      return NextResponse.json(
        { error: 'Ingresá tu nombre completo (mínimo 2 caracteres).' },
        { status: 400 }
      );
    }
    if (!email.includes('@') || email.length < 5) {
      return NextResponse.json({ error: 'Ingresá un correo electrónico válido.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'La contraseña debe tener al menos 6 caracteres.' },
        { status: 400 }
      );
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: 'Ya existe una cuenta registrada con ese correo.' },
        { status: 409 }
      );
    }

    const user = await createUser({
      id: generateId('usr'),
      email,
      name,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    });

    const initialSnapshot = createEmptySnapshot(name);
    initialSnapshot.profile.email = email;
    await saveUserWorkspace(user.id, initialSnapshot);

    await setSessionCookie(user);
    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'No se pudo crear la cuenta.' }, { status: 500 });
  }
}
