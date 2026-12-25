import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import { getStorageBackendInfo } from '@/lib/server/store';

export async function GET() {
  const user = await getSessionUser();
  const backend = getStorageBackendInfo();
  return NextResponse.json({ user, backend });
}
