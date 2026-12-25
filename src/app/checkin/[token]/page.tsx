'use client';

import React, { use, useEffect, useState } from 'react';
import { CheckCircle2, Clock, GraduationCap } from 'lucide-react';
import { Button, Card, Select } from '@/components/ui/Primitives';
import { formatDateES } from '@/lib/utils';
import type { QRAttendanceSession } from '@/types/domain';

export default function QrCheckinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [session, setSession] = useState<QRAttendanceSession | null>(null);
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [studentId, setStudentId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/qr-attendance/${token}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json: { session?: QRAttendanceSession; expired?: boolean; error?: string }) => {
        if (json.session) {
          setSession(json.session);
          setExpired(Boolean(json.expired));
        } else {
          setError(json.error || 'Sesión no válida.');
        }
      })
      .catch(() => setError('No se pudo conectar con el servidor.'))
      .finally(() => setLoading(false));
  }, [token]);

  async function handleCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId) return;
    setError(null);
    const res = await fetch(`/api/qr-attendance/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && json.ok) {
      setSubmitted(true);
    } else {
      setError(json.error || 'Error al registrar asistencia.');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <Card className="w-full max-w-md p-6 space-y-5">
        <div className="text-center space-y-1.5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Registro de Asistencia QR
          </h1>
          {session ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {session.courseLabel} · {formatDateES(session.date)}
            </p>
          ) : null}
        </div>

        {loading ? (
          <p className="text-center text-xs text-slate-500 py-6">Cargando clase...</p>
        ) : error ? (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 p-4 text-center text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : expired ? (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-4 text-center space-y-1">
            <Clock className="h-6 w-6 text-amber-600 mx-auto" />
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              Código QR expirado
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Pedile al docente que te marque manualmente en la lista.
            </p>
          </div>
        ) : submitted ? (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-5 text-center space-y-2">
            <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
            <p className="text-base font-bold text-emerald-900 dark:text-emerald-200">
              ¡Presente registrado!
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Tu docente recibirá tu confirmación en su planilla de asistencia.
            </p>
          </div>
        ) : session ? (
          <form onSubmit={handleCheckin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Buscá y seleccioná tu nombre
              </label>
              <Select
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
              >
                <option value="">— Seleccioná tu apellido y nombre —</option>
                {session.students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" size="lg" className="w-full">
              Confirmar mi presente
            </Button>
          </form>
        ) : null}
      </Card>
    </div>
  );
}
