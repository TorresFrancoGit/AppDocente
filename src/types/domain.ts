export type AppMode = 'local' | 'cloud';

export type GradeScale =
  | 'numeric_10'
  | 'numeric_100'
  | 'conceptual_tea'
  | 'conceptual_logro';

export type PeriodScheme = 'trimestres' | 'cuatrimestres' | 'bimestres';

export type Shift = 'Mañana' | 'Tarde' | 'Vespertino';

export type StudentStatus = 'activo' | 'pase' | 'egresado';

export type AttendanceStatus = 'presente' | 'ausente' | 'tardanza' | 'justificado';

export type EvaluationCategory = 'examen' | 'tp' | 'participacion' | 'proyecto' | 'oral';

export type DeliveryStatus = 'entregado' | 'tarde' | 'pendiente' | 'rehacer';

export type MakeupPolicy = 'reemplazar_si_mejora' | 'reemplazar_siempre' | 'promediar';

export type ObservationTag =
  | 'avance'
  | 'dificultad'
  | 'adaptacion'
  | 'conducta'
  | 'familia';

export type CalendarEventType =
  | 'examen'
  | 'entrega'
  | 'acto'
  | 'jornada'
  | 'feriado'
  | 'reunion';

export type CourseColor =
  | 'teal'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'sky'
  | 'violet';

export interface ScheduleSlot {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  classroom?: string;
}

export interface CategoryWeights {
  examen: number;
  tp: number;
  participacion: number;
  proyecto: number;
  oral: number;
}

export interface AcademicCycle {
  id: string;
  year: number;
  name: string;
  archived: boolean;
  createdAt: string;
}

export interface Period {
  id: string;
  courseId: string;
  name: string;
  order: number;
  startDate: string;
  endDate: string;
}

export interface Course {
  id: string;
  cycleId: string;
  school: string;
  yearDivision: string;
  subject: string;
  shift: Shift;
  color: CourseColor;
  schedule: ScheduleSlot[];
  periodScheme: PeriodScheme;
  gradeScale: GradeScale;
  passingGrade: number;
  minAttendancePct: number;
  tardiesPerAbsence: number;
  useWeightedAverage: boolean;
  weights: CategoryWeights;
  seatRows: number;
  seatCols: number;
  createdAt: string;
}

export interface Student {
  id: string;
  courseId: string;
  lastName: string;
  firstName: string;
  dni?: string;
  email?: string;
  guardianName?: string;
  guardianPhone?: string;
  status: StudentStatus;
  notes?: string;
  createdAt: string;
}

export interface Evaluation {
  id: string;
  courseId: string;
  periodId: string;
  title: string;
  category: EvaluationCategory;
  date: string;
  description?: string;
  trackDelivery: boolean;
  isMakeup?: boolean;
  makeupForEvaluationId?: string;
  makeupPolicy?: MakeupPolicy;
  rubricId?: string;
  createdAt: string;
}

export interface GradeRecord {
  id: string;
  courseId: string;
  evaluationId: string;
  studentId: string;
  numericValue: number | null;
  conceptualValue: string | null;
  deliveryStatus?: DeliveryStatus;
  rubricSelections?: Record<string, string>;
  comment?: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  courseId: string;
  date: string;
  studentId: string;
  status: AttendanceStatus;
  reason?: string;
  updatedAt: string;
}

export interface LessonLog {
  id: string;
  courseId: string;
  date: string;
  topics: string;
  activities: string;
  homework: string;
  nextClassNotes: string;
  updatedAt: string;
}

export interface Observation {
  id: string;
  courseId: string;
  studentId: string;
  date: string;
  tag: ObservationTag;
  content: string;
  sensitive: boolean;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  cycleId: string;
  courseId?: string;
  school?: string;
  title: string;
  type: CalendarEventType;
  date: string;
  notes?: string;
}

export interface RubricLevel {
  id: string;
  label: string;
  points: number;
  description: string;
}

export interface RubricCriterion {
  id: string;
  title: string;
  levels: RubricLevel[];
}

export interface Rubric {
  id: string;
  courseId?: string;
  title: string;
  description?: string;
  criteria: RubricCriterion[];
  createdAt: string;
}

export interface SeatingAssignment {
  courseId: string;
  seats: Record<string, string>;
  updatedAt: string;
}

export interface PickerState {
  courseId: string;
  pickedStudentIds: string[];
  updatedAt: string;
}

export interface SavedGroupSet {
  id: string;
  courseId: string;
  name: string;
  strategy: 'aleatorio' | 'equilibrado';
  groups: { name: string; studentIds: string[] }[];
  createdAt: string;
}

export interface MessageTemplate {
  id: string;
  title: string;
  category: 'asistencia' | 'academico' | 'reunion' | 'felicitacion' | 'recuperatorio';
  body: string;
}

export interface TeacherProfile {
  name: string;
  email: string;
  defaultSchool: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface QRAttendanceSession {
  token: string;
  courseId: string;
  courseLabel: string;
  date: string;
  expiresAt: string;
  students: { id: string; fullName: string }[];
  checkedInStudentIds: string[];
  createdAt: string;
}

export interface AppDatabaseSnapshot {
  schemaVersion: number;
  updatedAt: string;
  profile: TeacherProfile;
  cycles: AcademicCycle[];
  activeCycleId: string;
  courses: Course[];
  periods: Period[];
  students: Student[];
  evaluations: Evaluation[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  lessonLogs: LessonLog[];
  observations: Observation[];
  calendarEvents: CalendarEvent[];
  rubrics: Rubric[];
  seating: SeatingAssignment[];
  pickerStates: PickerState[];
  savedGroups: SavedGroupSet[];
  messageTemplates: MessageTemplate[];
}

export interface StudentAttendanceSummary {
  totalClasses: number;
  present: number;
  absent: number;
  tardy: number;
  justified: number;
  effectiveAbsences: number;
  percentage: number;
  consecutiveAbsences: number;
  atRisk: boolean;
}

export interface StudentAlert {
  id: string;
  studentId: string;
  courseId: string;
  severity: 'alta' | 'media';
  type: 'promedio' | 'asistencia' | 'racha' | 'entregas';
  title: string;
  detail: string;
}
