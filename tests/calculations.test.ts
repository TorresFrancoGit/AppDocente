import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAttendanceSummary,
  calculateRubricScore,
  calculateStudentAverage,
  computeCourseAlerts,
  generateBalancedGroups,
  interpolateTemplate,
  numericToConceptual,
} from '../src/lib/calculations.ts';
import {
  createEmptySnapshot,
  MAX_CYCLE_YEAR,
  normalizeSnapshotCycles,
} from '../src/lib/seed.ts';
import type {
  AttendanceRecord,
  Course,
  Evaluation,
  GradeRecord,
  Rubric,
  Student,
} from '../src/types/domain.ts';

function makeCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 'c1',
    cycleId: 'cy1',
    school: 'Escuela',
    yearDivision: '3° B',
    subject: 'Matemática',
    shift: 'Mañana',
    color: 'teal',
    schedule: [],
    periodScheme: 'trimestres',
    gradeScale: 'numeric_10',
    passingGrade: 7,
    minAttendancePct: 75,
    tardiesPerAbsence: 2,
    useWeightedAverage: true,
    weights: { examen: 50, tp: 30, participacion: 20, proyecto: 0, oral: 0 },
    seatRows: 3,
    seatCols: 4,
    createdAt: '',
    ...overrides,
  };
}

test('weighted average respects category weights and makeup replacement policy', () => {
  const course = makeCourse();
  const evals: Evaluation[] = [
    { id: 'e1', courseId: 'c1', periodId: 'p1', title: 'Parcial 1', category: 'examen', date: '2026-04-01', trackDelivery: false, createdAt: '' },
    { id: 'e2', courseId: 'c1', periodId: 'p1', title: 'TP 1', category: 'tp', date: '2026-04-05', trackDelivery: true, createdAt: '' },
    { id: 'e3', courseId: 'c1', periodId: 'p1', title: 'Recup P1', category: 'examen', date: '2026-04-10', trackDelivery: false, isMakeup: true, makeupForEvaluationId: 'e1', makeupPolicy: 'reemplazar_si_mejora', createdAt: '' },
    { id: 'e4', courseId: 'c1', periodId: 'p1', title: 'Participación', category: 'participacion', date: '2026-04-12', trackDelivery: false, createdAt: '' },
  ];
  const grades: GradeRecord[] = [
    { id: 'e1_s1', courseId: 'c1', evaluationId: 'e1', studentId: 's1', numericValue: 4.5, conceptualValue: null, updatedAt: '' },
    { id: 'e2_s1', courseId: 'c1', evaluationId: 'e2', studentId: 's1', numericValue: 5, conceptualValue: null, updatedAt: '' },
    { id: 'e3_s1', courseId: 'c1', evaluationId: 'e3', studentId: 's1', numericValue: 6.5, conceptualValue: null, updatedAt: '' },
    { id: 'e4_s1', courseId: 'c1', evaluationId: 'e4', studentId: 's1', numericValue: 5, conceptualValue: null, updatedAt: '' },
  ];
  // 6.5*0.5 + 5*0.3 + 5*0.2 = 5.75
  assert.equal(calculateStudentAverage('s1', course, evals, grades), 5.75);
});

test('makeup policy promediar averages original and makeup grades', () => {
  const course = makeCourse({ useWeightedAverage: false });
  const evals: Evaluation[] = [
    { id: 'e1', courseId: 'c1', periodId: 'p1', title: 'Parcial', category: 'examen', date: '2026-04-01', trackDelivery: false, createdAt: '' },
    { id: 'e2', courseId: 'c1', periodId: 'p1', title: 'Recup', category: 'examen', date: '2026-04-10', trackDelivery: false, isMakeup: true, makeupForEvaluationId: 'e1', makeupPolicy: 'promediar', createdAt: '' },
  ];
  const grades: GradeRecord[] = [
    { id: 'e1_s1', courseId: 'c1', evaluationId: 'e1', studentId: 's1', numericValue: 4, conceptualValue: null, updatedAt: '' },
    { id: 'e2_s1', courseId: 'c1', evaluationId: 'e2', studentId: 's1', numericValue: 8, conceptualValue: null, updatedAt: '' },
  ];
  assert.equal(calculateStudentAverage('s1', course, evals, grades), 6);
});

test('attendance summary computes tardies conversion, justified exclusions, and consecutive streak', () => {
  const course = makeCourse({ tardiesPerAbsence: 2, minAttendancePct: 75 });
  const dates = ['2026-03-01', '2026-03-04', '2026-03-08', '2026-03-11', '2026-03-15', '2026-03-18'];
  const attendance: AttendanceRecord[] = [
    ...dates.map((date, idx) => ({
      id: `c1_${date}_s1`,
      courseId: 'c1',
      date,
      studentId: 's1',
      status: (idx >= 3 ? 'ausente' : 'presente') as AttendanceRecord['status'],
      updatedAt: '',
    })),
    ...dates.map((date, idx) => ({
      id: `c1_${date}_s2`,
      courseId: 'c1',
      date,
      studentId: 's2',
      status: (idx === 1 || idx === 4 ? 'tardanza' : 'presente') as AttendanceRecord['status'],
      updatedAt: '',
    })),
    ...dates.map((date, idx) => ({
      id: `c1_${date}_s3`,
      courseId: 'c1',
      date,
      studentId: 's3',
      status: (idx === 2 ? 'justificado' : 'presente') as AttendanceRecord['status'],
      updatedAt: '',
    })),
  ];

  const s1 = calculateAttendanceSummary('s1', course, attendance);
  assert.equal(s1.percentage, 50);
  assert.equal(s1.consecutiveAbsences, 3);
  assert.equal(s1.atRisk, true);

  const s2 = calculateAttendanceSummary('s2', course, attendance);
  assert.equal(s2.tardy, 2);
  assert.equal(s2.effectiveAbsences, 1);
  assert.equal(s2.percentage, 83.3);
  assert.equal(s2.atRisk, false);

  const s3 = calculateAttendanceSummary('s3', course, attendance);
  assert.equal(s3.justified, 1);
  assert.equal(s3.effectiveAbsences, 0);
  assert.equal(s3.percentage, 100);
});

test('early warning alerts detect academic risk, attendance risk, streaks, and pending deliveries', () => {
  const course = makeCourse();
  const students: Student[] = [
    { id: 's1', courseId: 'c1', lastName: 'Uno', firstName: 'Ana', status: 'activo', createdAt: '' },
  ];
  const evals: Evaluation[] = [
    { id: 'e1', courseId: 'c1', periodId: 'p1', title: 'TP 1', category: 'tp', date: '2026-04-01', trackDelivery: true, createdAt: '' },
    { id: 'e2', courseId: 'c1', periodId: 'p1', title: 'TP 2', category: 'tp', date: '2026-04-05', trackDelivery: true, createdAt: '' },
  ];
  const grades: GradeRecord[] = [
    { id: 'e1_s1', courseId: 'c1', evaluationId: 'e1', studentId: 's1', numericValue: 4, conceptualValue: null, deliveryStatus: 'pendiente', updatedAt: '' },
    { id: 'e2_s1', courseId: 'c1', evaluationId: 'e2', studentId: 's1', numericValue: 5, conceptualValue: null, deliveryStatus: 'rehacer', updatedAt: '' },
  ];
  const attendance: AttendanceRecord[] = ['2026-03-01', '2026-03-03', '2026-03-05'].map((date) => ({
    id: `c1_${date}_s1`,
    courseId: 'c1',
    date,
    studentId: 's1',
    status: 'ausente',
    updatedAt: '',
  }));

  const alerts = computeCourseAlerts(course, students, evals, grades, attendance);
  assert.ok(alerts.some((a) => a.type === 'promedio'));
  assert.ok(alerts.some((a) => a.type === 'asistencia'));
  assert.ok(alerts.some((a) => a.type === 'racha'));
  assert.ok(alerts.some((a) => a.type === 'entregas'));
});

test('rubric score scaling, balanced groups, conceptual conversion, and template interpolation', () => {
  const rubric: Rubric = {
    id: 'r1',
    title: 'Rúbrica',
    createdAt: '',
    criteria: [
      {
        id: 'cr1',
        title: 'Comprensión',
        levels: [
          { id: 'l1', label: 'Excelente', points: 5, description: '' },
          { id: 'l2', label: 'Inicial', points: 1, description: '' },
        ],
      },
      {
        id: 'cr2',
        title: 'Presentación',
        levels: [
          { id: 'l1', label: 'Excelente', points: 5, description: '' },
          { id: 'l2', label: 'Inicial', points: 1, description: '' },
        ],
      },
    ],
  };

  const score = calculateRubricScore(rubric, { cr1: 'l1', cr2: 'l1' }, 'numeric_10');
  assert.equal(score.totalPoints, 10);
  assert.equal(score.scaledNumeric, 10);
  assert.equal(numericToConceptual(8.5, 'conceptual_tea'), 'TEA');
  assert.equal(numericToConceptual(6.0, 'conceptual_tea'), 'TEP');
  assert.equal(numericToConceptual(3.5, 'conceptual_tea'), 'TED');

  const course = makeCourse();
  const students: Student[] = ['A', 'B', 'C', 'D', 'E', 'F'].map((n, i) => ({
    id: `s_${i}`,
    courseId: 'c1',
    lastName: `Apellido${n}`,
    firstName: `Nombre${n}`,
    status: 'activo',
    createdAt: '',
  }));
  const groups = generateBalancedGroups(students, course, [], [], 3, 'equilibrado');
  assert.equal(groups.length, 3);
  assert.equal(groups.reduce((acc, g) => acc + g.studentIds.length, 0), 6);

  const msg = interpolateTemplate('Hola {{alumno}} ({{curso}}): {{promedio}} / {{asistencia}}%', {
    alumno: 'Estudiante',
    curso: '3° B',
    materia: 'Matemática',
    escuela: 'Escuela',
    promedio: '8',
    asistencia: '95',
    docente: 'Docente',
  });
  assert.equal(msg, 'Hola Estudiante (3° B): 8 / 95%');
});

test('academic cycles are initialized and normalized through 2030 without losing older cycles', () => {
  const fresh = createEmptySnapshot();
  const years = fresh.cycles.map((c) => c.year);
  assert.equal(years[years.length - 1], MAX_CYCLE_YEAR);
  assert.equal(MAX_CYCLE_YEAR, 2030);
  assert.ok(years.includes(2026));
  assert.ok(years.includes(2027));
  assert.ok(years.includes(2028));
  assert.ok(years.includes(2029));
  assert.ok(years.includes(2030));

  // Existing older snapshot with only 2025 archived gets backfilled through 2030 while keeping 2025
  const legacy = {
    ...fresh,
    schemaVersion: 1,
    activeCycleId: 'cycle_2025',
    cycles: [{ id: 'cycle_2025', year: 2025, name: 'Ciclo Lectivo 2025', archived: true, createdAt: '' }],
  };
  const normalized = normalizeSnapshotCycles(legacy);
  const normYears = normalized.cycles.map((c) => c.year);
  assert.ok(normYears.includes(2025));
  assert.ok(normYears.includes(2030));
  assert.equal(normalized.cycles.find((c) => c.year === 2025)?.archived, true);
  assert.equal(normalized.activeCycleId, 'cycle_2025');
});
