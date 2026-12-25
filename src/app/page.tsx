'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Plus,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, EmptyState, PrivateText } from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import {
  calculateAttendanceSummary,
  calculateStudentAverage,
  computeCourseAlerts,
} from '@/lib/calculations';
import {
  COURSE_COLOR_STYLES,
  DAY_NAMES_FULL,
  formatShortDateES,
  studentFullName,
  todayISO,
} from '@/lib/utils';

export default function DashboardPage() {
  const { data, cycleCourses, activeCycle, privacyMode } = useApp();

  const todayDate = todayISO();
  const todayDow = new Date().getDay();

  const stats = useMemo(() => {
    const courseIds = new Set(cycleCourses.map((c) => c.id));
    const activeStudents = data.students.filter(
      (s) => courseIds.has(s.courseId) && s.status === 'activo'
    );

    let attSum = 0;
    let attCount = 0;
    const allAlerts = [];

    for (const course of cycleCourses) {
      const cStudents = activeStudents.filter((s) => s.courseId === course.id);
      for (const s of cStudents) {
        const summary = calculateAttendanceSummary(s.id, course, data.attendance);
        if (summary.totalClasses > 0) {
          attSum += summary.percentage;
          attCount++;
        }
      }
      allAlerts.push(
        ...computeCourseAlerts(
          course,
          data.students,
          data.evaluations,
          data.grades,
          data.attendance
        )
      );
    }

    const avgAttendance = attCount > 0 ? Number((attSum / attCount).toFixed(1)) : 100;

    return {
      courseCount: cycleCourses.length,
      studentCount: activeStudents.length,
      avgAttendance,
      alerts: allAlerts,
    };
  }, [cycleCourses, data.students, data.attendance, data.evaluations, data.grades]);

  const todaysClasses = useMemo(() => {
    const list: {
      course: (typeof cycleCourses)[number];
      slot: (typeof cycleCourses)[number]['schedule'][number];
    }[] = [];
    for (const course of cycleCourses) {
      for (const slot of course.schedule) {
        if (slot.dayOfWeek === todayDow) {
          list.push({ course, slot });
        }
      }
    }
    return list.sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));
  }, [cycleCourses, todayDow]);

  const upcomingEvents = useMemo(() => {
    const manual = data.calendarEvents
      .filter((e) => e.cycleId === activeCycle?.id && e.date >= todayDate)
      .map((e) => ({
        id: e.id,
        date: e.date,
        title: e.title,
        type: e.type,
        courseId: e.courseId,
      }));
    const evalEvents = data.evaluations
      .filter(
        (ev) =>
          cycleCourses.some((c) => c.id === ev.courseId) && ev.date >= todayDate
      )
      .map((ev) => ({
        id: `ev_${ev.id}`,
        date: ev.date,
        title: ev.title,
        type: 'examen' as const,
        courseId: ev.courseId,
      }));
    return [...manual, ...evalEvents]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);
  }, [data.calendarEvents, data.evaluations, activeCycle?.id, cycleCourses, todayDate]);

  const studentById = useMemo(
    () => new Map(data.students.map((s) => [s.id, s])),
    [data.students]
  );
  const courseById = useMemo(
    () => new Map(cycleCourses.map((c) => [c.id, c])),
    [cycleCourses]
  );

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              {DAY_NAMES_FULL[todayDow]} · {formatShortDateES(todayDate)} ·{' '}
              {activeCycle?.name}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
              Hola, {data.profile.name || 'Docente'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/asistencia">
              <Button size="md">
                <ClipboardCheck className="h-4 w-4" />
                Tomar lista
              </Button>
            </Link>
            <Link href="/notas">
              <Button variant="outline" size="md">
                <FileSpreadsheet className="h-4 w-4" />
                Cargar notas
              </Button>
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cursos activos
              </span>
              <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {stats.courseCount}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {stats.studentCount} estudiantes en total
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Asistencia media
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              <PrivateText privacyMode={privacyMode}>{stats.avgAttendance}%</PrivateText>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Promedio general del ciclo
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Clases hoy
              </span>
              <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {todaysClasses.length}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Según horarios cargados
            </p>
          </Card>

          <Link href="/alertas" className="block">
            <Card className="p-4 h-full hover:border-rose-300 dark:hover:border-rose-800 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Alertas tempranas
                </span>
                <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                <PrivateText privacyMode={privacyMode}>{stats.alerts.length}</PrivateText>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Riesgo académico o inasistencias
              </p>
            </Card>
          </Link>
        </div>

        {/* Main 2-column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left 2 cols: Clases de Hoy + Mis Cursos */}
          <div className="lg:col-span-2 space-y-5">
            {/* Clases de hoy */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Clases de hoy ({DAY_NAMES_FULL[todayDow]})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Accesos rápidos para trabajar desde el aula
                  </p>
                </div>
                <Link
                  href="/diario"
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1"
                >
                  Libro de temas <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {todaysClasses.length === 0 ? (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  No tenés horarios cargados para hoy ({DAY_NAMES_FULL[todayDow]}). Podés
                  acceder igualmente a cualquiera de tus cursos abajo.
                </div>
              ) : (
                <div className="space-y-3">
                  {todaysClasses.map(({ course, slot }, idx) => {
                    const style = COURSE_COLOR_STYLES[course.color] || COURSE_COLOR_STYLES.teal;
                    const count = data.students.filter(
                      (s) => s.courseId === course.id && s.status === 'activo'
                    ).length;
                    const takenToday = data.attendance.some(
                      (a) => a.courseId === course.id && a.date === todayDate
                    );
                    return (
                      <div
                        key={`${course.id}_${idx}`}
                        className={`rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 ${style.border} p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-slate-900 dark:text-white">
                              {course.yearDivision} — {course.subject}
                            </span>
                            <Badge variant="neutral">
                              {slot.startTime} a {slot.endTime}
                            </Badge>
                            {takenToday ? (
                              <Badge variant="emerald">Lista tomada</Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {course.school} · {slot.classroom || course.shift} · {count} alumnos
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Link href={`/asistencia?curso=${course.id}`}>
                            <Button size="sm" variant="primary">
                              <ClipboardCheck className="h-3.5 w-3.5" /> Lista
                            </Button>
                          </Link>
                          <Link href={`/notas?curso=${course.id}`}>
                            <Button size="sm" variant="outline">
                              <FileSpreadsheet className="h-3.5 w-3.5" /> Notas
                            </Button>
                          </Link>
                          <Link href={`/diario?curso=${course.id}`}>
                            <Button size="sm" variant="ghost">
                              <BookOpen className="h-3.5 w-3.5" /> Tema
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Resumen de todos los cursos */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Tus cursos ({cycleCourses.length})
                </h2>
                <Link href="/cursos">
                  <Button size="sm" variant="outline">
                    <Plus className="h-3.5 w-3.5" /> Gestionar cursos
                  </Button>
                </Link>
              </div>

              {cycleCourses.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-6 w-6" />}
                  title="Todavía no cargaste cursos en este ciclo"
                  description="Creá tu primer curso de secundaria para cargar alumnos, tomar lista y registrar calificaciones."
                  action={
                    <Link href="/cursos">
                      <Button>
                        <Plus className="h-4 w-4" /> Crear primer curso
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {cycleCourses.map((course) => {
                    const style = COURSE_COLOR_STYLES[course.color] || COURSE_COLOR_STYLES.teal;
                    const students = data.students.filter(
                      (s) => s.courseId === course.id && s.status === 'activo'
                    );
                    const avgs = students
                      .map((s) =>
                        calculateStudentAverage(s.id, course, data.evaluations, data.grades)
                      )
                      .filter((v): v is number => v !== null);
                    const courseAvg =
                      avgs.length > 0
                        ? (avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(1)
                        : '—';
                    const alertsCount = computeCourseAlerts(
                      course,
                      data.students,
                      data.evaluations,
                      data.grades,
                      data.attendance
                    ).length;

                    return (
                      <Link
                        key={course.id}
                        href={`/cursos?selected=${course.id}`}
                        className={`group rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 ${style.border} p-4 hover:shadow-sm transition bg-white dark:bg-slate-900`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-300">
                              {course.yearDivision} · {course.subject}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {course.school}
                            </div>
                          </div>
                          {alertsCount > 0 && !privacyMode ? (
                            <Badge variant="rose">{alertsCount}</Badge>
                          ) : null}
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                          <span>{students.length} alumnos</span>
                          <span className="font-medium tabular-nums">
                            Prom.:{' '}
                            <PrivateText privacyMode={privacyMode}>
                              {courseAvg}
                            </PrivateText>
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Right Col: Alertas + Próximos eventos + Herramientas */}
          <div className="space-y-5">
            {/* Alertas */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  Alertas prioritarias
                </h2>
                <Link
                  href="/alertas"
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Ver todas
                </Link>
              </div>

              {privacyMode ? (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3">
                  Oculto por Modo Privacidad (Proyector).
                </p>
              ) : stats.alerts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ¡Todo en orden! No hay alumnos en riesgo académico o de asistencia.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {stats.alerts.slice(0, 5).map((alert) => {
                    const st = studentById.get(alert.studentId);
                    const c = courseById.get(alert.courseId);
                    if (!st || !c) return null;
                    return (
                      <Link
                        key={alert.id}
                        href={`/alumnos/${st.id}`}
                        className="block rounded-xl border border-rose-100 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/25 p-3 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {studentFullName(st)}
                          </span>
                          <Badge variant={alert.severity === 'alta' ? 'rose' : 'amber'}>
                            {c.yearDivision}
                          </Badge>
                        </div>
                        <p className="text-xs text-rose-700 dark:text-rose-300 font-medium mt-0.5">
                          {alert.title}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Próximos eventos */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-teal-600" />
                  Próximas fechas
                </h2>
                <Link
                  href="/calendario"
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Calendario
                </Link>
              </div>
              {upcomingEvents.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sin fechas próximas programadas.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {upcomingEvents.map((ev) => {
                    const c = ev.courseId ? courseById.get(ev.courseId) : undefined;
                    return (
                      <div
                        key={ev.id}
                        className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5"
                      >
                        <div className="shrink-0 rounded-lg bg-teal-100 dark:bg-teal-950/80 px-2 py-1 text-center min-w-[46px]">
                          <div className="text-[11px] font-bold text-teal-800 dark:text-teal-300 tabular-nums">
                            {formatShortDateES(ev.date)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {ev.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {c ? `${c.yearDivision} · ${c.subject}` : 'General'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Atajo Herramientas */}
            <Card className="p-4 bg-gradient-to-br from-teal-700 to-teal-900 text-white border-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Herramientas de Aula</h3>
                  <p className="text-xs text-teal-100 mt-1">
                    Armá grupos equilibrados, sorteá participantes o gestioná el mapa de
                    asientos.
                  </p>
                </div>
                <Wrench className="h-5 w-5 text-teal-200 shrink-0" />
              </div>
              <Link href="/herramientas" className="mt-3 inline-block">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold transition">
                  Abrir herramientas <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
