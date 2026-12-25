import type { AppDatabaseSnapshot } from '@/types/domain';

export const CURRENT_SCHEMA_VERSION = 2;

const LEGACY_DEMO_COURSE_IDS = new Set([
  'course_3b_mat',
  'course_4a_fis',
  'course_2c_tec',
]);

export function containsLegacyDemoData(snapshot: AppDatabaseSnapshot | null | undefined): boolean {
  if (!snapshot) return false;
  if (
    snapshot.courses?.some((c) => LEGACY_DEMO_COURSE_IDS.has(c.id)) ||
    snapshot.profile?.email === 'docente@escuela.edu.ar'
  ) {
    return true;
  }
  return false;
}

export function createEmptySnapshot(profileName = ''): AppDatabaseSnapshot {
  const year = new Date().getFullYear();
  const cycleId = `cycle_${year}`;
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    profile: {
      name: profileName,
      email: '',
      defaultSchool: '',
    },
    cycles: [
      {
        id: cycleId,
        year,
        name: `Ciclo Lectivo ${year}`,
        archived: false,
        createdAt: new Date().toISOString(),
      },
    ],
    activeCycleId: cycleId,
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
