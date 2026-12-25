'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  Copy,
  Dices,
  Grid3X3,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Shuffle,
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
  Textarea,
} from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import { generateBalancedGroups } from '@/lib/calculations';
import { generateId, sortStudentsAlpha, studentFullName, todayISO } from '@/lib/utils';
import type { MessageTemplate, RubricCriterion } from '@/types/domain';

export default function ClassroomToolsPage() {
  const {
    data,
    cycleCourses,
    isReadOnly,
    updateCourse,
    saveSeating,
    updatePickerState,
    saveGroupSet,
    deleteGroupSet,
    addRubric,
    deleteRubric,
    addMessageTemplate,
    deleteMessageTemplate,
    toast,
  } = useApp();

  const [tab, setTab] = useState<'grupos' | 'sorteo' | 'asientos' | 'rubricas'>('grupos');
  const [courseId, setCourseId] = useState(cycleCourses[0]?.id || '');

  const course = useMemo(
    () => cycleCourses.find((c) => c.id === courseId) || cycleCourses[0] || null,
    [cycleCourses, courseId]
  );

  useEffect(() => {
    setGeneratedGroups([]);
    setCurrentPickedId(null);
    setSelectedSeatKey(null);
    setSelectedStudentForSeat(null);
  }, [course?.id]);

  const activeStudents = useMemo(
    () =>
      course
        ? sortStudentsAlpha(
            data.students.filter((s) => s.courseId === course.id && s.status === 'activo')
          )
        : [],
    [data.students, course]
  );

  const absentTodayIds = useMemo(() => {
    if (!course) return new Set<string>();
    const today = todayISO();
    return new Set(
      data.attendance
        .filter(
          (a) =>
            a.courseId === course.id &&
            a.date === today &&
            (a.status === 'ausente' || a.status === 'justificado')
        )
        .map((a) => a.studentId)
    );
  }, [data.attendance, course]);

  const studentById = useMemo(
    () => new Map(activeStudents.map((s) => [s.id, s])),
    [activeStudents]
  );

  // ---------- TAB 1: GROUP GENERATOR ----------
  const [groupCount, setGroupCount] = useState(3);
  const [groupStrategy, setGroupStrategy] = useState<'aleatorio' | 'equilibrado'>('equilibrado');
  const [excludeAbsentGroups, setExcludeAbsentGroups] = useState(false);
  const [generatedGroups, setGeneratedGroups] = useState<
    { name: string; studentIds: string[] }[]
  >([]);
  const [groupSetName, setGroupSetName] = useState('');

  function handleGenerateGroups() {
    if (!course) return;
    const pool = excludeAbsentGroups
      ? activeStudents.filter((s) => !absentTodayIds.has(s.id))
      : activeStudents;
    const res = generateBalancedGroups(
      pool,
      course,
      data.evaluations,
      data.grades,
      groupCount,
      groupStrategy
    );
    setGeneratedGroups(res);
  }

  function copyGroupsToClipboard() {
    const text = generatedGroups
      .map(
        (g) =>
          `${g.name}:\n` +
          g.studentIds
            .map((id) => `  - ${studentById.get(id) ? studentFullName(studentById.get(id)!) : ''}`)
            .join('\n')
      )
      .join('\n\n');
    navigator.clipboard.writeText(text);
    toast('Grupos copiados al portapapeles.');
  }

  // ---------- TAB 2: RANDOM PICKER ----------
  const [excludeAbsentPicker, setExcludeAbsentPicker] = useState(false);
  const [currentPickedId, setCurrentPickedId] = useState<string | null>(null);

  const pickerState = useMemo(
    () =>
      course
        ? data.pickerStates.find((p) => p.courseId === course.id)?.pickedStudentIds ?? []
        : [],
    [data.pickerStates, course]
  );

  const eligibleForPicker = useMemo(() => {
    const base = excludeAbsentPicker
      ? activeStudents.filter((s) => !absentTodayIds.has(s.id))
      : activeStudents;
    return base;
  }, [activeStudents, excludeAbsentPicker, absentTodayIds]);

  const remainingForPicker = useMemo(
    () => eligibleForPicker.filter((s) => !pickerState.includes(s.id)),
    [eligibleForPicker, pickerState]
  );

  function pickRandomStudent() {
    if (!course || eligibleForPicker.length === 0) return;
    let pool = remainingForPicker;
    let nextPicked = [...pickerState];
    if (pool.length === 0) {
      pool = eligibleForPicker;
      nextPicked = [];
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setCurrentPickedId(chosen.id);
    updatePickerState(course.id, [...nextPicked, chosen.id]);
  }

  // ---------- TAB 3: SEATING MAP ----------
  const [selectedStudentForSeat, setSelectedStudentForSeat] = useState<string | null>(null);
  const [selectedSeatKey, setSelectedSeatKey] = useState<string | null>(null);

  const seatMap = useMemo(
    () =>
      course
        ? data.seating.find((s) => s.courseId === course.id)?.seats ?? {}
        : {},
    [data.seating, course]
  );

  const seatedStudentIds = useMemo(() => new Set(Object.values(seatMap)), [seatMap]);
  const unseatedStudents = useMemo(
    () => activeStudents.filter((s) => !seatedStudentIds.has(s.id)),
    [activeStudents, seatedStudentIds]
  );

  function handleSeatClick(key: string) {
    if (!course || isReadOnly) return;
    const next = { ...seatMap };

    // Case 1: Placing an unseated student
    if (selectedStudentForSeat) {
      for (const [k, v] of Object.entries(next)) {
        if (v === selectedStudentForSeat) delete next[k];
      }
      next[key] = selectedStudentForSeat;
      saveSeating(course.id, next);
      setSelectedStudentForSeat(null);
      setSelectedSeatKey(null);
      return;
    }

    // Case 2: Swapping two desks
    if (selectedSeatKey) {
      if (selectedSeatKey === key) {
        setSelectedSeatKey(null);
        return;
      }
      const a = next[selectedSeatKey];
      const b = next[key];
      if (a) next[key] = a;
      else delete next[key];
      if (b) next[selectedSeatKey] = b;
      else delete next[selectedSeatKey];
      saveSeating(course.id, next);
      setSelectedSeatKey(null);
      return;
    }

    if (next[key]) {
      setSelectedSeatKey(key);
    }
  }

  function autoFillSeats(random: boolean) {
    if (!course) return;
    const list = random
      ? [...activeStudents].sort(() => Math.random() - 0.5)
      : [...activeStudents];
    const next: Record<string, string> = {};
    let idx = 0;
    for (let r = 0; r < course.seatRows; r++) {
      for (let c = 0; c < course.seatCols; c++) {
        if (list[idx]) {
          next[`${r}-${c}`] = list[idx].id;
          idx++;
        }
      }
    }
    saveSeating(course.id, next);
    toast(random ? 'Asientos mezclados al azar.' : 'Asientos completados alfabéticamente.');
  }

  // ---------- TAB 4: RUBRICS & TEMPLATES ----------
  const [rubricModalOpen, setRubricModalOpen] = useState(false);
  const [rubTitle, setRubTitle] = useState('');
  const [rubDesc, setRubDesc] = useState('');
  const [rubCriteria, setRubCriteria] = useState<RubricCriterion[]>([
    {
      id: generateId('crit'),
      title: 'Criterio 1: Comprensión',
      levels: [
        { id: 'l1', label: 'Excelente', points: 5, description: 'Dominio completo del tema.' },
        { id: 'l2', label: 'Logrado', points: 3.5, description: 'Cumple los objetivos esperados.' },
        { id: 'l3', label: 'En proceso', points: 2, description: 'Necesita reforzar conceptos clave.' },
        { id: 'l4', label: 'Inicial', points: 0.5, description: 'Aún no alcanza los criterios mínimos.' },
      ],
    },
  ]);

  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCategory, setTplCategory] =
    useState<MessageTemplate['category']>('academico');
  const [tplBody, setTplBody] = useState('');

  function handleSaveRubric(e: React.FormEvent) {
    e.preventDefault();
    if (!rubTitle.trim() || rubCriteria.length === 0) return;
    addRubric({
      title: rubTitle.trim(),
      description: rubDesc.trim() || undefined,
      criteria: rubCriteria,
    });
    setRubricModalOpen(false);
    setRubTitle('');
    setRubDesc('');
  }

  function handleSaveTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!tplTitle.trim() || !tplBody.trim()) return;
    addMessageTemplate({
      title: tplTitle.trim(),
      category: tplCategory,
      body: tplBody.trim(),
    });
    setTplModalOpen(false);
    setTplTitle('');
    setTplBody('');
  }

  const savedCourseGroups = course
    ? data.savedGroups.filter((g) => g.courseId === course.id)
    : [];

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Herramientas de Aula, Rúbricas y Plantillas
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recursos rápidos para gestionar dinámicas en clase, criterios de evaluación y
              mensajes a familias.
            </p>
          </div>
          {course && tab !== 'rubricas' ? (
            <div className="w-full sm:w-72">
              <Select
                value={course.id}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setGeneratedGroups([]);
                  setCurrentPickedId(null);
                  setSelectedSeatKey(null);
                  setSelectedStudentForSeat(null);
                }}
              >
                {cycleCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.yearDivision} — {c.subject}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>

        {/* Tool Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              ['grupos', 'Generador de Grupos', Users],
              ['sorteo', 'Sorteo Participación', Dices],
              ['asientos', 'Mapa de Asientos', Grid3X3],
              ['rubricas', 'Rúbricas y Mensajes', ClipboardList],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                tab === key
                  ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {tab !== 'rubricas' && !course ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Primero creá un curso"
            description="Necesitás al menos un curso con alumnos para usar las herramientas de aula."
            action={
              <Link href="/cursos">
                <Button>Ir a Cursos</Button>
              </Link>
            }
          />
        ) : null}

        {/* TAB 1: GROUP GENERATOR */}
        {tab === 'grupos' && course ? (
          <div className="space-y-4">
            <Card className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Cantidad de grupos
                  </label>
                  <Input
                    type="number"
                    min={2}
                    max={Math.max(2, activeStudents.length)}
                    value={groupCount}
                    onChange={(e) => setGroupCount(Number(e.target.value) || 2)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Estrategia de armado
                  </label>
                  <Select
                    value={groupStrategy}
                    onChange={(e) =>
                      setGroupStrategy(e.target.value as 'aleatorio' | 'equilibrado')
                    }
                  >
                    <option value="equilibrado">Equilibrado por rendimiento</option>
                    <option value="aleatorio">Completamente al azar</option>
                  </Select>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pb-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={excludeAbsentGroups}
                    onChange={(e) => setExcludeAbsentGroups(e.target.checked)}
                    className="accent-teal-700"
                  />
                  Excluir ausentes de hoy ({absentTodayIds.size})
                </label>
                <Button
                  onClick={handleGenerateGroups}
                  disabled={activeStudents.length < 2}
                >
                  <Shuffle className="h-4 w-4" /> Armar grupos
                </Button>
              </div>
              {activeStudents.length < 2 ? (
                <p className="text-xs text-slate-500">
                  Necesitás al menos 2 alumnos activos en el curso para armar grupos.
                </p>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Se formarán {Math.min(groupCount, activeStudents.length)} grupos de
                  aproximadamente{' '}
                  {Math.max(1, Math.round(activeStudents.length / Math.max(2, groupCount)))}{' '}
                  estudiantes.
                </p>
              )}

              {generatedGroups.length > 0 ? (
                <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {generatedGroups.map((g) => (
                      <div
                        key={g.name}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-teal-800 dark:text-teal-300">
                            {g.name}
                          </span>
                          <Badge variant="neutral">{g.studentIds.length}</Badge>
                        </div>
                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                          {g.studentIds.map((id) => {
                            const st = studentById.get(id);
                            return <li key={id}>• {st ? studentFullName(st) : '—'}</li>;
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 max-w-sm">
                      <Input
                        value={groupSetName}
                        onChange={(e) => setGroupSetName(e.target.value)}
                        placeholder="Nombre para guardar (ej. TP Laboratorio)..."
                        className="h-9 text-xs"
                      />
                      {!isReadOnly ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            saveGroupSet({
                              courseId: course.id,
                              name: groupSetName.trim() || `Grupos ${todayISO()}`,
                              strategy: groupStrategy,
                              groups: generatedGroups,
                            });
                            setGroupSetName('');
                          }}
                        >
                          <Save className="h-3.5 w-3.5" /> Guardar
                        </Button>
                      ) : null}
                    </div>
                    <Button size="sm" variant="outline" onClick={copyGroupsToClipboard}>
                      <Copy className="h-3.5 w-3.5" /> Copiar lista
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>

            {savedCourseGroups.length > 0 ? (
              <Card className="p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Grupos guardados ({savedCourseGroups.length})
                </h3>
                <div className="space-y-2.5">
                  {savedCourseGroups.map((set) => (
                    <div
                      key={set.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {set.name}{' '}
                          <Badge variant="neutral" className="ml-1">
                            {set.strategy}
                          </Badge>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {set.groups.length} grupos
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setGeneratedGroups(set.groups)}
                        >
                          Cargar
                        </Button>
                        {!isReadOnly ? (
                          <button
                            type="button"
                            onClick={() => deleteGroupSet(set.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
          </div>
        ) : null}

        {/* TAB 2: RANDOM PARTICIPANT PICKER */}
        {tab === 'sorteo' && course ? (
          <Card className="p-6 text-center space-y-5 max-w-2xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeAbsentPicker}
                  onChange={(e) => setExcludeAbsentPicker(e.target.checked)}
                  className="accent-teal-700"
                />
                Excluir ausentes de hoy ({absentTodayIds.size})
              </label>
              <Badge variant="teal">
                Pendientes en la ronda: {remainingForPicker.length} / {eligibleForPicker.length}
              </Badge>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-teal-700 to-teal-900 text-white py-12 px-6 shadow-lg">
              <p className="text-xs uppercase tracking-widest text-teal-200 mb-2">
                {course.yearDivision} · {course.subject}
              </p>
              <div className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                {currentPickedId && studentById.get(currentPickedId)
                  ? studentFullName(studentById.get(currentPickedId)!)
                  : '¿Quién participa ahora?'}
              </div>
              <p className="text-xs text-teal-100 mt-3">
                Sin repeticiones hasta que haya participado todo el curso.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" onClick={pickRandomStudent} disabled={eligibleForPicker.length === 0}>
                <Dices className="h-5 w-5" /> Sortear estudiante
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => {
                  updatePickerState(course.id, []);
                  setCurrentPickedId(null);
                  toast('Ronda de participación reiniciada.');
                }}
              >
                <RotateCcw className="h-4 w-4" /> Reiniciar ronda
              </Button>
            </div>

            {pickerState.length > 0 ? (
              <div className="text-left pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-500 mb-2">
                  Ya participaron en esta ronda ({pickerState.length}):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pickerState.map((id) => {
                    const st = studentById.get(id);
                    if (!st) return null;
                    return (
                      <Badge key={id} variant="neutral">
                        {studentFullName(st)}
                      </Badge>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </Card>
        ) : null}

        {/* TAB 3: SEATING MAP */}
        {tab === 'asientos' && course ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-8 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span>Filas:</span>
                  <Input
                    type="number"
                    min={1}
                    max={8}
                    disabled={isReadOnly}
                    value={course.seatRows}
                    onChange={(e) =>
                      updateCourse(course.id, {
                        seatRows: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-16 h-8 text-xs"
                  />
                  <span>Columnas:</span>
                  <Input
                    type="number"
                    min={1}
                    max={8}
                    disabled={isReadOnly}
                    value={course.seatCols}
                    onChange={(e) =>
                      updateCourse(course.id, {
                        seatCols: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-16 h-8 text-xs"
                  />
                </div>
                {!isReadOnly ? (
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => autoFillSeats(false)}>
                      Autocompletar A–Z
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => autoFillSeats(true)}>
                      <Shuffle className="h-3.5 w-3.5" /> Mezclar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-600"
                      onClick={() => saveSeating(course.id, {})}
                    >
                      Vaciar
                    </Button>
                  </div>
                ) : null}
              </div>

              {/* Front of classroom chalkboard */}
              <div className="rounded-xl bg-teal-900 text-teal-100 text-center py-2 text-xs font-semibold tracking-wider uppercase">
                Frente del aula — Pizarrón
              </div>

              <div className="overflow-x-auto">
                <div
                  className="grid gap-2.5 min-w-[440px]"
                  style={{
                    gridTemplateColumns: `repeat(${course.seatCols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: course.seatRows }, (_, r) =>
                    Array.from({ length: course.seatCols }, (_, c) => {
                      const key = `${r}-${c}`;
                      const stId = seatMap[key];
                      const st = stId ? studentById.get(stId) : undefined;
                      const isSelected = selectedSeatKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleSeatClick(key)}
                          className={`min-h-[68px] rounded-xl border p-2 text-left transition cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'border-teal-600 ring-2 ring-teal-500/40 bg-teal-50 dark:bg-teal-950/60'
                              : st
                                ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-400'
                                : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 hover:border-teal-400'
                          }`}
                        >
                          <span className="text-[10px] text-slate-400 font-mono">
                            F{r + 1}·C{c + 1}
                          </span>
                          {st ? (
                            <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight truncate">
                              {st.lastName}
                              <div className="text-[10px] font-normal text-slate-500 truncate">
                                {st.firstName}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400">Banco libre</span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-400">
                  Tip: Tocá un alumno sin asignar (a la derecha) y luego un banco para ubicarlo.
                  Tocá dos bancos consecutivamente para intercambiarlos.
                </p>
                {selectedSeatKey && seatMap[selectedSeatKey] && !isReadOnly ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-rose-600 border-rose-200 dark:border-rose-900"
                    onClick={() => {
                      const next = { ...seatMap };
                      delete next[selectedSeatKey];
                      saveSeating(course.id, next);
                      setSelectedSeatKey(null);
                    }}
                  >
                    Quitar del banco seleccionado
                  </Button>
                ) : null}
              </div>
            </Card>

            <Card className="lg:col-span-4 p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sin asignar ({unseatedStudents.length})
              </h3>
              {unseatedStudents.length === 0 ? (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  ¡Todos los alumnos activos tienen banco asignado!
                </p>
              ) : (
                <div className="space-y-1.5 max-h-96 overflow-y-auto">
                  {unseatedStudents.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setSelectedSeatKey(null);
                        setSelectedStudentForSeat(
                          selectedStudentForSeat === st.id ? null : st.id
                        );
                      }}
                      className={`w-full text-left rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                        selectedStudentForSeat === st.id
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {studentFullName(st)}
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ) : null}

        {/* TAB 4: RUBRICS & COMMUNICATION TEMPLATES */}
        {tab === 'rubricas' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Rubrics */}
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ClipboardList className="h-4 w-4 text-teal-600" />
                    Rúbricas de evaluación ({data.rubrics.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Asocialas al crear evaluaciones en Notas para calificar con cálculo
                    automático.
                  </p>
                </div>
                {!isReadOnly ? (
                  <Button size="sm" onClick={() => setRubricModalOpen(true)}>
                    <Plus className="h-3.5 w-3.5" /> Nueva
                  </Button>
                ) : null}
              </div>

              <div className="space-y-3">
                {data.rubrics.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardList className="h-5 w-5" />}
                    title="Todavía no creaste rúbricas"
                    description="Creá tu primera rúbrica de criterios para calificar trabajos prácticos o exposiciones automáticamente."
                  />
                ) : (
                  data.rubrics.map((rub) => {
                    const maxPts = rub.criteria.reduce(
                      (acc, c) => acc + Math.max(0, ...c.levels.map((l) => l.points)),
                      0
                    );
                    return (
                      <div
                        key={rub.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              {rub.title}
                            </div>
                            {rub.description ? (
                              <p className="text-xs text-slate-500 mt-0.5">{rub.description}</p>
                            ) : null}
                          </div>
                          {!isReadOnly ? (
                            <button
                              type="button"
                              onClick={() => deleteRubric(rub.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="teal">{rub.criteria.length} criterios</Badge>
                          <Badge variant="neutral">Máx. {maxPts} pts</Badge>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Communication Templates */}
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MessageSquare className="h-4 w-4 text-teal-600" />
                    Plantillas de comunicación ({data.messageTemplates.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Variables disponibles:{' '}
                    <code>{'{{alumno}}'}</code>, <code>{'{{curso}}'}</code>,{' '}
                    <code>{'{{materia}}'}</code>, <code>{'{{promedio}}'}</code>,{' '}
                    <code>{'{{asistencia}}'}</code>
                  </p>
                </div>
                {!isReadOnly ? (
                  <Button size="sm" onClick={() => setTplModalOpen(true)}>
                    <Plus className="h-3.5 w-3.5" /> Nueva
                  </Button>
                ) : null}
              </div>

              <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
                {data.messageTemplates.length === 0 ? (
                  <EmptyState
                    icon={<MessageSquare className="h-5 w-5" />}
                    title="Sin plantillas guardadas"
                    description="Creá modelos de mensajes para familias o preceptores con variables automáticas."
                  />
                ) : (
                  data.messageTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {tpl.title}
                          </span>
                          <Badge variant="neutral">{tpl.category}</Badge>
                        </div>
                        {!isReadOnly ? (
                          <button
                            type="button"
                            onClick={() => deleteMessageTemplate(tpl.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {tpl.body}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        ) : null}
      </div>

      {/* Create Rubric Modal */}
      <Modal
        open={rubricModalOpen}
        onClose={() => setRubricModalOpen(false)}
        title="Crear nueva rúbrica"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveRubric} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Nombre de la rúbrica *
            </label>
            <Input
              required
              value={rubTitle}
              onChange={(e) => setRubTitle(e.target.value)}
              placeholder="Ej. Rúbrica de Exposición Oral"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Descripción
            </label>
            <Input
              value={rubDesc}
              onChange={(e) => setRubDesc(e.target.value)}
              placeholder="Opcional"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Criterios ({rubCriteria.length})</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setRubCriteria((prev) => [
                    ...prev,
                    {
                      id: generateId('crit'),
                      title: `Criterio ${prev.length + 1}`,
                      levels: [
                        { id: 'l1', label: 'Excelente', points: 2.5, description: 'Desempeño sobresaliente.' },
                        { id: 'l2', label: 'Logrado', points: 2, description: 'Cumple lo esperado.' },
                        { id: 'l3', label: 'En proceso', points: 1, description: 'Cumplimiento parcial.' },
                        { id: 'l4', label: 'Inicial', points: 0.25, description: 'Requiere acompañamiento.' },
                      ],
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Sumar criterio
              </Button>
            </div>

            {rubCriteria.map((crit, cIdx) => (
              <div
                key={crit.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <Input
                    value={crit.title}
                    onChange={(e) =>
                      setRubCriteria((prev) =>
                        prev.map((c, i) => (i === cIdx ? { ...c, title: e.target.value } : c))
                      )
                    }
                    className="h-8 text-xs font-semibold"
                  />
                  {rubCriteria.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setRubCriteria((prev) => prev.filter((_, i) => i !== cIdx))
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {crit.levels.map((lvl, lIdx) => (
                    <div
                      key={lvl.id}
                      className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2 space-y-1"
                    >
                      <Input
                        value={lvl.label}
                        onChange={(e) =>
                          setRubCriteria((prev) =>
                            prev.map((c, i) =>
                              i === cIdx
                                ? {
                                    ...c,
                                    levels: c.levels.map((l, j) =>
                                      j === lIdx ? { ...l, label: e.target.value } : l
                                    ),
                                  }
                                : c
                            )
                          )
                        }
                        className="h-7 text-[11px]"
                      />
                      <Input
                        type="number"
                        step="0.25"
                        value={lvl.points}
                        onChange={(e) =>
                          setRubCriteria((prev) =>
                            prev.map((c, i) =>
                              i === cIdx
                                ? {
                                    ...c,
                                    levels: c.levels.map((l, j) =>
                                      j === lIdx
                                        ? { ...l, points: Number(e.target.value) || 0 }
                                        : l
                                    ),
                                  }
                                : c
                            )
                          )
                        }
                        className="h-7 text-[11px] font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRubricModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Guardar rúbrica</Button>
          </div>
        </form>
      </Modal>

      {/* Create Message Template Modal */}
      <Modal
        open={tplModalOpen}
        onClose={() => setTplModalOpen(false)}
        title="Nueva plantilla de mensaje"
      >
        <form onSubmit={handleSaveTemplate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Título *
            </label>
            <Input
              required
              value={tplTitle}
              onChange={(e) => setTplTitle(e.target.value)}
              placeholder="Ej. Aviso de salida educativa"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Categoría
            </label>
            <Select
              value={tplCategory}
              onChange={(e) =>
                setTplCategory(e.target.value as MessageTemplate['category'])
              }
            >
              <option value="academico">Académico</option>
              <option value="asistencia">Asistencia</option>
              <option value="recuperatorio">Recuperatorio</option>
              <option value="reunion">Reunión</option>
              <option value="felicitacion">Felicitación</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Texto del mensaje *
            </label>
            <Textarea
              rows={4}
              required
              value={tplBody}
              onChange={(e) => setTplBody(e.target.value)}
              placeholder="Hola familia de {{alumno}} ({{curso}} - {{materia}})..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTplModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Guardar plantilla</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
