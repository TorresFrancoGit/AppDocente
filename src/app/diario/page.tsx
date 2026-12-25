'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, Edit3, Plus, Search, Trash2, Users } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Textarea,
} from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import { formatDateES, todayISO } from '@/lib/utils';
import type { LessonLog } from '@/types/domain';

function LessonLogContent() {
  const searchParams = useSearchParams();
  const initialCourse = searchParams.get('curso');

  const { data, cycleCourses, isReadOnly, upsertLessonLog, deleteLessonLog } = useApp();

  const [courseId, setCourseId] = useState(initialCourse || cycleCourses[0]?.id || '');
  const [search, setSearch] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [date, setDate] = useState(todayISO());
  const [topics, setTopics] = useState('');
  const [activities, setActivities] = useState('');
  const [homework, setHomework] = useState('');
  const [nextClassNotes, setNextClassNotes] = useState('');

  const course = useMemo(
    () => cycleCourses.find((c) => c.id === courseId) || cycleCourses[0] || null,
    [cycleCourses, courseId]
  );

  useEffect(() => {
    setEditingId(undefined);
    setTopics('');
    setActivities('');
    setHomework('');
    setNextClassNotes('');
    setSearch('');
  }, [course?.id]);

  const logs = useMemo(() => {
    if (!course) return [];
    const q = search.trim().toLowerCase();
    return data.lessonLogs
      .filter((l) => l.courseId === course.id)
      .filter((l) => {
        if (!q) return true;
        return (
          l.topics.toLowerCase().includes(q) ||
          l.activities.toLowerCase().includes(q) ||
          l.homework.toLowerCase().includes(q) ||
          l.nextClassNotes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.lessonLogs, course, search]);

  function resetForm() {
    setEditingId(undefined);
    setDate(todayISO());
    setTopics('');
    setActivities('');
    setHomework('');
    setNextClassNotes('');
  }

  function loadForEdit(log: LessonLog) {
    setEditingId(log.id);
    setDate(log.date);
    setTopics(log.topics);
    setActivities(log.activities);
    setHomework(log.homework);
    setNextClassNotes(log.nextClassNotes);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!course || !topics.trim()) return;
    upsertLessonLog({
      id: editingId,
      courseId: course.id,
      date,
      topics: topics.trim(),
      activities: activities.trim(),
      homework: homework.trim(),
      nextClassNotes: nextClassNotes.trim(),
    });
    resetForm();
  }

  function attendanceStatsForDate(cId: string, d: string) {
    const recs = data.attendance.filter((a) => a.courseId === cId && a.date === d);
    if (recs.length === 0) return null;
    const p = recs.filter((r) => r.status === 'presente' || r.status === 'tardanza').length;
    return `${p}/${recs.length} presentes`;
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Libro de Temas y Diario de Clase
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Registrá contenidos dictados, actividades, tareas y recordatorios para el próximo
              encuentro.
            </p>
          </div>
          {course ? (
            <div className="w-full sm:w-72">
              <Select
                value={course.id}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  resetForm();
                }}
              >
                {cycleCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.yearDivision} — {c.subject} ({c.school})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>

        {!course ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Primero creá un curso"
            description="Creá al menos un curso para llevar el libro de temas diario."
            action={
              <Link href="/cursos">
                <Button>Ir a Cursos</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Entry Form */}
            {!isReadOnly ? (
              <Card className="lg:col-span-5 p-5 h-fit">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {editingId ? 'Editando clase registrada' : 'Registrar clase'}
                  </h2>
                  {editingId ? (
                    <Button size="sm" variant="ghost" onClick={resetForm}>
                      Cancelar edición
                    </Button>
                  ) : null}
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Fecha de clase
                    </label>
                    <Input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Temas dictados *
                    </label>
                    <Textarea
                      rows={3}
                      required
                      value={topics}
                      onChange={(e) => setTopics(e.target.value)}
                      placeholder="Ej. Función cuadrática: vértice, eje de simetría y raíces."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Actividades realizadas
                    </label>
                    <Textarea
                      rows={2}
                      value={activities}
                      onChange={(e) => setActivities(e.target.value)}
                      placeholder="Ej. Resolución de guía práctica en grupos y puesta en común."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Tarea asignada
                    </label>
                    <Textarea
                      rows={2}
                      value={homework}
                      onChange={(e) => setHomework(e.target.value)}
                      placeholder="Ej. Ejercicios 4 a 7 para la próxima clase."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Recordatorios para la próxima clase
                    </label>
                    <Textarea
                      rows={2}
                      value={nextClassNotes}
                      onChange={(e) => setNextClassNotes(e.target.value)}
                      placeholder="Ej. Traer fotocopias, retomar dudas antes del parcial..."
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    <Plus className="h-4 w-4" />
                    {editingId ? 'Actualizar registro' : 'Guardar en libro de temas'}
                  </Button>
                </form>
              </Card>
            ) : null}

            {/* Chronological History */}
            <div className={`${isReadOnly ? 'lg:col-span-12' : 'lg:col-span-7'} space-y-3.5`}>
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por tema, actividad o tarea..."
                  className="pl-9"
                />
              </div>

              {logs.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-6 w-6" />}
                  title="Sin registros en el libro de temas"
                  description="Anotá qué tema trabajaste hoy para tener todo el historial ordenado por fecha."
                />
              ) : (
                <div className="space-y-3">
                  {logs.map((log) => {
                    const attInfo = attendanceStatsForDate(log.courseId, log.date);
                    return (
                      <Card key={log.id} className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="teal">{formatDateES(log.date)}</Badge>
                            {attInfo ? (
                              <Badge variant="emerald">{attInfo}</Badge>
                            ) : null}
                          </div>
                          {!isReadOnly ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => loadForEdit(log)}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 cursor-pointer"
                                title="Editar"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteLessonLog(log.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : null}
                        </div>

                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Temas dictados
                          </div>
                          <p className="text-sm text-slate-900 dark:text-white mt-0.5">
                            {log.topics}
                          </p>
                        </div>

                        {log.activities ? (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Actividades
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              {log.activities}
                            </p>
                          </div>
                        ) : null}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          {log.homework ? (
                            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 p-2.5">
                              <div className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                                Tarea asignada
                              </div>
                              <p className="text-xs text-amber-950 dark:text-amber-100 mt-0.5">
                                {log.homework}
                              </p>
                            </div>
                          ) : null}

                          {log.nextClassNotes ? (
                            <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-900 p-2.5">
                              <div className="text-[10px] font-bold uppercase text-teal-800 dark:text-teal-300">
                                Para la próxima clase
                              </div>
                              <p className="text-xs text-teal-950 dark:text-teal-100 mt-0.5">
                                {log.nextClassNotes}
                              </p>
                            </div>
                          ) : null}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function LessonLogPage() {
  return (
    <Suspense fallback={null}>
      <LessonLogContent />
    </Suspense>
  );
}
