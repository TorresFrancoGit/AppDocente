'use client';

import React, { use, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Copy,
  FileDown,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
  calculateAttendanceSummary,
  calculateStudentAverage,
  EVALUATION_CATEGORY_LABELS,
  formatGradeDisplay,
  gradeToNumeric,
  interpolateTemplate,
  numericToConceptual,
} from '@/lib/calculations';
import { exportStudentReportPdf } from '@/lib/export/pdf';
import { formatDateES, formatShortDateES, studentFullName, todayISO } from '@/lib/utils';
import type { ObservationTag } from '@/types/domain';

const TAG_META: Record<
  ObservationTag,
  { label: string; badge: 'emerald' | 'rose' | 'indigo' | 'amber' | 'sky' }
> = {
  avance: { label: 'Avance', badge: 'emerald' },
  dificultad: { label: 'Dificultad', badge: 'rose' },
  adaptacion: { label: 'Adaptación curricular', badge: 'indigo' },
  conducta: { label: 'Conducta', badge: 'amber' },
  familia: { label: 'Reunión / Familia', badge: 'sky' },
};

export default function StudentPortfolioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    data,
    isReadOnly,
    privacyMode,
    addObservation,
    deleteObservation,
    toast,
  } = useApp();

  const student = data.students.find((s) => s.id === id);
  const course = student
    ? data.courses.find((c) => c.id === student.courseId)
    : undefined;

  const [obsTag, setObsTag] = useState<ObservationTag>('avance');
  const [obsDate, setObsDate] = useState(todayISO());
  const [obsContent, setObsContent] = useState('');
  const [obsSensitive, setObsSensitive] = useState(false);
  const [tagFilter, setTagFilter] = useState<'all' | ObservationTag>('all');

  // Message modal
  const [msgModalOpen, setMsgModalOpen] = useState(false);
  const [selectedTplId, setSelectedTplId] = useState(
    data.messageTemplates[0]?.id || ''
  );
  const [customMsg, setCustomMsg] = useState('');

  const coursePeriods = useMemo(
    () =>
      course
        ? data.periods
            .filter((p) => p.courseId === course.id)
            .sort((a, b) => a.order - b.order)
        : [],
    [data.periods, course]
  );

  const courseEvals = useMemo(
    () =>
      course
        ? data.evaluations
            .filter((e) => e.courseId === course.id)
            .sort((a, b) => a.date.localeCompare(b.date))
        : [],
    [data.evaluations, course]
  );

  const studentGrades = useMemo(
    () => (student ? data.grades.filter((g) => g.studentId === student.id) : []),
    [data.grades, student]
  );

  const studentObservations = useMemo(
    () =>
      student
        ? data.observations
            .filter((o) => o.studentId === student.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [data.observations, student]
  );

  const filteredObservations = useMemo(
    () =>
      tagFilter === 'all'
        ? studentObservations
        : studentObservations.filter((o) => o.tag === tagFilter),
    [studentObservations, tagFilter]
  );

  const attendanceSummary = useMemo(
    () =>
      student && course
        ? calculateAttendanceSummary(student.id, course, data.attendance)
        : null,
    [student, course, data.attendance]
  );

  const finalAvg = useMemo(
    () =>
      student && course
        ? calculateStudentAverage(student.id, course, courseEvals, data.grades)
        : null,
    [student, course, courseEvals, data.grades]
  );

  // Evolution chart data for grades
  const gradeChartData = useMemo(() => {
    if (!course || !student) return [];
    const byEval = new Map(studentGrades.map((g) => [g.evaluationId, g]));
    return courseEvals
      .map((ev) => {
        const val = gradeToNumeric(byEval.get(ev.id), course.gradeScale);
        if (val === null) return null;
        return {
          name: `${formatShortDateES(ev.date)} · ${ev.title.slice(0, 14)}`,
          nota: val,
        };
      })
      .filter((x): x is { name: string; nota: number } => x !== null);
  }, [course, student, courseEvals, studentGrades]);

  // Attendance chart data by period
  const attChartData = useMemo(() => {
    if (!course || !student) return [];
    return coursePeriods.map((p) => {
      const s = calculateAttendanceSummary(student.id, course, data.attendance, p);
      return {
        periodo: p.name,
        porcentaje: s.totalClasses > 0 ? s.percentage : 0,
        clases: s.totalClasses,
      };
    });
  }, [course, student, coursePeriods, data.attendance]);

  if (!student || !course || !attendanceSummary) {
    return (
      <AppShell>
        <EmptyState
          icon={<ArrowLeft className="h-6 w-6" />}
          title="Estudiante no encontrado"
          description="El legajo que buscás no existe o pertenece a otro ciclo o cuenta."
          action={
            <Link href="/cursos">
              <Button>Volver a Cursos</Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  function handleAddObservation(e: React.FormEvent) {
    e.preventDefault();
    if (!obsContent.trim() || !student || !course) return;
    addObservation({
      courseId: course.id,
      studentId: student.id,
      date: obsDate,
      tag: obsTag,
      content: obsContent.trim(),
      sensitive: obsSensitive,
    });
    setObsContent('');
    setObsSensitive(false);
  }

  function openMessageModal() {
    const tpl =
      data.messageTemplates.find((t) => t.id === selectedTplId) ||
      data.messageTemplates[0];
    if (tpl && student && course && attendanceSummary) {
      setSelectedTplId(tpl.id);
      setCustomMsg(
        interpolateTemplate(tpl.body, {
          alumno: `${student.firstName} ${student.lastName}`,
          curso: course.yearDivision,
          materia: course.subject,
          escuela: course.school,
          promedio: numericToConceptual(finalAvg, course.gradeScale),
          asistencia: String(attendanceSummary.percentage),
          docente: data.profile.name || 'Docente',
        })
      );
    } else {
      setCustomMsg('');
    }
    setMsgModalOpen(true);
  }

  function handleTemplateChange(nextId: string) {
    setSelectedTplId(nextId);
    const tpl = data.messageTemplates.find((t) => t.id === nextId);
    if (tpl && student && course && attendanceSummary) {
      setCustomMsg(
        interpolateTemplate(tpl.body, {
          alumno: `${student.firstName} ${student.lastName}`,
          curso: course.yearDivision,
          materia: course.subject,
          escuela: course.school,
          promedio: numericToConceptual(finalAvg, course.gradeScale),
          asistencia: String(attendanceSummary.percentage),
          docente: data.profile.name || 'Docente',
        })
      );
    }
  }

  const gradeByEval = new Map(studentGrades.map((g) => [g.evaluationId, g]));

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Link
              href={`/cursos?selected=${course.id}`}
              className="mt-1 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                  {studentFullName(student)}
                </h1>
                <Badge variant="teal">
                  {course.yearDivision} · {course.subject}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {course.school} {student.dni ? `· DNI ${student.dni}` : ''}{' '}
                {student.guardianName ? `· Responsable: ${student.guardianName}` : ''}{' '}
                {student.guardianPhone ? `(${student.guardianPhone})` : ''}{' '}
                {student.email ? `· ${student.email}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={openMessageModal}>
              <MessageSquare className="h-4 w-4" /> Comunicar
            </Button>
            <Button
              size="sm"
              onClick={() =>
                exportStudentReportPdf({
                  profile: data.profile,
                  course,
                  student,
                  periods: coursePeriods,
                  evaluations: courseEvals,
                  grades: studentGrades,
                  attendanceSummary,
                  observations: studentObservations.filter((o) => !o.sensitive),
                })
              }
            >
              <FileDown className="h-4 w-4" /> Informe PDF
            </Button>
          </div>
        </div>

        {/* Summary KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Promedio general</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              <PrivateText privacyMode={privacyMode}>
                {numericToConceptual(finalAvg, course.gradeScale)}
              </PrivateText>
            </div>
            <div className="text-[11px] text-slate-400">
              Mín. aprobación: {course.passingGrade}
            </div>
          </Card>

          <Card className="p-4">
            <div className="text-xs text-slate-500">Asistencia acumulada</div>
            <div
              className={`mt-1 text-2xl font-bold tabular-nums ${
                attendanceSummary.atRisk
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {attendanceSummary.percentage}%
            </div>
            <div className="text-[11px] text-slate-400">
              {attendanceSummary.present}P · {attendanceSummary.absent}A ·{' '}
              {attendanceSummary.tardy}T · {attendanceSummary.justified}J
            </div>
          </Card>

          <Card className="p-4">
            <div className="text-xs text-slate-500">Promedios por período</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {coursePeriods.map((p) => {
                const pAvg = calculateStudentAverage(
                  student.id,
                  course,
                  courseEvals,
                  data.grades,
                  p.id
                );
                return (
                  <Badge key={p.id} variant="neutral" className="tabular-nums">
                    {p.order}°:{' '}
                    <PrivateText privacyMode={privacyMode}>
                      {numericToConceptual(pAvg, course.gradeScale)}
                    </PrivateText>
                  </Badge>
                );
              })}
            </div>
          </Card>

          <Card className="p-4">
            <div className="text-xs text-slate-500">Bitácora pedagógica</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {studentObservations.length}
            </div>
            <div className="text-[11px] text-slate-400">observaciones registradas</div>
          </Card>
        </div>

        {/* Evolution Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Evolución de calificaciones
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Rendimiento en cada evaluación frente a la nota mínima ({course.passingGrade})
            </p>
            {privacyMode ? (
              <div className="h-52 flex items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-700 dark:text-amber-300">
                Gráfico oculto por Modo Privacidad.
              </div>
            ) : gradeChartData.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-xs text-slate-400">
                Sin calificaciones suficientes para graficar.
              </div>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={gradeChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis
                      domain={[0, course.gradeScale === 'numeric_100' ? 100 : 10]}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip />
                    <ReferenceLine
                      y={course.passingGrade}
                      stroke="#e11d48"
                      strokeDasharray="4 4"
                    />
                    <Line
                      type="monotone"
                      dataKey="nota"
                      stroke="#0f766e"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0f766e' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Asistencia por período (%)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Umbral mínimo del curso: {course.minAttendancePct}%
            </p>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="periodo" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <ReferenceLine
                    y={course.minAttendancePct}
                    stroke="#d97706"
                    strokeDasharray="4 4"
                  />
                  <Bar dataKey="porcentaje" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Grades Table + Pedagogical Log */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Grades list */}
          <Card className="lg:col-span-6 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Detalle de evaluaciones ({courseEvals.length})
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {courseEvals.map((ev) => {
                const rec = gradeByEval.get(ev.id);
                return (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {ev.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatDateES(ev.date)} · {EVALUATION_CATEGORY_LABELS[ev.category]}
                        {ev.trackDelivery && rec?.deliveryStatus
                          ? ` · ${rec.deliveryStatus}`
                          : ''}
                      </div>
                    </div>
                    <Badge variant="teal" className="font-mono tabular-nums shrink-0">
                      <PrivateText privacyMode={privacyMode}>
                        {formatGradeDisplay(rec, course.gradeScale)}
                      </PrivateText>
                    </Badge>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Pedagogical Log */}
          <Card className="lg:col-span-6 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Bitácora pedagógica
              </h2>
              <Select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value as 'all' | ObservationTag)}
                className="w-44 h-8 text-xs"
              >
                <option value="all">Todas las etiquetas</option>
                {Object.entries(TAG_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </div>

            {!isReadOnly ? (
              <form
                onSubmit={handleAddObservation}
                className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-2.5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={obsTag}
                    onChange={(e) => setObsTag(e.target.value as ObservationTag)}
                    className="h-9 text-xs"
                  >
                    {Object.entries(TAG_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </Select>
                  <Input
                    type="date"
                    value={obsDate}
                    onChange={(e) => setObsDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <Textarea
                  rows={2}
                  required
                  value={obsContent}
                  onChange={(e) => setObsContent(e.target.value)}
                  placeholder="Registrar avance, dificultad, adaptación curricular o acuerdo con la familia..."
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={obsSensitive}
                      onChange={(e) => setObsSensitive(e.target.checked)}
                      className="accent-teal-700"
                    />
                    Confidencial (excluir del PDF y ocultar en proyector)
                  </label>
                  <Button type="submit" size="sm">
                    <Plus className="h-3.5 w-3.5" /> Guardar
                  </Button>
                </div>
              </form>
            ) : null}

            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {filteredObservations.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Sin observaciones registradas todavía.
                </p>
              ) : (
                filteredObservations.map((obs) => {
                  const meta = TAG_META[obs.tag];
                  const hideContent = privacyMode && obs.sensitive;
                  return (
                    <div
                      key={obs.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={meta.badge}>{meta.label}</Badge>
                          <span className="text-[11px] text-slate-400">
                            {formatDateES(obs.date)}
                          </span>
                          {obs.sensitive ? (
                            <span title="Confidencial">
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                            </span>
                          ) : null}
                        </div>
                        {!isReadOnly ? (
                          <button
                            type="button"
                            onClick={() => deleteObservation(obs.id)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                      <p
                        className={`text-xs text-slate-700 dark:text-slate-200 leading-relaxed ${
                          hideContent ? 'privacy-blur' : ''
                        }`}
                      >
                        {obs.content}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Communication Template Modal */}
      <Modal
        open={msgModalOpen}
        onClose={() => setMsgModalOpen(false)}
        title="Plantilla de comunicación rápida"
        description={`Mensaje prearmado para ${studentFullName(student)}`}
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Plantilla
            </label>
            {data.messageTemplates.length > 0 ? (
              <Select
                value={selectedTplId}
                onChange={(e) => handleTemplateChange(e.target.value)}
              >
                {data.messageTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            ) : (
              <p className="text-xs text-slate-500">
                No tenés plantillas guardadas todavía. Escribí tu mensaje abajo o creá plantillas
                en{' '}
                <Link href="/herramientas" className="text-teal-700 dark:text-teal-400 underline">
                  Aula y Rúbricas
                </Link>
                .
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Mensaje (editable antes de enviar)
            </label>
            <Textarea
              rows={5}
              value={customMsg}
              onChange={(e) => setCustomMsg(e.target.value)}
            />
          </div>

          {!student.guardianPhone ? (
            <p className="text-[11px] text-slate-500">
              No hay teléfono guardado para el responsable: WhatsApp te permitirá elegir el
              contacto al abrirse.
            </p>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(customMsg);
                toast('Mensaje copiado al portapapeles.');
              }}
            >
              <Copy className="h-4 w-4" /> Copiar texto
            </Button>
            <a
              href={`https://wa.me/${(student.guardianPhone || '').replace(/\D/g, '')}?text=${encodeURIComponent(customMsg)}`}
              target="_blank"
              rel="noreferrer"
            >
              <Button>
                <Send className="h-4 w-4" /> Abrir en WhatsApp
              </Button>
            </a>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
