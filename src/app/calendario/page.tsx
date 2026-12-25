'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import { DAY_NAMES_SHORT, formatDateES, todayISO } from '@/lib/utils';
import type { CalendarEventType } from '@/types/domain';

const EVENT_TYPE_META: Record<
  CalendarEventType,
  { label: string; badge: 'rose' | 'indigo' | 'amber' | 'sky' | 'emerald' | 'teal' }
> = {
  examen: { label: 'Examen', badge: 'rose' },
  entrega: { label: 'Entrega TP', badge: 'indigo' },
  acto: { label: 'Acto escolar', badge: 'amber' },
  jornada: { label: 'Jornada', badge: 'sky' },
  feriado: { label: 'Feriado', badge: 'emerald' },
  reunion: { label: 'Reunión', badge: 'teal' },
};

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function CalendarPage() {
  const {
    data,
    cycleCourses,
    activeCycle,
    isReadOnly,
    addCalendarEvent,
    deleteCalendarEvent,
  } = useApp();

  const [viewMode, setViewMode] = useState<'mes' | 'semana'>('mes');
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string>(todayISO());
  const [courseFilter, setCourseFilter] = useState('all');

  const activeCycleId = activeCycle?.id;
  const activeCycleYear = activeCycle?.year;

  // Sync calendar year & reset course filter when switching academic cycle
  useEffect(() => {
    setCourseFilter('all');
    if (!activeCycleYear) return;
    const now = new Date();
    if (activeCycleYear === now.getFullYear()) {
      setCursor(now);
      setSelectedDay(todayISO());
    } else {
      const target = new Date(activeCycleYear, 2, 1); // March 1 of selected school year
      setCursor(target);
      setSelectedDay(toISO(target));
    }
  }, [activeCycleId, activeCycleYear]);

  // New event modal
  const [modalOpen, setModalOpen] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState<CalendarEventType>('examen');
  const [evDate, setEvDate] = useState(todayISO());
  const [evCourseId, setEvCourseId] = useState('');
  const [evNotes, setEvNotes] = useState('');

  const courseById = useMemo(
    () => new Map(cycleCourses.map((c) => [c.id, c])),
    [cycleCourses]
  );

  // Merge manual events + gradebook evaluations
  const mergedEvents = useMemo(() => {
    const manual = data.calendarEvents
      .filter((e) => e.cycleId === activeCycle?.id)
      .map((e) => ({
        id: e.id,
        date: e.date,
        title: e.title,
        type: e.type,
        courseId: e.courseId,
        notes: e.notes,
        deletable: true,
      }));

    const fromEvals = data.evaluations
      .filter((ev) => cycleCourses.some((c) => c.id === ev.courseId))
      .map((ev) => ({
        id: `eval_${ev.id}`,
        date: ev.date,
        title: ev.title,
        type: (ev.category === 'tp' || ev.category === 'proyecto'
          ? 'entrega'
          : 'examen') as CalendarEventType,
        courseId: ev.courseId,
        notes: ev.description,
        deletable: false,
      }));

    const combined = [...manual, ...fromEvals];
    return courseFilter === 'all'
      ? combined
      : combined.filter((e) => !e.courseId || e.courseId === courseFilter);
  }, [data.calendarEvents, data.evaluations, activeCycle?.id, cycleCourses, courseFilter]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, typeof mergedEvents>();
    for (const ev of mergedEvents) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [mergedEvents]);

  // Month grid dates
  const monthDays = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    const days: { date: Date; iso: string; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      days.push({
        date: d,
        iso: toISO(d),
        inMonth: d.getMonth() === month,
      });
    }
    return days;
  }, [cursor]);

  // Week grid dates
  const weekDays = useMemo(() => {
    const start = new Date(cursor);
    start.setDate(cursor.getDate() - cursor.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return { date: d, iso: toISO(d) };
    });
  }, [cursor]);

  function navigate(delta: number) {
    const next = new Date(cursor);
    if (viewMode === 'mes') next.setMonth(next.getMonth() + delta);
    else next.setDate(next.getDate() + delta * 7);
    setCursor(next);
  }

  function openNewOnDate(iso: string) {
    if (isReadOnly) return;
    setEvDate(iso);
    setEvTitle('');
    setEvType('examen');
    setEvCourseId(courseFilter !== 'all' ? courseFilter : '');
    setEvNotes('');
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const course = evCourseId ? courseById.get(evCourseId) : undefined;
    addCalendarEvent({
      title: evTitle.trim(),
      type: evType,
      date: evDate,
      courseId: evCourseId || undefined,
      school: course?.school,
      notes: evNotes.trim() || undefined,
    });
    setModalOpen(false);
  }

  const today = todayISO();

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Calendario Docente
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Exámenes, entregas, actos, jornadas y feriados sincronizados automáticamente con
              tus evaluaciones.
            </p>
          </div>
          {!isReadOnly ? (
            <Button onClick={() => openNewOnDate(today)}>
              <Plus className="h-4 w-4" /> Nuevo evento
            </Button>
          ) : null}
        </div>

        {/* Controls */}
        <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-[160px] text-center text-sm font-bold text-slate-900 dark:text-white">
              {MONTH_NAMES[cursor.getMonth()]} {cursor.getFullYear()}
            </div>
            <Button size="sm" variant="outline" onClick={() => navigate(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCursor(new Date())}>
              Hoy
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="w-48 h-9 text-xs"
            >
              <option value="all">Todos los cursos</option>
              {cycleCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.yearDivision} — {c.subject}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setViewMode('mes')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewMode === 'mes'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Mes
              </button>
              <button
                type="button"
                onClick={() => setViewMode('semana')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewMode === 'semana'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Semana
              </button>
            </div>
          </div>
        </Card>

        {viewMode === 'mes' ? (
          <Card className="p-3 sm:p-4 overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-7 gap-1 mb-1">
                {DAY_NAMES_SHORT.map((d) => (
                  <div
                    key={d}
                    className="text-center text-[11px] font-semibold uppercase text-slate-400 py-1"
                  >
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthDays.map((cell) => {
                  const dayEvents = eventsByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === today;
                  const isSelected = cell.iso === selectedDay;
                  return (
                    <div
                      key={cell.iso}
                      onClick={() => setSelectedDay(cell.iso)}
                      className={`min-h-[92px] rounded-xl border p-1.5 transition cursor-pointer ${
                        isSelected
                          ? 'border-teal-600 ring-2 ring-teal-500/30 bg-teal-50/50 dark:bg-teal-950/40'
                          : isToday
                            ? 'border-teal-400 bg-teal-50/25 dark:bg-teal-950/20'
                            : cell.inMonth
                              ? 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-300'
                              : 'border-transparent bg-slate-50/60 dark:bg-slate-950/40 opacity-50'
                      }`}
                    >
                      <div
                        className={`text-xs font-semibold mb-1 ${
                          isToday
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cell.date.getDate()}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <div
                            key={ev.id}
                            title={ev.title}
                            className="truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium bg-teal-100/80 dark:bg-teal-950/80 text-teal-900 dark:text-teal-200"
                          >
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 3 ? (
                          <div className="text-[10px] text-slate-400 pl-1">
                            +{dayEvents.length - 3} más
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Selected Day Inspector */}
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Día seleccionado: {formatDateES(selectedDay)}
                </div>
                {(eventsByDate.get(selectedDay) ?? []).length === 0 ? (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sin eventos registrados en esta fecha.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(eventsByDate.get(selectedDay) ?? []).map((ev) => (
                      <div
                        key={ev.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs"
                      >
                        <Badge variant={EVENT_TYPE_META[ev.type].badge}>
                          {EVENT_TYPE_META[ev.type].label}
                        </Badge>
                        <span className="font-medium text-slate-800 dark:text-slate-100">
                          {ev.title}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {!isReadOnly ? (
                <Button size="sm" onClick={() => openNewOnDate(selectedDay)}>
                  <Plus className="h-3.5 w-3.5" /> Agregar evento este día
                </Button>
              ) : null}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
            {weekDays.map((cell) => {
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === today;
              return (
                <Card
                  key={cell.iso}
                  className={`p-3 space-y-2 ${isToday ? 'ring-2 ring-teal-500' : ''}`}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div>
                      <div className="text-[11px] uppercase text-slate-400">
                        {DAY_NAMES_SHORT[cell.date.getDay()]}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {cell.date.getDate()}/{cell.date.getMonth() + 1}
                      </div>
                    </div>
                    {!isReadOnly ? (
                      <button
                        type="button"
                        onClick={() => openNewOnDate(cell.iso)}
                        className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  {dayEvents.length === 0 ? (
                    <p className="text-[11px] text-slate-400">Sin eventos</p>
                  ) : (
                    <div className="space-y-1.5">
                      {dayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2 text-xs space-y-1"
                        >
                          <Badge variant={EVENT_TYPE_META[ev.type].badge}>
                            {EVENT_TYPE_META[ev.type].label}
                          </Badge>
                          <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                            {ev.title}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}

        {/* Agenda list */}
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Agenda ordenada ({mergedEvents.length} eventos en el ciclo)
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[...mergedEvents]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((ev) => {
                const course = ev.courseId ? courseById.get(ev.courseId) : undefined;
                return (
                  <div
                    key={ev.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-300 shrink-0 pt-0.5">
                        {formatDateES(ev.date)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-slate-900 dark:text-white">
                            {ev.title}
                          </span>
                          <Badge variant={EVENT_TYPE_META[ev.type].badge}>
                            {EVENT_TYPE_META[ev.type].label}
                          </Badge>
                        </div>
                        <div className="text-xs text-slate-500">
                          {course ? `${course.yearDivision} · ${course.subject}` : 'Evento general'}
                          {ev.notes ? ` — ${ev.notes}` : ''}
                        </div>
                      </div>
                    </div>
                    {ev.deletable && !isReadOnly ? (
                      <button
                        type="button"
                        onClick={() => deleteCalendarEvent(ev.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                );
              })}
          </div>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Agregar evento al calendario"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Título *
            </label>
            <Input
              required
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Ej. Acto Día de la Bandera / Examen Unidad 3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Fecha
              </label>
              <Input
                type="date"
                required
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Tipo
              </label>
              <Select
                value={evType}
                onChange={(e) => setEvType(e.target.value as CalendarEventType)}
              >
                {Object.entries(EVENT_TYPE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Curso (opcional)
            </label>
            <Select value={evCourseId} onChange={(e) => setEvCourseId(e.target.value)}>
              <option value="">General / Todas las divisiones</option>
              {cycleCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.yearDivision} — {c.subject}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Notas
            </label>
            <Textarea
              rows={2}
              value={evNotes}
              onChange={(e) => setEvNotes(e.target.value)}
              placeholder="Detalles adicionales..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Guardar evento</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
