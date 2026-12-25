import type { AcademicCycle, AppDatabaseSnapshot } from '@/types/domain';

export const CURRENT_SCHEMA_VERSION = 3;
export const MAX_CYCLE_YEAR = 2030;

const LEGACY_DEMO_COURSE_IDS = new Set([
  'course_3b_mat',
  'course_4a_fis',
  'course_2c_tec',
]);

export function containsLegacyDemoData(
  snapshot: AppDatabaseSnapshot | null | undefined
): boolean {
  if (!snapshot) return false;
  if (
    snapshot.courses?.some((c) => LEGACY_DEMO_COURSE_IDS.has(c.id)) ||
    snapshot.profile?.email === 'docente@escuela.edu.ar'
  ) {
    return true;
  }
  return false;
}

export function buildDefaultCycles(startYear?: number): AcademicCycle[] {
  const currentYear = startYear ?? new Date().getFullYear();
  const firstYear = Math.min(currentYear, MAX_CYCLE_YEAR);
  const now = new Date().toISOString();
  const cycles: AcademicCycle[] = [];
  for (let year = firstYear; year <= MAX_CYCLE_YEAR; year++) {
    cycles.push({
      id: `cycle_${year}`,
      year,
      name: `Ciclo Lectivo ${year}`,
      archived: false,
      createdAt: now,
    });
  }
  return cycles;
}

/**
 * Ensures academic cycles from the current year through 2030 always exist
 * without overwriting any user-created, archived, or historical cycles.
 */
export function normalizeSnapshotCycles(
  snapshot: AppDatabaseSnapshot
): AppDatabaseSnapshot {
  const existingCycles = Array.isArray(snapshot.cycles) ? [...snapshot.cycles] : [];
  const existingYears = new Set(existingCycles.map((c) => c.year));
  const currentYear = new Date().getFullYear();
  const startYear = Math.min(currentYear, MAX_CYCLE_YEAR);
  const now = new Date().toISOString();

  let changed = false;
  for (let year = startYear; year <= MAX_CYCLE_YEAR; year++) {
    if (!existingYears.has(year)) {
      existingCycles.push({
        id: `cycle_${year}`,
        year,
        name: `Ciclo Lectivo ${year}`,
        archived: false,
        createdAt: now,
      });
      changed = true;
    }
  }

  existingCycles.sort((a, b) => a.year - b.year);

  const activeExists = existingCycles.some((c) => c.id === snapshot.activeCycleId);
  const fallbackCycle =
    existingCycles.find((c) => c.year === currentYear) || existingCycles[0];
  const activeCycleId = activeExists
    ? snapshot.activeCycleId
    : fallbackCycle?.id || `cycle_${currentYear}`;

  if (!changed && activeExists && snapshot.schemaVersion >= CURRENT_SCHEMA_VERSION) {
    return {
      ...snapshot,
      cycles: existingCycles,
    };
  }

  return {
    ...snapshot,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    cycles: existingCycles,
    activeCycleId,
  };
}

export function createEmptySnapshot(profileName = ''): AppDatabaseSnapshot {
  const year = new Date().getFullYear();
  const cycles = buildDefaultCycles(year);
  const active = cycles.find((c) => c.year === year) || cycles[0];
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    profile: {
      name: profileName,
      email: '',
      defaultSchool: '',
    },
    cycles,
    activeCycleId: active.id,
    courses: [],
    periods: [],
    students: [],
    evaluations: [],
    grades: [],
    attendance: [],
    lessonLogs: [],
    observations: [],
    calendarEvents: [],
    rubrics: [],
    seating: [],
    pickerStates: [],
    savedGroups: [],
    messageTemplates: [],
  };
}
