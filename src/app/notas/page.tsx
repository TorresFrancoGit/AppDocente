'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  RotateCcw,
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
  PrivateText,
  Select,
  Textarea,
} from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import {
  calculateRubricScore,
  calculateStudentAverage,
  EVALUATION_CATEGORY_LABELS,
  getConceptualOptions,
  isConceptualScale,
  isPassingNumeric,
  numericToConceptual,
} from '@/lib/calculations';
import { exportCourseCsv, exportCourseGradesExcel } from '@/lib/export/excel';
import { formatShortDateES, sortStudentsAlpha, studentFullName, todayISO } from '@/lib/utils';
import type {
  DeliveryStatus,
  Evaluation,
  EvaluationCategory,
  GradeRecord,
  MakeupPolicy,
} from '@/types/domain';

const DELIVERY_OPTIONS: { value: DeliveryStatus; label: string; color: string }[] = [
  { value: 'entregado', label: 'Entregado', color: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800' },
  { value: 'tarde', label: 'Tarde', color: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' },
  { value: 'pendiente', label: 'Pendiente', color: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' },
  { value: 'rehacer', label: 'Rehacer', color: 'text-indigo-700 bg-indigo-50 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800' },
];

function GradesContent() {
  const searchParams = useSearchParams();
  const initialCourse = searchParams.get('curso');

  const {
    data,
    cycleCourses,
    isReadOnly,
    privacyMode,
    addEvaluation,
    updateEvaluation,
    deleteEvaluation,
    upsertGrade,
    toast,
  } = useApp();

  const [courseId, setCourseId] = useState<string>(
    initialCourse || cycleCourses[0]?.id || ''
  );
  const [periodId, setPeriodId] = useState<string>('all');
  const [mobileEvalId, setMobileEvalId] = useState<string>('');

  // New / Edit evaluation modal
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [editingEval, setEditingEval] = useState<Evaluation | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evPeriodId, setEvPeriodId] = useState('');
  const [evCategory, setEvCategory] = useState<EvaluationCategory>('examen');
  const [evDate, setEvDate] = useState(todayISO());
  const [evDesc, setEvDesc] = useState('');
  const [evTrackDelivery, setEvTrackDelivery] = useState(false);
  const [evIsMakeup, setEvIsMakeup] = useState(false);
  const [evMakeupFor, setEvMakeupFor] = useState('');
  const [evMakeupPolicy, setEvMakeupPolicy] = useState<MakeupPolicy>('reemplazar_si_mejora');
  const [evRubricId, setEvRubricId] = useState('');

  // Rubric grading modal
  const [rubricTarget, setRubricTarget] = useState<{
    evaluation: Evaluation;
    studentId: string;
    studentName: string;
  } | null>(null);
  const [rubricSelections, setRubricSelections] = useState<Record<string, string>>({});

  const course = useMemo(
    () => cycleCourses.find((c) => c.id === courseId) || cycleCourses[0] || null,
    [cycleCourses, courseId]
  );

  useEffect(() => {
    setPeriodId('all');
    setMobileEvalId('');
  }, [course?.id]);

  const coursePeriods = useMemo(
    () =>
      course
        ? data.periods.filter((p) => p.courseId === course.id).sort((a, b) => a.order - b.order)
        : [],
    [data.periods, course]
  );

  const courseStudents = useMemo(
    () =>
      course
        ? sortStudentsAlpha(
            data.students.filter((s) => s.courseId === course.id && s.status === 'activo')
          )
        : [],
    [data.students, course]
  );

  const allCourseEvals = useMemo(
    () =>
      course
        ? data.evaluations
            .filter((e) => e.courseId === course.id)
            .sort((a, b) => a.date.localeCompare(b.date))
        : [],
    [data.evaluations, course]
  );

  const visibleEvals = useMemo(
    () =>
      periodId === 'all'
        ? allCourseEvals
        : allCourseEvals.filter((e) => e.periodId === periodId),
    [allCourseEvals, periodId]
  );

  const activeMobileEval =
    visibleEvals.find((e) => e.id === mobileEvalId) || visibleEvals[0] || null;

  const gradeMap = useMemo(() => {
    const map = new Map<string, GradeRecord>();
    if (!course) return map;
    for (const g of data.grades) {
      if (g.courseId === course.id) {
        map.set(`${g.evaluationId}_${g.studentId}`, g);
      }
    }
    return map;
  }, [data.grades, course]);

  function openNewEvaluation() {
    setEditingEval(null);
    setEvTitle('');
    setEvPeriodId(
      periodId !== 'all' ? periodId : coursePeriods[0]?.id || ''
    );
    setEvCategory('examen');
    setEvDate(todayISO());
    setEvDesc('');
    setEvTrackDelivery(false);
    setEvIsMakeup(false);
    setEvMakeupFor('');
    setEvMakeupPolicy('reemplazar_si_mejora');
    setEvRubricId('');
    setEvalModalOpen(true);
  }

  function openEditEvaluation(ev: Evaluation) {
    setEditingEval(ev);
    setEvTitle(ev.title);
    setEvPeriodId(ev.periodId);
    setEvCategory(ev.category);
    setEvDate(ev.date);
    setEvDesc(ev.description || '');
    setEvTrackDelivery(ev.trackDelivery);
    setEvIsMakeup(Boolean(ev.isMakeup));
    setEvMakeupFor(ev.makeupForEvaluationId || '');
    setEvMakeupPolicy(ev.makeupPolicy || 'reemplazar_si_mejora');
    setEvRubricId(ev.rubricId || '');
    setEvalModalOpen(true);
  }

  function handleSaveEvaluation(e: React.FormEvent) {
    e.preventDefault();
    if (!course || !evTitle.trim()) return;
    const chosenPeriod = evPeriodId || coursePeriods[0]?.id || '';
    const payload = {
      periodId: chosenPeriod,
      title: evTitle.trim(),
      category: evCategory,
      date: evDate,
      description: evDesc.trim() || undefined,
      trackDelivery: evTrackDelivery,
      isMakeup: evIsMakeup,
      makeupForEvaluationId: evIsMakeup && evMakeupFor ? evMakeupFor : undefined,
      makeupPolicy: evIsMakeup ? evMakeupPolicy : undefined,
      rubricId: evRubricId || undefined,
    };

    if (editingEval) {
      updateEvaluation(editingEval.id, payload);
      toast('Evaluación actualizada.');
    } else {
      const created = addEvaluation({
        courseId: course.id,
        ...payload,
      });
      setMobileEvalId(created.id);
    }
    setEvalModalOpen(false);
  }

  function handleNumericChange(ev: Evaluation, studentId: string, raw: string) {
    if (!course) return;
    const existing = gradeMap.get(`${ev.id}_${studentId}`);
    const trimmed = raw.trim();
    const parsed = trimmed === '' ? null : Number(trimmed.replace(',', '.'));
    if (parsed !== null && Number.isNaN(parsed)) return;
    const maxVal = course.gradeScale === 'numeric_100' ? 100 : 10;
    const clamped =
      parsed === null ? null : Math.max(0, Math.min(maxVal, parsed));
    upsertGrade({
      courseId: course.id,
      evaluationId: ev.id,
      studentId,
      numericValue: clamped,
      conceptualValue: existing?.conceptualValue ?? null,
      deliveryStatus: existing?.deliveryStatus,
      rubricSelections: existing?.rubricSelections,
      comment: existing?.comment,
    });
  }

  function handleConceptualChange(ev: Evaluation, studentId: string, value: string) {
    if (!course) return;
    const existing = gradeMap.get(`${ev.id}_${studentId}`);
    upsertGrade({
      courseId: course.id,
      evaluationId: ev.id,
      studentId,
      numericValue: existing?.numericValue ?? null,
      conceptualValue: value || null,
      deliveryStatus: existing?.deliveryStatus,
      rubricSelections: existing?.rubricSelections,
      comment: existing?.comment,
    });
  }

  function handleDeliveryChange(ev: Evaluation, studentId: string, delivery: DeliveryStatus) {
    if (!course) return;
    const existing = gradeMap.get(`${ev.id}_${studentId}`);
    upsertGrade({
      courseId: course.id,
      evaluationId: ev.id,
      studentId,
      numericValue: existing?.numericValue ?? null,
      conceptualValue: existing?.conceptualValue ?? null,
      deliveryStatus: delivery,
      rubricSelections: existing?.rubricSelections,
      comment: existing?.comment,
    });
  }

  function openRubricGrader(ev: Evaluation, studentId: string, studentName: string) {
    const existing = gradeMap.get(`${ev.id}_${studentId}`);
    setRubricSelections(existing?.rubricSelections ? { ...existing.rubricSelections } : {});
    setRubricTarget({ evaluation: ev, studentId, studentName });
  }

  const activeRubric = rubricTarget?.evaluation.rubricId
    ? data.rubrics.find((r) => r.id === rubricTarget.evaluation.rubricId)
    : null;

  function applyRubricGrade() {
    if (!course || !rubricTarget || !activeRubric) return;
    const result = calculateRubricScore(activeRubric, rubricSelections, course.gradeScale);
    const existing = gradeMap.get(
      `${rubricTarget.evaluation.id}_${rubricTarget.studentId}`
    );
    upsertGrade({
      courseId: course.id,
      evaluationId: rubricTarget.evaluation.id,
      studentId: rubricTarget.studentId,
      numericValue: isConceptualScale(course.gradeScale) ? null : result.scaledNumeric,
      conceptualValue: isConceptualScale(course.gradeScale) ? result.conceptual : null,
      deliveryStatus: existing?.deliveryStatus ?? 'entregado',
      rubricSelections,
      comment: existing?.comment,
    });
    toast(
      `Nota aplicada desde rúbrica: ${
        isConceptualScale(course.gradeScale) ? result.conceptual : result.scaledNumeric
      }`
    );
    setRubricTarget(null);
  }

  const conceptualOpts = course ? getConceptualOptions(course.gradeScale) : [];

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Calificaciones y Promedios
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Planilla editable, promedios ponderados, control de entregas, recuperatorios y
              rúbricas.
            </p>
          </div>
          {course ? (
            <div className="flex flex-wrap items-center gap-2">
              {!isReadOnly ? (
                <Button size="sm" onClick={openNewEvaluation}>
                  <Plus className="h-4 w-4" /> Nueva evaluación / TP
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportCourseGradesExcel(
                    course,
                    courseStudents,
                    coursePeriods,
                    allCourseEvals,
                    data.grades.filter((g) => g.courseId === course.id)
                  )
                }
              >
                <Download className="h-4 w-4" /> Excel (.xlsx)
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportCourseCsv(
                    course,
                    courseStudents,
                    allCourseEvals,
                    data.grades.filter((g) => g.courseId === course.id),
                    data.attendance
                  )
                }
              >
                CSV
              </Button>
            </div>
          ) : null}
        </div>

        {!course ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Primero creá un curso"
            description="Creá un curso con alumnos para empezar a cargar evaluaciones y promedios."
            action={
              <Link href="/cursos">
                <Button>Ir a Cursos</Button>
              </Link>
            }
          />
        ) : (
          <>
            {/* Filters & Weight Info */}
            <Card className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Curso
                  </label>
                  <Select
                    value={course.id}
                    onChange={(e) => {
                      setCourseId(e.target.value);
                      setPeriodId('all');
                    }}
                  >
                    {cycleCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.yearDivision} — {c.subject} ({c.school})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Período
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPeriodId('all')}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        periodId === 'all'
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Anual
                    </button>
                    {coursePeriods.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPeriodId(p.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          periodId === p.id
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {course.useWeightedAverage ? (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="font-semibold text-teal-700 dark:text-teal-400">
                    Ponderación activa:
                  </span>
                  {Object.entries(course.weights)
                    .filter(([, w]) => w > 0)
                    .map(([cat, w]) => (
                      <Badge key={cat} variant="neutral">
                        {EVALUATION_CATEGORY_LABELS[cat as EvaluationCategory]}: {w}%
                      </Badge>
                    ))}
                </div>
              ) : null}
            </Card>

            {courseStudents.length === 0 ? (
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="Este curso todavía no tiene alumnos activos"
                description="Cargá o importá los estudiantes del curso desde la sección Cursos para registrar sus calificaciones."
                action={
                  <Link href={`/cursos?selected=${course.id}`}>
                    <Button>Ir a cargar alumnos</Button>
                  </Link>
                }
              />
            ) : visibleEvals.length === 0 ? (
              <EmptyState
                icon={<FileSpreadsheet className="h-6 w-6" />}
                title="No hay evaluaciones cargadas en este período"
                description="Creá un examen, trabajo práctico, participación o recuperatorio para empezar a calificar."
                action={
                  !isReadOnly ? (
                    <Button onClick={openNewEvaluation}>
                      <Plus className="h-4 w-4" /> Crear primera evaluación
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                {/* DESKTOP SPREADSHEET GRADEBOOK */}
                <Card className="hidden md:block overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-left">
                          <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800/95 py-3 px-4 font-semibold text-slate-700 dark:text-slate-200 min-w-[200px] border-r border-slate-200 dark:border-slate-700">
                            Estudiante ({courseStudents.length})
                          </th>
                          {visibleEvals.map((ev) => (
                            <th
                              key={ev.id}
                              className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 min-w-[148px] align-top border-r border-slate-100 dark:border-slate-800"
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span className="leading-snug">{ev.title}</span>
                                {!isReadOnly ? (
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openEditEvaluation(ev)}
                                      className="text-slate-400 hover:text-teal-700 p-0.5 cursor-pointer"
                                      title="Editar evaluación"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (
                                          window.confirm(
                                            `¿Eliminar "${ev.title}" y todas sus calificaciones?`
                                          )
                                        ) {
                                          deleteEvaluation(ev.id);
                                        }
                                      }}
                                      className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                                      title="Eliminar evaluación"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1 font-normal">
                                <Badge variant={ev.isMakeup ? 'amber' : 'neutral'} className="text-[10px] px-1.5 py-0">
                                  {ev.isMakeup ? (
                                    <>
                                      <RotateCcw className="h-2.5 w-2.5" /> Recup.
                                    </>
                                  ) : (
                                    EVALUATION_CATEGORY_LABELS[ev.category]
                                  )}
                                </Badge>
                                <span className="text-[10px] text-slate-400">
                                  {formatShortDateES(ev.date)}
                                </span>
                              </div>
                            </th>
                          ))}
                          <th className="py-3 px-4 text-center font-bold text-teal-800 dark:text-teal-300 bg-teal-50/60 dark:bg-teal-950/40 min-w-[105px]">
                            {periodId === 'all' ? 'Prom. Final' : 'Prom. Período'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {courseStudents.map((st) => {
                          const avg = calculateStudentAverage(
                            st.id,
                            course,
                            allCourseEvals,
                            data.grades,
                            periodId === 'all' ? undefined : periodId
                          );
                          const passing = isPassingNumeric(avg, course);

                          return (
                            <tr
                              key={st.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                            >
                              <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 py-2.5 px-4 font-medium text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800">
                                <Link
                                  href={`/alumnos/${st.id}`}
                                  className="hover:text-teal-700 dark:hover:text-teal-300"
                                >
                                  {studentFullName(st)}
                                </Link>
                              </td>

                              {visibleEvals.map((ev) => {
                                const rec = gradeMap.get(`${ev.id}_${st.id}`);
                                return (
                                  <td
                                    key={ev.id}
                                    className="py-2 px-2.5 border-r border-slate-100 dark:border-slate-800 align-top"
                                  >
                                    <div className="space-y-1.5">
                                      <div className="flex items-center gap-1">
                                        {isConceptualScale(course.gradeScale) ? (
                                          <select
                                            disabled={isReadOnly}
                                            value={rec?.conceptualValue || ''}
                                            onChange={(e) =>
                                              handleConceptualChange(ev, st.id, e.target.value)
                                            }
                                            className={`w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-semibold ${
                                              privacyMode ? 'privacy-blur' : ''
                                            }`}
                                          >
                                            <option value="">—</option>
                                            {conceptualOpts.map((o) => (
                                              <option key={o.value} value={o.value}>
                                                {o.value}
                                              </option>
                                            ))}
                                          </select>
                                        ) : (
                                          <input
                                            type="number"
                                            step={course.gradeScale === 'numeric_100' ? '1' : '0.5'}
                                            min={0}
                                            max={course.gradeScale === 'numeric_100' ? 100 : 10}
                                            disabled={isReadOnly}
                                            value={
                                              rec?.numericValue !== null &&
                                              rec?.numericValue !== undefined
                                                ? rec.numericValue
                                                : ''
                                            }
                                            onChange={(e) =>
                                              handleNumericChange(ev, st.id, e.target.value)
                                            }
                                            placeholder="—"
                                            className={`w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-center font-mono font-semibold text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
                                              privacyMode ? 'privacy-blur' : ''
                                            }`}
                                          />
                                        )}

                                        {ev.rubricId && !isReadOnly ? (
                                          <button
                                            type="button"
                                            title="Evaluar con rúbrica"
                                            onClick={() =>
                                              openRubricGrader(ev, st.id, studentFullName(st))
                                            }
                                            className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 hover:bg-teal-100 cursor-pointer"
                                          >
                                            <ClipboardList className="h-3.5 w-3.5" />
                                          </button>
                                        ) : null}
                                      </div>

                                      {ev.trackDelivery ? (
                                        <select
                                          disabled={isReadOnly}
                                          value={rec?.deliveryStatus || 'pendiente'}
                                          onChange={(e) =>
                                            handleDeliveryChange(
                                              ev,
                                              st.id,
                                              e.target.value as DeliveryStatus
                                            )
                                          }
                                          className={`w-full h-6 rounded-md border px-1.5 text-[10px] font-medium cursor-pointer ${
                                            DELIVERY_OPTIONS.find(
                                              (d) =>
                                                d.value === (rec?.deliveryStatus || 'pendiente')
                                            )?.color || ''
                                          }`}
                                        >
                                          {DELIVERY_OPTIONS.map((d) => (
                                            <option key={d.value} value={d.value}>
                                              {d.label}
                                            </option>
                                          ))}
                                        </select>
                                      ) : null}
                                    </div>
                                  </td>
                                );
                              })}

                              <td className="py-2.5 px-4 text-center bg-teal-50/30 dark:bg-teal-950/20">
                                <span
                                  className={`inline-flex items-center justify-center min-w-[44px] rounded-lg px-2 py-1 font-mono font-bold tabular-nums ${
                                    passing === false
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                                      : passing === true
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  <PrivateText privacyMode={privacyMode}>
                                    {numericToConceptual(avg, course.gradeScale)}
                                  </PrivateText>
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>

                {/* MOBILE CARD GRADE ENTRY */}
                <div className="md:hidden space-y-3">
                  <Card className="p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-semibold uppercase text-slate-400">
                        Evaluación activa para cargar
                      </label>
                      {activeMobileEval && !isReadOnly ? (
                        <button
                          type="button"
                          onClick={() => openEditEvaluation(activeMobileEval)}
                          className="text-xs text-teal-700 dark:text-teal-400 font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" /> Editar
                        </button>
                      ) : null}
                    </div>
                    <Select
                      value={activeMobileEval?.id || ''}
                      onChange={(e) => setMobileEvalId(e.target.value)}
                    >
                      {visibleEvals.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title} ({formatShortDateES(ev.date)})
                        </option>
                      ))}
                    </Select>
                  </Card>

                  {activeMobileEval
                    ? courseStudents.map((st) => {
                        const rec = gradeMap.get(`${activeMobileEval.id}_${st.id}`);
                        const avg = calculateStudentAverage(
                          st.id,
                          course,
                          allCourseEvals,
                          data.grades,
                          periodId === 'all' ? undefined : periodId
                        );
                        return (
                          <Card key={st.id} className="p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <Link
                                href={`/alumnos/${st.id}`}
                                className="font-semibold text-sm text-slate-900 dark:text-white"
                              >
                                {studentFullName(st)}
                              </Link>
                              <Badge variant="teal" className="tabular-nums">
                                Prom:{' '}
                                <PrivateText privacyMode={privacyMode}>
                                  {numericToConceptual(avg, course.gradeScale)}
                                </PrivateText>
                              </Badge>
                            </div>

                            <div className="flex items-center gap-2">
                              {isConceptualScale(course.gradeScale) ? (
                                <Select
                                  disabled={isReadOnly}
                                  value={rec?.conceptualValue || ''}
                                  onChange={(e) =>
                                    handleConceptualChange(
                                      activeMobileEval,
                                      st.id,
                                      e.target.value
                                    )
                                  }
                                >
                                  <option value="">Sin nota</option>
                                  {conceptualOpts.map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </Select>
                              ) : (
                                <Input
                                  type="number"
                                  step={course.gradeScale === 'numeric_100' ? '1' : '0.5'}
                                  min={0}
                                  max={course.gradeScale === 'numeric_100' ? 100 : 10}
                                  disabled={isReadOnly}
                                  value={
                                    rec?.numericValue !== null &&
                                    rec?.numericValue !== undefined
                                      ? rec.numericValue
                                      : ''
                                  }
                                  onChange={(e) =>
                                    handleNumericChange(
                                      activeMobileEval,
                                      st.id,
                                      e.target.value
                                    )
                                  }
                                  placeholder="Calificación..."
                                  className={privacyMode ? 'privacy-blur' : ''}
                                />
                              )}

                              {activeMobileEval.rubricId && !isReadOnly ? (
                                <Button
                                  size="md"
                                  variant="outline"
                                  onClick={() =>
                                    openRubricGrader(
                                      activeMobileEval,
                                      st.id,
                                      studentFullName(st)
                                    )
                                  }
                                >
                                  <ClipboardList className="h-4 w-4" />
                                </Button>
                              ) : null}
                            </div>

                            {activeMobileEval.trackDelivery ? (
                              <div className="grid grid-cols-4 gap-1">
                                {DELIVERY_OPTIONS.map((d) => (
                                  <button
                                    key={d.value}
                                    type="button"
                                    disabled={isReadOnly}
                                    onClick={() =>
                                      handleDeliveryChange(
                                        activeMobileEval,
                                        st.id,
                                        d.value
                                      )
                                    }
                                    className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                                      (rec?.deliveryStatus || 'pendiente') === d.value
                                        ? d.color
                                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                    }`}
                                  >
                                    {d.label}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </Card>
                        );
                      })
                    : null}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Create / Edit Evaluation Modal */}
      <Modal
        open={evalModalOpen}
        onClose={() => setEvalModalOpen(false)}
        title={
          editingEval
            ? 'Editar evaluación o trabajo práctico'
            : 'Nueva evaluación o trabajo práctico'
        }
        description="Podés activar control de entregas, vincular una rúbrica o asociarla como recuperatorio."
      >
        <form onSubmit={handleSaveEvaluation} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Título *
            </label>
            <Input
              required
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Ej. Parcial 2: Función Cuadrática"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Período
              </label>
              <Select value={evPeriodId} onChange={(e) => setEvPeriodId(e.target.value)}>
                {coursePeriods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Categoría
              </label>
              <Select
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value as EvaluationCategory)}
              >
                {Object.entries(EVALUATION_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Fecha
              </label>
              <Input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Rúbrica (opcional)
              </label>
              <Select value={evRubricId} onChange={(e) => setEvRubricId(e.target.value)}>
                <option value="">Sin rúbrica</option>
                {data.rubrics.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={evTrackDelivery}
                onChange={(e) => setEvTrackDelivery(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              Habilitar control de entregas (Entregado / Tarde / Pendiente / Rehacer)
            </label>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={evIsMakeup}
                onChange={(e) => setEvIsMakeup(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              Es instancia de recuperatorio / intensificación
            </label>

            {evIsMakeup ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Recupera la evaluación:
                  </label>
                  <Select value={evMakeupFor} onChange={(e) => setEvMakeupFor(e.target.value)}>
                    <option value="">— Seleccionar —</option>
                    {allCourseEvals
                      .filter((e) => !e.isMakeup && e.id !== editingEval?.id)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.title}
                        </option>
                      ))}
                  </Select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Regla de cálculo:
                  </label>
                  <Select
                    value={evMakeupPolicy}
                    onChange={(e) => setEvMakeupPolicy(e.target.value as MakeupPolicy)}
                  >
                    <option value="reemplazar_si_mejora">Reemplaza solo si mejora</option>
                    <option value="reemplazar_siempre">Reemplaza siempre</option>
                    <option value="promediar">Promedia con la original</option>
                  </Select>
                </div>
              </div>
            ) : null}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Descripción / contenidos (opcional)
            </label>
            <Textarea
              rows={2}
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              placeholder="Temas evaluados o criterios..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" onClick={() => setEvalModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              {editingEval ? 'Guardar cambios' : 'Crear evaluación'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Rubric Evaluator Modal */}
      <Modal
        open={Boolean(rubricTarget && activeRubric)}
        onClose={() => setRubricTarget(null)}
        title={activeRubric ? activeRubric.title : 'Evaluar con rúbrica'}
        description={
          rubricTarget
            ? `${rubricTarget.studentName} · ${rubricTarget.evaluation.title}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {activeRubric && course ? (
          <div className="space-y-4">
            {activeRubric.criteria.map((crit) => (
              <div
                key={crit.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {crit.title}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {crit.levels.map((lvl) => {
                    const selected = rubricSelections[crit.id] === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() =>
                          setRubricSelections((prev) => ({ ...prev, [crit.id]: lvl.id }))
                        }
                        className={`text-left rounded-xl border p-2.5 transition cursor-pointer ${
                          selected
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 dark:border-teal-500'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>{lvl.label}</span>
                          <span className="font-mono text-teal-700 dark:text-teal-300">
                            {lvl.points} pts
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {lvl.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {(() => {
              const preview = calculateRubricScore(
                activeRubric,
                rubricSelections,
                course.gradeScale
              );
              return (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 p-4">
                  <div className="text-xs">
                    <span className="text-slate-600 dark:text-slate-300">
                      Puntaje: <strong>{preview.totalPoints}</strong> / {preview.maxPoints} pts
                    </span>
                    <div className="text-sm font-bold text-teal-800 dark:text-teal-200 mt-0.5">
                      Calificación calculada:{' '}
                      {isConceptualScale(course.gradeScale)
                        ? preview.conceptual
                        : preview.scaledNumeric}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setRubricTarget(null)}>
                      Cancelar
                    </Button>
                    <Button onClick={applyRubricGrade}>Aplicar nota</Button>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}

export default function GradesPage() {
  return (
    <Suspense fallback={null}>
      <GradesContent />
    </Suspense>
  );
}
