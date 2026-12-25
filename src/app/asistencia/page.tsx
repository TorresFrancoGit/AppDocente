'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import {
  CheckCheck,
  ClipboardCheck,
  Download,
  ExternalLink,
  QrCode,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
} from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import { calculateAttendanceSummary } from '@/lib/calculations';
import { exportCourseAttendanceExcel } from '@/lib/export/excel';
import { formatDateES, sortStudentsAlpha, studentFullName, todayISO } from '@/lib/utils';
import type { AttendanceStatus, QRAttendanceSession } from '@/types/domain';

const STATUS_BUTTONS: {
  value: AttendanceStatus;
  short: string;
  label: string;
  activeClass: string;
}[] = [
  {
    value: 'presente',
    short: 'P',
    label: 'Presente',
    activeClass: 'bg-emerald-600 text-white border-emerald-600',
  },
  {
    value: 'ausente',
    short: 'A',
    label: 'Ausente',
    activeClass: 'bg-rose-600 text-white border-rose-600',
  },
  {
    value: 'tardanza',
    short: 'T',
    label: 'Tardanza',
    activeClass: 'bg-amber-500 text-white border-amber-500',
  },
  {
    value: 'justificado',
    short: 'J',
    label: 'Justificado',
    activeClass: 'bg-sky-600 text-white border-sky-600',
  },
];

function AttendanceContent() {
  const searchParams = useSearchParams();
  const initialCourse = searchParams.get('curso');

  const {
    data,
    cycleCourses,
    isReadOnly,
    setSingleAttendance,
    markAllPresent,
    clearAttendanceForDate,
    applyQrCheckins,
    toast,
  } = useApp();

  const [courseId, setCourseId] = useState<string>(
    initialCourse || cycleCourses[0]?.id || ''
  );
  const [date, setDate] = useState<string>(todayISO());
  const [tab, setTab] = useState<'tomar' | 'resumen'>('tomar');
  const [periodFilter, setPeriodFilter] = useState<string>('all');

  // QR Attendance modal state
  const [qrOpen, setQrOpen] = useState(false);
  const [qrSession, setQrSession] = useState<QRAttendanceSession | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState(false);

  const course = useMemo(
    () => cycleCourses.find((c) => c.id === courseId) || cycleCourses[0] || null,
    [cycleCourses, courseId]
  );

  useEffect(() => {
    setPeriodFilter('all');
  }, [course?.id]);

  const coursePeriods = useMemo(
    () =>
      course
        ? data.periods.filter((p) => p.courseId === course.id).sort((a, b) => a.order - b.order)
        : [],
    [data.periods, course]
  );

  const activeStudents = useMemo(
    () =>
      course
        ? sortStudentsAlpha(
            data.students.filter((s) => s.courseId === course.id && s.status === 'activo')
          )
        : [],
    [data.students, course]
  );

  const dayRecordMap = useMemo(() => {
    const map = new Map<string, { status: AttendanceStatus; reason?: string }>();
    if (!course) return map;
    for (const r of data.attendance) {
      if (r.courseId === course.id && r.date === date) {
        map.set(r.studentId, { status: r.status, reason: r.reason });
      }
    }
    return map;
  }, [data.attendance, course, date]);

  const recordedDates = useMemo(() => {
    if (!course) return [];
    return Array.from(
      new Set(data.attendance.filter((a) => a.courseId === course.id).map((a) => a.date))
    ).sort((a, b) => b.localeCompare(a));
  }, [data.attendance, course]);

  const dayCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let tardy = 0;
    let justified = 0;
    for (const st of activeStudents) {
      const rec = dayRecordMap.get(st.id);
      if (rec?.status === 'presente') present++;
      else if (rec?.status === 'ausente') absent++;
      else if (rec?.status === 'tardanza') tardy++;
      else if (rec?.status === 'justificado') justified++;
    }
    return { present, absent, tardy, justified };
  }, [activeStudents, dayRecordMap]);

  async function generateQrSession() {
    if (!course) return;
    if (activeStudents.length === 0) {
      toast('Primero cargá alumnos en este curso para generar un QR.', 'info');
      return;
    }
    setQrLoading(true);
    setQrOpen(true);
    try {
      const res = await fetch('/api/qr-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: course.id,
          courseLabel: `${course.yearDivision} — ${course.subject} (${course.school})`,
          date,
          durationMinutes: 25,
          students: activeStudents.map((s) => ({
            id: s.id,
            fullName: studentFullName(s),
          })),
        }),
      });
      const json = (await res.json()) as { session?: QRAttendanceSession };
      if (json.session) {
        setQrSession(json.session);
        const url = `${window.location.origin}/checkin/${json.session.token}`;
        setQrUrl(url);
        const dataUrl = await QRCode.toDataURL(url, { width: 260, margin: 2 });
        setQrDataUrl(dataUrl);
      }
    } catch {
      toast('No se pudo generar el código QR.', 'error');
    } finally {
      setQrLoading(false);
    }
  }

  async function refreshQrSession() {
    if (!qrSession) return;
    try {
      const res = await fetch(`/api/qr-attendance/${qrSession.token}`, { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as { session: QRAttendanceSession };
        setQrSession(json.session);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!qrOpen || !qrSession) return;
    const interval = setInterval(refreshQrSession, 4000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrOpen, qrSession?.token]);

  const selectedPeriod = coursePeriods.find((p) => p.id === periodFilter);

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Asistencia</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pase de lista ágil en 1 clic, regla de tardanzas, pase QR y cálculo automático de
              porcentajes.
            </p>
          </div>
          {course ? (
            <div className="flex flex-wrap items-center gap-2">
              {!isReadOnly ? (
                <Button size="sm" variant="outline" onClick={generateQrSession}>
                  <QrCode className="h-4 w-4 text-teal-600" /> Pase con QR
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportCourseAttendanceExcel(course, activeStudents, data.attendance)
                }
              >
                <Download className="h-4 w-4" /> Excel (.xlsx)
              </Button>
            </div>
          ) : null}
        </div>

        {!course ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Primero creá un curso"
            description="Necesitás al menos un curso con alumnos para comenzar a registrar asistencia."
            action={
              <Link href="/cursos">
                <Button>Ir a Cursos</Button>
              </Link>
            }
          />
        ) : (
          <>
            {/* Course & Date Bar */}
            <Card className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Curso
                  </label>
                  <Select value={course.id} onChange={(e) => setCourseId(e.target.value)}>
                    {cycleCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.yearDivision} — {c.subject} ({c.school})
                      </option>
                    ))}
                  </Select>
                </div>

                {tab === 'tomar' ? (
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Fecha de clase
                    </label>
                    <Input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Período
                    </label>
                    <Select
                      value={periodFilter}
                      onChange={(e) => setPeriodFilter(e.target.value)}
                    >
                      <option value="all">Acumulado anual</option>
                      {coursePeriods.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}

                <div className="sm:col-span-4 flex items-center justify-end gap-2">
                  <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setTab('tomar')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        tab === 'tomar'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Tomar lista
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('resumen')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        tab === 'resumen'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Porcentajes ({recordedDates.length})
                    </button>
                  </div>
                </div>
              </div>
            </Card>

            {tab === 'tomar' ? (
              <Card className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="emerald">Presentes: {dayCounts.present}</Badge>
                    <Badge variant="rose">Ausentes: {dayCounts.absent}</Badge>
                    <Badge variant="amber">Tardanzas: {dayCounts.tardy}</Badge>
                    <Badge variant="sky">Justif.: {dayCounts.justified}</Badge>
                  </div>

                  {!isReadOnly ? (
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {dayRecordMap.size > 0 ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          onClick={() => {
                            if (
                              window.confirm(
                                `¿Limpiar todos los registros de asistencia del ${formatDateES(date)}?`
                              )
                            ) {
                              clearAttendanceForDate(course.id, date);
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Limpiar fecha
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        disabled={activeStudents.length === 0}
                        onClick={() => markAllPresent(course.id, date)}
                        className="flex-1 sm:flex-initial"
                      >
                        <CheckCheck className="h-4 w-4" /> Marcar todos presentes
                      </Button>
                    </div>
                  ) : null}
                </div>

                {/* Recent dates quick switcher */}
                {recordedDates.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <span className="text-[11px] text-slate-400 shrink-0">Fechas previas:</span>
                    {recordedDates.slice(0, 7).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDate(d)}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                          d === date
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {formatDateES(d)}
                      </button>
                    ))}
                  </div>
                ) : null}

                {activeStudents.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardCheck className="h-5 w-5" />}
                    title="Este curso todavía no tiene alumnos"
                    description="Agregá o importá los estudiantes desde la sección Cursos."
                  />
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeStudents.map((st, idx) => {
                      const current = dayRecordMap.get(st.id);
                      const summary = calculateAttendanceSummary(
                        st.id,
                        course,
                        data.attendance
                      );
                      return (
                        <div
                          key={st.id}
                          className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-xs font-mono text-slate-400 w-5 text-right shrink-0">
                              {idx + 1}.
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Link
                                  href={`/alumnos/${st.id}`}
                                  className="text-sm font-semibold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300 truncate"
                                >
                                  {studentFullName(st)}
                                </Link>
                                <span
                                  className={`text-[11px] font-semibold tabular-nums ${
                                    summary.atRisk
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  ({summary.percentage}%)
                                </span>
                                {summary.consecutiveAbsences >= 3 ? (
                                  <Badge variant="rose">
                                    {summary.consecutiveAbsences} faltas seguidas
                                  </Badge>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pl-8 md:pl-0">
                            <div className="grid grid-cols-4 gap-1.5">
                              {STATUS_BUTTONS.map((btn) => {
                                const isSelected = current?.status === btn.value;
                                return (
                                  <button
                                    key={btn.value}
                                    type="button"
                                    disabled={isReadOnly}
                                    onClick={() =>
                                      setSingleAttendance(
                                        course.id,
                                        date,
                                        st.id,
                                        btn.value,
                                        current?.reason
                                      )
                                    }
                                    title={btn.label}
                                    className={`h-10 min-w-[44px] sm:min-w-[82px] px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                                      isSelected
                                        ? btn.activeClass
                                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    <span className="sm:hidden">{btn.short}</span>
                                    <span className="hidden sm:inline">{btn.label}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {current &&
                            (current.status === 'justificado' ||
                              current.status === 'tardanza' ||
                              current.status === 'ausente') ? (
                              <Input
                                disabled={isReadOnly}
                                value={current.reason || ''}
                                onChange={(e) =>
                                  setSingleAttendance(
                                    course.id,
                                    date,
                                    st.id,
                                    current.status,
                                    e.target.value
                                  )
                                }
                                placeholder="Motivo / nota..."
                                className="h-9 sm:w-44 text-xs"
                              />
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            ) : (
              /* Attendance Summary & Percentage Table */
              <Card className="p-4 sm:p-5 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Regla activa: <strong>{course.tardiesPerAbsence} tardanzas = 1 falta</strong>{' '}
                    · Mínimo requerido: <strong>{course.minAttendancePct}%</strong> · Las faltas
                    justificadas no descuentan porcentaje.
                  </div>
                </div>

                <div className="overflow-x-auto -mx-4 sm:mx-0">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="py-2.5 px-3 font-semibold">Alumno</th>
                        <th className="py-2.5 px-2 text-center font-semibold">Clases</th>
                        <th className="py-2.5 px-2 text-center font-semibold text-emerald-600">
                          P
                        </th>
                        <th className="py-2.5 px-2 text-center font-semibold text-rose-600">
                          A
                        </th>
                        <th className="py-2.5 px-2 text-center font-semibold text-amber-600">
                          T
                        </th>
                        <th className="py-2.5 px-2 text-center font-semibold text-sky-600">
                          J
                        </th>
                        <th className="py-2.5 px-2 text-center font-semibold">Faltas ef.</th>
                        <th className="py-2.5 px-3 font-semibold min-w-[160px]">% Asistencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeStudents.map((st) => {
                        const s = calculateAttendanceSummary(
                          st.id,
                          course,
                          data.attendance,
                          selectedPeriod
                        );
                        return (
                          <tr
                            key={st.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                              <Link
                                href={`/alumnos/${st.id}`}
                                className="hover:text-teal-700 dark:hover:text-teal-300"
                              >
                                {studentFullName(st)}
                              </Link>
                              {s.consecutiveAbsences >= 3 ? (
                                <span className="ml-2 text-[10px] font-semibold text-rose-600">
                                  ({s.consecutiveAbsences} seguidas)
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums">
                              {s.totalClasses}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums text-emerald-700 dark:text-emerald-400">
                              {s.present}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums text-rose-700 dark:text-rose-400">
                              {s.absent}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums text-amber-700 dark:text-amber-400">
                              {s.tardy}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums text-sky-700 dark:text-sky-400">
                              {s.justified}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums font-medium">
                              {s.effectiveAbsences}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      s.atRisk ? 'bg-rose-500' : 'bg-emerald-500'
                                    }`}
                                    style={{ width: `${Math.min(100, s.percentage)}%` }}
                                  />
                                </div>
                                <span
                                  className={`w-12 text-right font-bold tabular-nums ${
                                    s.atRisk
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {s.percentage}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}
      </div>

      {/* QR Attendance Modal */}
      <Modal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Pase de lista con código QR"
        description="Proyectá este QR en el aula para que los alumnos registren su presente desde su celular."
        maxWidth="max-w-md"
      >
        {qrLoading ? (
          <div className="py-10 text-center text-xs text-slate-500">Generando sesión QR...</div>
        ) : qrSession ? (
          <div className="space-y-4 text-center">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {qrSession.courseLabel} · {formatDateES(qrSession.date)}
            </div>
            {qrDataUrl ? (
              <div className="inline-block rounded-2xl border border-slate-200 dark:border-slate-700 bg-white p-3 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt="Código QR de asistencia" className="w-56 h-56 mx-auto" />
              </div>
            ) : null}

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                Alumnos registrados por QR:
              </span>
              <span className="font-bold text-teal-700 dark:text-teal-300 text-sm tabular-nums">
                {qrSession.checkedInStudentIds.length} / {qrSession.students.length}
              </span>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="outline" onClick={refreshQrSession}>
                <RefreshCw className="h-3.5 w-3.5" /> Actualizar
              </Button>
              <a href={qrUrl} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline">
                  <ExternalLink className="h-3.5 w-3.5" /> Abrir enlace
                </Button>
              </a>
              <Button
                size="sm"
                disabled={qrSession.checkedInStudentIds.length === 0}
                onClick={() => {
                  if (course) {
                    applyQrCheckins(course.id, date, qrSession.checkedInStudentIds);
                    setQrOpen(false);
                  }
                }}
              >
                Aplicar a la lista
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}

export default function AttendancePage() {
  return (
    <Suspense fallback={null}>
      <AttendanceContent />
    </Suspense>
  );
}
