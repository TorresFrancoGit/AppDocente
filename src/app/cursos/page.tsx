'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ClipboardCheck,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  UserPlus,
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
  calculateAttendanceSummary,
  calculateStudentAverage,
  isConceptualScale,
  numericToConceptual,
  SCALE_LABELS,
} from '@/lib/calculations';
import {
  downloadStudentsTemplate,
  exportCourseCsv,
  parseStudentsSpreadsheet,
  type ParsedSpreadsheet,
} from '@/lib/export/excel';
import {
  COURSE_COLOR_STYLES,
  DAY_NAMES_SHORT,
  sortStudentsAlpha,
  studentFullName,
} from '@/lib/utils';
import type {
  CategoryWeights,
  Course,
  CourseColor,
  GradeScale,
  PeriodScheme,
  ScheduleSlot,
  Shift,
  Student,
  StudentStatus,
} from '@/types/domain';

const COLORS: CourseColor[] = ['teal', 'indigo', 'amber', 'rose', 'emerald', 'sky', 'violet'];

const DEFAULT_WEIGHTS: CategoryWeights = {
  examen: 50,
  tp: 30,
  participacion: 20,
  proyecto: 0,
  oral: 0,
};

function CoursesContent() {
  const searchParams = useSearchParams();
  const initialSelected = searchParams.get('selected');

  const {
    data,
    cycleCourses,
    isReadOnly,
    privacyMode,
    addCourse,
    updateCourse,
    deleteCourse,
    addStudent,
    addStudentsBulk,
    updateStudent,
    deleteStudent,
    toast,
  } = useApp();

  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialSelected || cycleCourses[0]?.id || ''
  );

  const selectedCourse = useMemo(
    () => cycleCourses.find((c) => c.id === selectedCourseId) || cycleCourses[0] || null,
    [cycleCourses, selectedCourseId]
  );

  useEffect(() => {
    setStudentQuery('');
  }, [selectedCourse?.id]);

  // Course modal state
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [school, setSchool] = useState(data.profile.defaultSchool || '');
  const [yearDivision, setYearDivision] = useState('');
  const [subject, setSubject] = useState('');
  const [shift, setShift] = useState<Shift>('Mañana');
  const [color, setColor] = useState<CourseColor>('teal');
  const [periodScheme, setPeriodScheme] = useState<PeriodScheme>('trimestres');
  const [gradeScale, setGradeScale] = useState<GradeScale>('numeric_10');
  const [passingGrade, setPassingGrade] = useState(7);
  const [minAttendancePct, setMinAttendancePct] = useState(75);
  const [tardiesPerAbsence, setTardiesPerAbsence] = useState(2);
  const [useWeightedAverage, setUseWeightedAverage] = useState(true);
  const [weights, setWeights] = useState<CategoryWeights>(DEFAULT_WEIGHTS);
  const [schedule, setSchedule] = useState<ScheduleSlot[]>([
    { dayOfWeek: 1, startTime: '08:00', endTime: '09:20', classroom: '' },
  ]);

  // Student modal state
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [stLastName, setStLastName] = useState('');
  const [stFirstName, setStFirstName] = useState('');
  const [stDni, setStDni] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stGuardianName, setStGuardianName] = useState('');
  const [stGuardianPhone, setStGuardianPhone] = useState('');
  const [stStatus, setStStatus] = useState<StudentStatus>('activo');
  const [stNotes, setStNotes] = useState('');

  // Filters
  const [studentQuery, setStudentQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | StudentStatus>('activo');

  // Bulk Excel/CSV import modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [parsedSheet, setParsedSheet] = useState<ParsedSpreadsheet | null>(null);
  const [colMap, setColMap] = useState({
    lastName: '',
    firstName: '',
    dni: '',
    email: '',
    guardianName: '',
    guardianPhone: '',
  });

  function openNewCourse() {
    setEditingCourse(null);
    setSchool(data.profile.defaultSchool || '');
    setYearDivision('');
    setSubject('');
    setShift('Mañana');
    setColor('teal');
    setPeriodScheme('trimestres');
    setGradeScale('numeric_10');
    setPassingGrade(7);
    setMinAttendancePct(75);
    setTardiesPerAbsence(2);
    setUseWeightedAverage(true);
    setWeights(DEFAULT_WEIGHTS);
    setSchedule([{ dayOfWeek: 1, startTime: '08:00', endTime: '09:20', classroom: '' }]);
    setCourseModalOpen(true);
  }

  function openEditCourse(course: Course) {
    setEditingCourse(course);
    setSchool(course.school);
    setYearDivision(course.yearDivision);
    setSubject(course.subject);
    setShift(course.shift);
    setColor(course.color);
    setPeriodScheme(course.periodScheme);
    setGradeScale(course.gradeScale);
    setPassingGrade(course.passingGrade);
    setMinAttendancePct(course.minAttendancePct);
    setTardiesPerAbsence(course.tardiesPerAbsence);
    setUseWeightedAverage(course.useWeightedAverage);
    setWeights({ ...course.weights });
    setSchedule(course.schedule.length ? [...course.schedule] : []);
    setCourseModalOpen(true);
  }

  function handleSaveCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!yearDivision.trim() || !subject.trim()) return;
    if (editingCourse) {
      updateCourse(editingCourse.id, {
        school: school.trim() || 'Institución',
        yearDivision: yearDivision.trim(),
        subject: subject.trim(),
        shift,
        color,
        gradeScale,
        passingGrade: Number(passingGrade) || 6,
        minAttendancePct: Number(minAttendancePct) || 75,
        tardiesPerAbsence: Number(tardiesPerAbsence) || 2,
        useWeightedAverage,
        weights,
        schedule,
      });
      toast('Curso actualizado.');
    } else {
      const created = addCourse({
        school: school.trim() || 'Institución',
        yearDivision: yearDivision.trim(),
        subject: subject.trim(),
        shift,
        color,
        periodScheme,
        gradeScale,
        passingGrade: Number(passingGrade) || 6,
        minAttendancePct: Number(minAttendancePct) || 75,
        tardiesPerAbsence: Number(tardiesPerAbsence) || 2,
        useWeightedAverage,
        weights,
        schedule,
        seatRows: 4,
        seatCols: 4,
      });
      setSelectedCourseId(created.id);
    }
    setCourseModalOpen(false);
  }

  function openNewStudent() {
    setEditingStudent(null);
    setStLastName('');
    setStFirstName('');
    setStDni('');
    setStEmail('');
    setStGuardianName('');
    setStGuardianPhone('');
    setStStatus('activo');
    setStNotes('');
    setStudentModalOpen(true);
  }

  function openEditStudent(st: Student) {
    setEditingStudent(st);
    setStLastName(st.lastName);
    setStFirstName(st.firstName);
    setStDni(st.dni || '');
    setStEmail(st.email || '');
    setStGuardianName(st.guardianName || '');
    setStGuardianPhone(st.guardianPhone || '');
    setStStatus(st.status);
    setStNotes(st.notes || '');
    setStudentModalOpen(true);
  }

  function handleSaveStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse || !stLastName.trim() || !stFirstName.trim()) return;
    const payload = {
      lastName: stLastName.trim(),
      firstName: stFirstName.trim(),
      dni: stDni.trim() || undefined,
      email: stEmail.trim() || undefined,
      guardianName: stGuardianName.trim() || undefined,
      guardianPhone: stGuardianPhone.trim() || undefined,
      status: stStatus,
      notes: stNotes.trim() || undefined,
    };
    if (editingStudent) {
      updateStudent(editingStudent.id, payload);
      toast('Datos del alumno actualizados.');
    } else {
      addStudent({ ...payload, courseId: selectedCourse.id });
    }
    setStudentModalOpen(false);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseStudentsSpreadsheet(file);
      setParsedSheet(parsed);
      const findCol = (patterns: string[]) =>
        parsed.headers.find((h) =>
          patterns.some((p) => h.toLowerCase().includes(p))
        ) || '';
      setColMap({
        lastName: findCol(['apellido', 'surname', 'last']),
        firstName: findCol(['nombre', 'name', 'first']),
        dni: findCol(['dni', 'documento', 'doc']),
        email: findCol(['email', 'correo', 'mail']),
        guardianName: findCol(['responsable', 'tutor', 'familia', 'madre', 'padre']),
        guardianPhone: findCol(['tel', 'cel', 'whatsapp', 'phone']),
      });
    } catch {
      toast('No se pudo leer el archivo. Usá formato .xlsx o .csv.', 'error');
    }
  }

  function confirmImport() {
    if (!selectedCourse || !parsedSheet) return;
    const items = parsedSheet.rows
      .map((r) => {
        let lastName = colMap.lastName ? r[colMap.lastName] : '';
        let firstName = colMap.firstName ? r[colMap.firstName] : '';
        // Support combined "Apellido, Nombre" if only one column mapped
        if (lastName && !firstName && lastName.includes(',')) {
          const [a, b] = lastName.split(',');
          lastName = a.trim();
          firstName = (b || '').trim();
        }
        return {
          lastName,
          firstName: firstName || 'Sin nombre',
          dni: colMap.dni ? r[colMap.dni] || undefined : undefined,
          email: colMap.email ? r[colMap.email] || undefined : undefined,
          guardianName: colMap.guardianName ? r[colMap.guardianName] || undefined : undefined,
          guardianPhone: colMap.guardianPhone ? r[colMap.guardianPhone] || undefined : undefined,
          status: 'activo' as const,
        };
      })
      .filter((i) => i.lastName.trim().length > 0);

    if (items.length === 0) {
      toast('Seleccioná al menos la columna de Apellido.', 'error');
      return;
    }
    addStudentsBulk(selectedCourse.id, items);
    setImportModalOpen(false);
    setParsedSheet(null);
  }

  const courseStudents = useMemo(() => {
    if (!selectedCourse) return [];
    const q = studentQuery.trim().toLowerCase();
    return sortStudentsAlpha(
      data.students.filter((s) => {
        if (s.courseId !== selectedCourse.id) return false;
        if (statusFilter !== 'todos' && s.status !== statusFilter) return false;
        if (!q) return true;
        return (
          studentFullName(s).toLowerCase().includes(q) ||
          (s.dni || '').toLowerCase().includes(q)
        );
      })
    );
  }, [data.students, selectedCourse, studentQuery, statusFilter]);

  const weightTotal =
    weights.examen + weights.tp + weights.participacion + weights.proyecto + weights.oral;

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Cursos y Alumnos
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Administrá divisiones, reglas de evaluación, listas de estudiantes e importación
              masiva.
            </p>
          </div>
          {!isReadOnly ? (
            <Button onClick={openNewCourse}>
              <Plus className="h-4 w-4" /> Nuevo curso
            </Button>
          ) : null}
        </div>

        {cycleCourses.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Sin cursos en este ciclo lectivo"
            description="Creá tu primer curso indicando escuela, año/división, materia y criterios de calificación y asistencia."
            action={
              !isReadOnly ? (
                <Button onClick={openNewCourse}>
                  <Plus className="h-4 w-4" /> Crear curso
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Course List Column */}
            <div className="lg:col-span-4 space-y-2.5">
              {cycleCourses.map((course) => {
                const style = COURSE_COLOR_STYLES[course.color] || COURSE_COLOR_STYLES.teal;
                const active = selectedCourse?.id === course.id;
                const count = data.students.filter(
                  (s) => s.courseId === course.id && s.status === 'activo'
                ).length;
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => setSelectedCourseId(course.id)}
                    className={`w-full text-left rounded-2xl border p-4 transition cursor-pointer border-l-4 ${style.border} ${
                      active
                        ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/30 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {course.yearDivision} — {course.subject}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {course.school}
                        </div>
                      </div>
                      <Badge variant="neutral">{count} alum.</Badge>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Turno {course.shift}</span>
                      <span>·</span>
                      <span>Mín. asist. {course.minAttendancePct}%</span>
                      {course.schedule.length > 0 ? (
                        <>
                          <span>·</span>
                          <span>
                            {course.schedule
                              .map((sl) => `${DAY_NAMES_SHORT[sl.dayOfWeek]} ${sl.startTime}`)
                              .join(', ')}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Course Detail & Roster */}
            {selectedCourse ? (
              <div className="lg:col-span-8 space-y-4">
                <Card className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {selectedCourse.yearDivision} · {selectedCourse.subject}
                        </h2>
                        <Badge variant="teal">{selectedCourse.periodScheme}</Badge>
                        {selectedCourse.useWeightedAverage ? (
                          <Badge variant="indigo">Promedio ponderado</Badge>
                        ) : (
                          <Badge variant="neutral">Promedio simple</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {selectedCourse.school} · Turno {selectedCourse.shift} · Escala:{' '}
                        {SCALE_LABELS[selectedCourse.gradeScale]} · Aprueba con{' '}
                        {selectedCourse.passingGrade} · {selectedCourse.tardiesPerAbsence}{' '}
                        tardanzas = 1 falta
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!isReadOnly ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditCourse(selectedCourse)}
                          >
                            <Settings2 className="h-3.5 w-3.5" /> Reglas
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `¿Eliminar el curso ${selectedCourse.yearDivision} — ${selectedCourse.subject} y todos sus registros?`
                                )
                              ) {
                                deleteCourse(selectedCourse.id);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Quick Course Actions */}
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    <Link href={`/asistencia?curso=${selectedCourse.id}`}>
                      <Button size="sm" variant="primary">
                        <ClipboardCheck className="h-3.5 w-3.5" /> Tomar asistencia
                      </Button>
                    </Link>
                    <Link href={`/notas?curso=${selectedCourse.id}`}>
                      <Button size="sm" variant="outline">
                        <FileSpreadsheet className="h-3.5 w-3.5" /> Planilla de notas
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        exportCourseCsv(
                          selectedCourse,
                          data.students.filter((s) => s.courseId === selectedCourse.id),
                          data.evaluations.filter((e) => e.courseId === selectedCourse.id),
                          data.grades.filter((g) => g.courseId === selectedCourse.id),
                          data.attendance
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" /> Exportar CSV
                    </Button>
                  </div>
                </Card>

                {/* Students Roster Card */}
                <Card className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Nómina de alumnos ({courseStudents.length})
                    </h3>
                    {!isReadOnly ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setParsedSheet(null);
                            setImportModalOpen(true);
                          }}
                        >
                          <Upload className="h-3.5 w-3.5" /> Importar Excel/CSV
                        </Button>
                        <Button size="sm" onClick={openNewStudent}>
                          <UserPlus className="h-3.5 w-3.5" /> Agregar alumno
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {/* Search & status filter */}
                  <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
                    <div className="relative flex-1">
                      <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                      <Input
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                        placeholder="Buscar por apellido, nombre o DNI..."
                        className="pl-9"
                      />
                    </div>
                    <Select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'todos' | StudentStatus)
                      }
                      className="sm:w-40"
                    >
                      <option value="activo">Solo activos</option>
                      <option value="todos">Todos los estados</option>
                      <option value="pase">Con pase</option>
                      <option value="egresado">Egresados</option>
                    </Select>
                  </div>

                  {courseStudents.length === 0 ? (
                    <EmptyState
                      icon={<UserPlus className="h-5 w-5" />}
                      title="No hay alumnos para mostrar"
                      description="Agregá estudiantes manualmente o importá tu planilla de Excel/CSV en segundos."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {courseStudents.map((st, idx) => {
                        const avg = calculateStudentAverage(
                          st.id,
                          selectedCourse,
                          data.evaluations,
                          data.grades
                        );
                        const att = calculateAttendanceSummary(
                          st.id,
                          selectedCourse,
                          data.attendance
                        );
                        return (
                          <div
                            key={st.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-xs font-mono text-slate-400 w-5 text-right shrink-0">
                                {idx + 1}.
                              </span>
                              <div className="min-w-0">
                                <Link
                                  href={`/alumnos/${st.id}`}
                                  className="text-sm font-semibold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300 transition truncate block"
                                >
                                  {studentFullName(st)}
                                </Link>
                                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                                  {st.dni ? <span>DNI {st.dni}</span> : null}
                                  {st.status !== 'activo' ? (
                                    <Badge variant="amber">{st.status}</Badge>
                                  ) : null}
                                  {st.guardianName ? (
                                    <span className="truncate">Resp.: {st.guardianName}</span>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2 pl-8 sm:pl-0">
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={
                                    avg !== null && avg < selectedCourse.passingGrade
                                      ? 'rose'
                                      : 'teal'
                                  }
                                  className="tabular-nums"
                                >
                                  Prom:{' '}
                                  <PrivateText privacyMode={privacyMode}>
                                    {numericToConceptual(avg, selectedCourse.gradeScale)}
                                  </PrivateText>
                                </Badge>
                                <Badge
                                  variant={att.atRisk ? 'rose' : 'emerald'}
                                  className="tabular-nums"
                                >
                                  Asist: {att.percentage}%
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1">
                                <Link href={`/alumnos/${st.id}`}>
                                  <Button size="sm" variant="ghost">
                                    Legajo
                                  </Button>
                                </Link>
                                {!isReadOnly ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditStudent(st)}
                                      aria-label="Editar alumno"
                                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 cursor-pointer"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (
                                          window.confirm(
                                            `¿Eliminar a ${studentFullName(st)} del curso?`
                                          )
                                        ) {
                                          deleteStudent(st.id);
                                        }
                                      }}
                                      aria-label="Eliminar alumno"
                                      className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Create / Edit Course Modal */}
      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? 'Configurar curso y reglas' : 'Nuevo curso de secundaria'}
        description="Definí la institución, horario, escala de calificaciones, ponderaciones y umbral de asistencia."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Escuela / Institución
              </label>
              <Input
                required
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder='Ej. E.E.S. N° 12 "Domingo F. Sarmiento"'
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Año y División
              </label>
              <Input
                required
                value={yearDivision}
                onChange={(e) => setYearDivision(e.target.value)}
                placeholder="Ej. 3° B"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Materia / Espacio curricular
              </label>
              <Input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ej. Matemática"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Turno
              </label>
              <Select value={shift} onChange={(e) => setShift(e.target.value as Shift)}>
                <option value="Mañana">Mañana</option>
                <option value="Tarde">Tarde</option>
                <option value="Vespertino">Vespertino</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                División de períodos
              </label>
              <Select
                value={periodScheme}
                disabled={Boolean(editingCourse)}
                onChange={(e) => setPeriodScheme(e.target.value as PeriodScheme)}
              >
                <option value="trimestres">Trimestres (3)</option>
                <option value="cuatrimestres">Cuatrimestres (2)</option>
                <option value="bimestres">Bimestres (4)</option>
              </Select>
            </div>
          </div>

          {/* Color selector */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Color identificador
            </label>
            <div className="flex items-center gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full ${COURSE_COLOR_STYLES[c].dot} transition cursor-pointer ${
                    color === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : 'opacity-65 hover:opacity-100'
                  }`}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </div>

          {/* Rules */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Reglas de calificación y asistencia
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-500 mb-1">Escala de calificación</label>
                <Select
                  value={gradeScale}
                  onChange={(e) => {
                    const next = e.target.value as GradeScale;
                    setGradeScale(next);
                    if (next === 'numeric_100') setPassingGrade(60);
                    else setPassingGrade(7);
                  }}
                >
                  <option value="numeric_10">Numérica (1 a 10)</option>
                  <option value="numeric_100">Numérica (1 a 100)</option>
                  <option value="conceptual_tea">Conceptual (TEA / TEP / TED)</option>
                  <option value="conceptual_logro">
                    Conceptual (Destacado / Logrado / En proceso / Inicial)
                  </option>
                </Select>
              </div>
              {!isConceptualScale(gradeScale) ? (
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Nota mínima aprobación
                  </label>
                  <Input
                    type="number"
                    step="0.5"
                    min={1}
                    max={gradeScale === 'numeric_100' ? 100 : 10}
                    value={passingGrade}
                    onChange={(e) => setPassingGrade(Number(e.target.value))}
                  />
                </div>
              ) : (
                <div className="flex items-center text-[11px] text-slate-500 dark:text-slate-400 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2">
                  En escala conceptual, la aprobación se calcula automáticamente según nivel
                  alcanzado.
                </div>
              )}
              <div>
                <label className="block text-xs text-slate-500 mb-1">% Mínimo asistencia</label>
                <Input
                  type="number"
                  min={10}
                  max={100}
                  value={minAttendancePct}
                  onChange={(e) => setMinAttendancePct(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Tardanzas equivalentes a 1 falta
                </label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={tardiesPerAbsence}
                  onChange={(e) => setTardiesPerAbsence(Number(e.target.value))}
                />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input
                  id="weightedCheck"
                  type="checkbox"
                  checked={useWeightedAverage}
                  onChange={(e) => setUseWeightedAverage(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                <label
                  htmlFor="weightedCheck"
                  className="text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Usar promedio ponderado por categoría
                </label>
              </div>
            </div>

            {useWeightedAverage ? (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    Pesos por categoría (%)
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      weightTotal === 100 ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    Suma: {weightTotal}%{' '}
                    {weightTotal !== 100 ? '(se normaliza automáticamente)' : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      ['examen', 'Exámenes'],
                      ['tp', 'TPs'],
                      ['participacion', 'Particip.'],
                      ['proyecto', 'Proyecto'],
                      ['oral', 'Oral'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="block text-[11px] text-slate-500 mb-0.5">{label}</label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={weights[key]}
                        onChange={(e) =>
                          setWeights((prev) => ({
                            ...prev,
                            [key]: Number(e.target.value) || 0,
                          }))
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Schedule slots */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Horarios de cursada
              </label>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setSchedule((prev) => [
                    ...prev,
                    { dayOfWeek: 3, startTime: '10:00', endTime: '11:20', classroom: '' },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Agregar bloque
              </Button>
            </div>
            {schedule.map((slot, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-3">
                  <Select
                    value={slot.dayOfWeek}
                    onChange={(e) => {
                      const val = Number(e.target.value) as ScheduleSlot['dayOfWeek'];
                      setSchedule((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, dayOfWeek: val } : s))
                      );
                    }}
                    className="h-9 text-xs"
                  >
                    {DAY_NAMES_SHORT.map((d, dIdx) => (
                      <option key={d} value={dIdx}>
                        {d}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-3">
                  <Input
                    type="time"
                    value={slot.startTime}
                    onChange={(e) =>
                      setSchedule((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, startTime: e.target.value } : s))
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="time"
                    value={slot.endTime}
                    onChange={(e) =>
                      setSchedule((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, endTime: e.target.value } : s))
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    placeholder="Aula"
                    value={slot.classroom || ''}
                    onChange={(e) =>
                      setSchedule((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, classroom: e.target.value } : s))
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSchedule((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" onClick={() => setCourseModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              {editingCourse ? 'Guardar cambios' : 'Crear curso'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Student Modal */}
      <Modal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        title={editingStudent ? 'Editar estudiante' : 'Agregar estudiante'}
      >
        <form onSubmit={handleSaveStudent} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Apellido *
              </label>
              <Input
                required
                value={stLastName}
                onChange={(e) => setStLastName(e.target.value)}
                placeholder="Ej. González"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Nombre *
              </label>
              <Input
                required
                value={stFirstName}
                onChange={(e) => setStFirstName(e.target.value)}
                placeholder="Ej. Lucía"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                DNI
              </label>
              <Input value={stDni} onChange={(e) => setStDni(e.target.value)} placeholder="Opcional" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Estado
              </label>
              <Select
                value={stStatus}
                onChange={(e) => setStStatus(e.target.value as StudentStatus)}
              >
                <option value="activo">Activo</option>
                <option value="pase">Pase a otra escuela</option>
                <option value="egresado">Egresado</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Adulto responsable
              </label>
              <Input
                value={stGuardianName}
                onChange={(e) => setStGuardianName(e.target.value)}
                placeholder="Nombre de madre/padre/tutor"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Teléfono / WhatsApp responsable
              </label>
              <Input
                value={stGuardianPhone}
                onChange={(e) => setStGuardianPhone(e.target.value)}
                placeholder="Ej. 5491155551234"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Correo electrónico
              </label>
              <Input
                type="email"
                value={stEmail}
                onChange={(e) => setStEmail(e.target.value)}
                placeholder="Opcional"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Notas breves
              </label>
              <Textarea
                rows={2}
                value={stNotes}
                onChange={(e) => setStNotes(e.target.value)}
                placeholder="Ej. Información relevante del estudiante"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" onClick={() => setStudentModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              {editingStudent ? 'Guardar cambios' : 'Agregar alumno'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Excel / CSV Import Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Importar alumnos desde Excel o CSV"
        description="Cargá listas completas en segundos. Podés descargar la plantilla modelo o mapear tus propias columnas."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-900 p-3.5">
            <div className="text-xs text-teal-900 dark:text-teal-200">
              ¿No tenés planilla armada? Descargá nuestra plantilla lista para completar.
            </div>
            <Button size="sm" variant="outline" onClick={downloadStudentsTemplate}>
              <Download className="h-3.5 w-3.5" /> Descargar plantilla .xlsx
            </Button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Seleccionar archivo (.xlsx, .xls, .csv)
            </label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-teal-700 file:text-white hover:file:bg-teal-800 cursor-pointer"
            />
          </div>

          {parsedSheet ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    ['lastName', 'Columna Apellido *'],
                    ['firstName', 'Columna Nombre'],
                    ['dni', 'Columna DNI'],
                    ['email', 'Columna Email'],
                    ['guardianName', 'Adulto Responsable'],
                    ['guardianPhone', 'Teléfono'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {label}
                    </label>
                    <Select
                      value={colMap[field]}
                      onChange={(e) =>
                        setColMap((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="h-9 text-xs"
                    >
                      <option value="">— No mapear —</option>
                      {parsedSheet.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Vista previa ({parsedSheet.rows.length} filas detectadas)
                </div>
                <div className="max-h-48 overflow-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50/70 dark:bg-slate-900">
                      <tr className="text-left text-slate-500">
                        <th className="px-3 py-1.5">Apellido</th>
                        <th className="px-3 py-1.5">Nombre</th>
                        <th className="px-3 py-1.5">DNI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {parsedSheet.rows.slice(0, 6).map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5">{colMap.lastName ? r[colMap.lastName] : '—'}</td>
                          <td className="px-3 py-1.5">{colMap.firstName ? r[colMap.firstName] : '—'}</td>
                          <td className="px-3 py-1.5">{colMap.dni ? r[colMap.dni] : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setImportModalOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={confirmImport}>
                  Importar {parsedSheet.rows.length} alumnos
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </AppShell>
  );
}

export default function CoursesPage() {
  return (
    <Suspense fallback={null}>
      <CoursesContent />
    </Suspense>
  );
}
