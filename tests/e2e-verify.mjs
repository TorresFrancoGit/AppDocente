import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const PORT = 3456;
const BASE = `http://127.0.0.1:${PORT}`;

async function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server did not start on ${url} within ${timeoutMs}ms`);
}

async function main() {
  const isWin = process.platform === 'win32';
  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const child = spawn(process.execPath, [nextBin, 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    env: { ...process.env, NEXT_PUBLIC_APP_MODE: 'local' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer(`${BASE}/api/auth/me`);
    console.log('✓ Production server online');

    // 1. Verify all HTML routes & PWA assets return HTTP 200
    const routes = [
      '/',
      '/cursos',
      '/asistencia',
      '/notas',
      '/alertas',
      '/diario',
      '/calendario',
      '/herramientas',
      '/configuracion',
      '/alumnos/st_1',
      '/manifest.webmanifest',
      '/sw.js',
    ];
    for (const route of routes) {
      const res = await fetch(`${BASE}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}, got ${res.status}`);
    }
    console.log(`✓ All ${routes.length} routes & PWA assets returned 200 OK`);

    // 2. Verify /api/local-db disk persistence
    const localGet = await fetch(`${BASE}/api/local-db`);
    assert.equal(localGet.status, 200);
    const localJson = await localGet.json();
    assert.equal(localJson.supported, true);

    const sampleSnap = { schemaVersion: 1, updatedAt: new Date().toISOString(), cycles: [], courses: [] };
    const localPut = await fetch(`${BASE}/api/local-db`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot: sampleSnap }),
    });
    assert.equal(localPut.status, 200);
    const localPutJson = await localPut.json();
    assert.equal(localPutJson.saved, true);
    console.log('✓ Local personal disk storage (/api/local-db) verified');

    // 3. Verify Multi-Teacher Auth + Isolated Cloud Sync
    const uniqueEmail = `profe_${Date.now()}@escuela.edu.ar`;
    const regRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Prof. Prueba', email: uniqueEmail, password: 'Password123' }),
    });
    assert.equal(regRes.status, 201, 'Register should return 201');
    const setCookie = regRes.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('appdocente_session='), 'Session cookie should be set');
    const cookieHeader = setCookie.split(';')[0];

    const meRes = await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: cookieHeader } });
    const meJson = await meRes.json();
    assert.equal(meJson.user?.email, uniqueEmail);

    const syncGet = await fetch(`${BASE}/api/cloud-sync`, { headers: { Cookie: cookieHeader } });
    assert.equal(syncGet.status, 200);
    const syncData = await syncGet.json();
    assert.ok(syncData.snapshot, 'Initial cloud workspace should exist');

    const unauthSync = await fetch(`${BASE}/api/cloud-sync`);
    assert.equal(unauthSync.status, 401, 'Unauthenticated cloud sync must return 401');
    console.log('✓ Multi-teacher Auth + Cloud Sync isolation verified');

    // 4. Verify QR Attendance end-to-end flow
    const qrCreate = await fetch(`${BASE}/api/qr-attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'course_3b_mat',
        courseLabel: '3° B — Matemática',
        date: '2026-04-15',
        students: [
          { id: 'st_1', fullName: 'Acosta, Valentina' },
          { id: 'st_2', fullName: 'Benítez, Mateo' },
        ],
      }),
    });
    assert.equal(qrCreate.status, 201);
    const { session } = await qrCreate.json();
    assert.ok(session?.token);

    const checkinPage = await fetch(`${BASE}/checkin/${session.token}`);
    assert.equal(checkinPage.status, 200);

    const checkinPost = await fetch(`${BASE}/api/qr-attendance/${session.token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: 'st_1' }),
    });
    assert.equal(checkinPost.status, 200);
    const checkinRes = await checkinPost.json();
    assert.deepEqual(checkinRes.session.checkedInStudentIds, ['st_1']);
    console.log('✓ QR Attendance session & student check-in flow verified');

    console.log('\nALL END-TO-END CHECKS PASSED!');
  } finally {
    if (isWin) {
      child.kill();
    } else {
      child.kill('SIGTERM');
    }
    // Clean up temporary test artifacts written in ./data/ during verification
    await fs.rm(path.join(process.cwd(), 'data'), { recursive: true, force: true }).catch(() => {});
    if (stderr.trim()) {
      console.error('Server stderr:', stderr);
    }
  }
}

main().catch((err) => {
  console.error('E2E Verification failed:', err);
  process.exit(1);
});
