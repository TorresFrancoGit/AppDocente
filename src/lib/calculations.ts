import type {
  AttendanceRecord,
  Course,
  Evaluation,
  EvaluationCategory,
  GradeRecord,
  GradeScale,
  Period,
  Rubric,
  Student,
  StudentAlert,
  StudentAttendanceSummary,
} from '@/types/domain';

export const CONCEPTUAL_TEA_OPTIONS = [
  { value: 'TEA', label: 'TEA — Avanzada', numericEquivalent: 8.5 },
  { value: 'TEP', label: 'TEP — En proceso', numericEquivalent: 6.0 },
  { value: 'TED', label: 'TED — Discontinua', numericEquivalent: 3.5 },
] as const;

export const CONCEPTUAL_LOGRO_OPTIONS = [
  { value: 'Destacado', label: 'Destacado', numericEquivalent: 9.5 },
  { value: 'Logrado', label: 'Logrado', numericEquivalent: 7.5 },
  { value: 'En proceso', label: 'En proceso', numericEquivalent: 5.5 },
  { value: 'Inicial', label: 'Inicial', numericEquivalent: 3.5 },
] as const;

export const EVALUATION_CATEGORY_LABELS: Record<EvaluationCategory, string> = {
  examen: 'Examen',
  tp: 'Trabajo Práctico',
  participacion: 'Participación',
  proyecto: 'Proyecto',
  oral: 'Lección Oral',
};

export const SCALE_LABELS: Record<GradeScale, string> = {
  numeric_10: 'Numérica (1 a 10)',
  numeric_100: 'Numérica (1 a 100)',
  conceptual_tea: 'Conceptual (TEA / TEP / TED)',
  conceptual_logro: 'Conceptual (Destacado / Logrado / En proceso / Inicial)',
};

export function isConceptualScale(scale: GradeScale): boolean {
  return scale === 'conceptual_tea' || scale === 'conceptual_logro';
}

export function getConceptualOptions(scale: GradeScale) {
  if (scale === 'conceptual_tea') return CONCEPTUAL_TEA_OPTIONS;
  if (scale === 'conceptual_logro') return CONCEPTUAL_LOGRO_OPTIONS;
  return [];
}

export function gradeToNumeric(record: GradeRecord | undefined, scale: GradeScale): number | null {
  if (!record) return null;
  if (scale === 'numeric_10' || scale === 'numeric_100') {
    return typeof record.numericValue === 'number' && !Number.isNaN(record.numericValue)
      ? record.numericValue
      : null;
  }
  if (!record.conceptualValue) return null;
  const options = getConceptualOptions(scale);
  const found = options.find((o) => o.value === record.conceptualValue);
  return found ? found.numericEquivalent : null;
}

export function numericToConceptual(value: number | null, scale: GradeScale): string {
  if (value === null || Number.isNaN(value)) return '—';
  if (scale === 'numeric_10') return value.toFixed(2).replace(/\.00$/, '');
  if (scale === 'numeric_100') return String(Math.round(value));
  if (scale === 'conceptual_tea') {
    if (value >= 7.5) return 'TEA';
    if (value >= 5) return 'TEP';
    return 'TED';
  }
  if (value >= 8.75) return 'Destacado';
  if (value >= 6.75) return 'Logrado';
  if (value >= 4.75) return 'En proceso';
  return 'Inicial';
}

export function formatGradeDisplay(record: GradeRecord | undefined, scale: GradeScale): string {
  if (!record) return '—';
  if (isConceptualScale(scale)) {
    return record.conceptualValue || '—';
  }
  if (record.numericValue === null || record.numericValue === undefined) return '—';
  return scale === 'numeric_100'
    ? String(Math.round(record.numericValue))
    : Number(record.numericValue).toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Resolves effective numeric grade per base evaluation, applying linked makeup exams
 * according to the makeupPolicy ('reemplazar_si_mejora' | 'reemplazar_siempre' | 'promediar').
 */
export function resolveEffectiveEvaluationGrades(
  studentId: string,
  evaluations: Evaluation[],
  grades: GradeRecord[],
  scale: GradeScale
): { evaluation: Evaluation; value: number }[] {
  const gradeByEval = new Map<string, GradeRecord>();
  for (const g of grades) {
    if (g.studentId === studentId) {
      gradeByEval.set(g.evaluationId, g);
    }
  }

  const makeupsByOriginal = new Map<string, Evaluation[]>();
  const baseEvaluations: Evaluation[] = [];

  for (const ev of evaluations) {
    if (ev.isMakeup && ev.makeupForEvaluationId) {
      const list = makeupsByOriginal.get(ev.makeupForEvaluationId) ?? [];
      list.push(ev);
      makeupsByOriginal.set(ev.makeupForEvaluationId, list);
    } else {
      baseEvaluations.push(ev);
    }
  }

  const resolved: { evaluation: Evaluation; value: number }[] = [];

  for (const baseEv of baseEvaluations) {
    let val = gradeToNumeric(gradeByEval.get(baseEv.id), scale);
    const makeups = makeupsByOriginal.get(baseEv.id) ?? [];

    for (const mk of makeups) {
      const mkVal = gradeToNumeric(gradeByEval.get(mk.id), scale);
      if (mkVal === null) continue;
      if (val === null) {
        val = mkVal;
      } else {
        const policy = mk.makeupPolicy ?? 'reemplazar_si_mejora';
        if (policy === 'reemplazar_siempre') {
          val = mkVal;
        } else if (policy === 'promediar') {
          val = (val + mkVal) / 2;
        } else {
          val = Math.max(val, mkVal);
        }
      }
    }

    if (val !== null) {
      resolved.push({ evaluation: baseEv, value: val });
    }
  }

  // Handle orphan makeups (whose original evaluation isn't in the current filtered set)
  const baseIds = new Set(baseEvaluations.map((e) => e.id));
  for (const ev of evaluations) {
    if (ev.isMakeup && (!ev.makeupForEvaluationId || !baseIds.has(ev.makeupForEvaluationId))) {
      const val = gradeToNumeric(gradeByEval.get(ev.id), scale);
      if (val !== null) {
        resolved.push({ evaluation: ev, value: val });
      }
    }
  }

  return resolved;
}

export function calculateStudentAverage(
  studentId: string,
  course: Course,
  evaluations: Evaluation[],
  grades: GradeRecord[],
  periodId?: string
): number | null {
  const relevantEvals = periodId
    ? evaluations.filter((e) => e.courseId === course.id && e.periodId === periodId)
    : evaluations.filter((e) => e.courseId === course.id);

  if (relevantEvals.length === 0) return null;

  const effective = resolveEffectiveEvaluationGrades(
    studentId,
    relevantEvals,
    grades,
    course.gradeScale
  );

  if (effective.length === 0) return null;

  if (!course.useWeightedAverage) {
    const sum = effective.reduce((acc, item) => acc + item.value, 0);
    return Number((sum / effective.length).toFixed(2));
  }

  // Group by category and apply course.weights (re-normalized across present categories)
  const buckets = new Map<EvaluationCategory, number[]>();
  for (const item of effective) {
    const cat = item.evaluation.category;
    const arr = buckets.get(cat) ?? [];
    arr.push(item.value);
    buckets.set(cat, arr);
  }

  let weightedSum = 0;
  let totalWeight = 0;

  for (const [category, values] of buckets.entries()) {
    const catAvg = values.reduce((a, b) => a + b, 0) / values.length;
    const weight = course.weights[category] ?? 0;
    if (weight > 0) {
      weightedSum += catAvg * weight;
      totalWeight += weight;
    }
  }

  if (totalWeight === 0) {
    const sum = effective.reduce((acc, item) => acc + item.value, 0);
    return Number((sum / effective.length).toFixed(2));
  }

  return Number((weightedSum / totalWeight).toFixed(2));
}

export function isPassingNumeric(average: number | null, course: Course): boolean | null {
  if (average === null) return null;
  if (course.gradeScale === 'conceptual_tea') return average >= 6;
  if (course.gradeScale === 'conceptual_logro') return average >= 6.5;
  return average >= course.passingGrade;
}

export function calculateAttendanceSummary(
  studentId: string,
  course: Course,
  attendance: AttendanceRecord[],
  period?: Period
): StudentAttendanceSummary {
  let records = attendance.filter(
    (r) => r.courseId === course.id && r.studentId === studentId
  );

  if (period) {
    records = records.filter((r) => r.date >= period.startDate && r.date <= period.endDate);
  }

  records.sort((a, b) => a.date.localeCompare(b.date));

  let present = 0;
  let absent = 0;
  let tardy = 0;
  let justified = 0;

  for (const r of records) {
    if (r.status === 'presente') present++;
    else if (r.status === 'ausente') absent++;
    else if (r.status === 'tardanza') tardy++;
    else if (r.status === 'justificado') justified++;
  }

  const totalClasses = records.length;
  const tardyFactor = course.tardiesPerAbsence > 0 ? course.tardiesPerAbsence : 3;
  const tardyAbsences = tardy / tardyFactor;
  // Justified absences do not penalize attendance percentage (standard secondary option)
  const effectiveAbsences = Number((absent + tardyAbsences).toFixed(2));

  const percentage =
    totalClasses === 0
      ? 100
      : Number(
          Math.max(0, Math.min(100, ((totalClasses - effectiveAbsences) / totalClasses) * 100)).toFixed(1)
        );

  // Consecutive unjustified absences at the end of sorted history
  let consecutiveAbsences = 0;
  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].status === 'ausente') {
      consecutiveAbsences++;
    } else {
      break;
    }
  }

  const atRisk =
    (totalClasses >= 2 && percentage < course.minAttendancePct) || consecutiveAbsences >= 3;

  return {
    totalClasses,
    present,
    absent,
    tardy,
    justified,
    effectiveAbsences,
    percentage,
    consecutiveAbsences,
    atRisk,
  };
}

export function computeCourseAlerts(
  course: Course,
  students: Student[],
  evaluations: Evaluation[],
  grades: GradeRecord[],
  attendance: AttendanceRecord[]
): StudentAlert[] {
  const alerts: StudentAlert[] = [];
  const activeStudents = students.filter(
    (s) => s.courseId === course.id && s.status === 'activo'
  );
  const courseEvals = evaluations.filter((e) => e.courseId === course.id);
  const deliveryEvals = new Set(courseEvals.filter((e) => e.trackDelivery).map((e) => e.id));

  for (const student of activeStudents) {
    const avg = calculateStudentAverage(student.id, course, evaluations, grades);
    const passing = isPassingNumeric(avg, course);

    if (avg !== null && passing === false) {
      alerts.push({
        id: `al_avg_${course.id}_${student.id}`,
        studentId: student.id,
        courseId: course.id,
        severity: avg < course.passingGrade * 0.75 ? 'alta' : 'media',
        type: 'promedio',
        title: `Promedio bajo (${numericToConceptual(avg, course.gradeScale)})`,
        detail: `Debajo de la nota mínima de aprobación (${course.passingGrade}).`,
      });
    }

    const att = calculateAttendanceSummary(student.id, course, attendance);
    if (att.totalClasses >= 2 && att.percentage < course.minAttendancePct) {
      alerts.push({
        id: `al_att_${course.id}_${student.id}`,
        studentId: student.id,
        courseId: course.id,
        severity: att.percentage < course.minAttendancePct - 10 ? 'alta' : 'media',
        type: 'asistencia',
        title: `Asistencia crítica (${att.percentage}%)`,
        detail: `Por debajo del mínimo del ${course.minAttendancePct}% (${att.effectiveAbsences} faltas ef. en ${att.totalClasses} clases).`,
      });
    }

    if (att.consecutiveAbsences >= 3) {
      alerts.push({
        id: `al_streak_${course.id}_${student.id}`,
        studentId: student.id,
        courseId: course.id,
        severity: 'alta',
        type: 'racha',
        title: `${att.consecutiveAbsences} inasistencias seguidas`,
        detail: `Acumula ${att.consecutiveAbsences} ausencias consecutivas sin justificar.`,
      });
    }

    const pendingDeliveries = grades.filter(
      (g) =>
        g.studentId === student.id &&
        deliveryEvals.has(g.evaluationId) &&
        (g.deliveryStatus === 'pendiente' || g.deliveryStatus === 'rehacer')
    );

    if (pendingDeliveries.length >= 2) {
      alerts.push({
        id: `al_del_${course.id}_${student.id}`,
        studentId: student.id,
        courseId: course.id,
        severity: 'media',
        type: 'entregas',
        title: `${pendingDeliveries.length} entregas pendientes/a rehacer`,
        detail: `Tiene trabajos prácticos sin completar o marcados para rehacer.`,
      });
    }
  }

  return alerts;
}

export function calculateRubricScore(
  rubric: Rubric,
  selections: Record<string, string>,
  scale: GradeScale
): { totalPoints: number; maxPoints: number; scaledNumeric: number; conceptual: string } {
  let totalPoints = 0;
  let maxPoints = 0;

  for (const criterion of rubric.criteria) {
    const criterionMax = Math.max(0, ...criterion.levels.map((l) => l.points));
    maxPoints += criterionMax;
    const selectedLevelId = selections[criterion.id];
    const level = criterion.levels.find((l) => l.id === selectedLevelId);
    if (level) {
      totalPoints += level.points;
    }
  }

  const ratio = maxPoints > 0 ? totalPoints / maxPoints : 0;
  const scaledNumeric =
    scale === 'numeric_100'
      ? Math.round(ratio * 100)
      : Number((1 + ratio * 9).toFixed(2));
  const conceptual = numericToConceptual(
    scale === 'numeric_100' ? scaledNumeric : scaledNumeric,
    scale
  );

  return {
    totalPoints: Number(totalPoints.toFixed(2)),
    maxPoints: Number(maxPoints.toFixed(2)),
    scaledNumeric,
    conceptual,
  };
}

export function generateBalancedGroups(
  students: Student[],
  course: Course,
  evaluations: Evaluation[],
  grades: GradeRecord[],
  groupCount: number,
  strategy: 'aleatorio' | 'equilibrado'
): { name: string; studentIds: string[] }[] {
  const safeCount = Math.max(1, Math.min(groupCount, students.length || 1));
  const groups: { name: string; studentIds: string[] }[] = Array.from(
    { length: safeCount },
    (_, i) => ({ name: `Grupo ${i + 1}`, studentIds: [] })
  );

  if (students.length === 0) return groups;

  if (strategy === 'aleatorio') {
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    shuffled.forEach((student, idx) => {
      groups[idx % safeCount].studentIds.push(student.id);
    });
    return groups;
  }

  // Balanced snake draft by average grade
  const scored = students
    .map((s) => ({
      student: s,
      avg: calculateStudentAverage(s.id, course, evaluations, grades) ?? course.passingGrade,
    }))
    .sort((a, b) => b.avg - a.avg);

  scored.forEach((item, idx) => {
    const row = Math.floor(idx / safeCount);
    const col = idx % safeCount;
    const groupIndex = row % 2 === 0 ? col : safeCount - 1 - col;
    groups[groupIndex].studentIds.push(item.student.id);
  });

  return groups;
}

export function interpolateTemplate(
  body: string,
  vars: {
    alumno: string;
    curso: string;
    materia: string;
    escuela: string;
    promedio: string;
    asistencia: string;
    docente: string;
  }
): string {
  return body
    .replaceAll('{{alumno}}', vars.alumno)
    .replaceAll('{{curso}}', vars.curso)
    .replaceAll('{{materia}}', vars.materia)
    .replaceAll('{{escuela}}', vars.escuela)
    .replaceAll('{{promedio}}', vars.promedio)
    .replaceAll('{{asistencia}}', vars.asistencia)
    .replaceAll('{{docente}}', vars.docente);
}
