'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AcademicCycle,
  AppDatabaseSnapshot,
  AppMode,
  AttendanceRecord,
  AttendanceStatus,
  AuthUser,
  CalendarEvent,
  Course,
  Evaluation,
  GradeRecord,
  LessonLog,
  MessageTemplate,
  Observation,
  Period,
  Rubric,
  SavedGroupSet,
  Student,
  TeacherProfile,
} from '@/types/domain';
import { createStorageAdapter, type StorageAdapter } from '@/lib/storage/adapter';
import {
  CURRENT_SCHEMA_VERSION,
  createEmptySnapshot,
  normalizeSnapshotCycles,
} from '@/lib/seed';
import { createDefaultPeriods, generateId, todayISO } from '@/lib/utils';

export interface ToastItem {
  id: string;
  message: string;
  variant: 'success' | 'info' | 'error';
}

interface BackendInfo {
  hasPostgres: boolean;
  isVercel: boolean;
  defaultMode: 'local' | 'cloud';
}

interface AppContextValue {
  ready: boolean;
  data: AppDatabaseSnapshot;
  mode: AppMode;
  authUser: AuthUser | null;
  backendInfo: BackendInfo;
  needsCloudLogin: boolean;
  isOnline: boolean;
  syncState: 'synced' | 'saving' | 'offline-pending';
  privacyMode: boolean;
  theme: 'light' | 'dark';
  activeCycle: AcademicCycle | undefined;
  isReadOnly: boolean;
  cycleCourses: Course[];
  toasts: ToastItem[];
  toast: (message: string, variant?: ToastItem['variant']) => void;
  dismissToast: (id: string) => void;
  togglePrivacyMode: () => void;
  toggleTheme: () => void;
  switchMode: (nextMode: AppMode) => Promise<void>;
  resetToEmpty: () => Promise<void>;
  // Auth
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  // Profile & Backup
  updateProfile: (patch: Partial<TeacherProfile>) => void;
  exportJsonBackup: () => void;
  importJsonBackup: (snapshot: AppDatabaseSnapshot, strategy: 'replace' | 'merge') => void;
  // Cycles
  setActiveCycle: (cycleId: string) => void;
  createCycle: (params: {
    year: number;
    name: string;
    cloneFromCycleId?: string;
    cloneStudents?: boolean;
  }) => AcademicCycle;
  cloneCoursesToCycle: (params: {
    fromCycleId: string;
    toCycleId: string;
    cloneStudents?: boolean;
  }) => number;
  toggleArchiveCycle: (cycleId: string) => void;
  // Courses & Periods
  addCourse: (course: Omit<Course, 'id' | 'cycleId' | 'createdAt'>) => Course;
  updateCourse: (courseId: string, patch: Partial<Course>) => void;
  deleteCourse: (courseId: string) => void;
  addPeriod: (period: Omit<Period, 'id'>) => void;
  updatePeriod: (periodId: string, patch: Partial<Period>) => void;
  deletePeriod: (periodId: string) => void;
  // Students
  addStudent: (student: Omit<Student, 'id' | 'createdAt'>) => Student;
  addStudentsBulk: (courseId: string, items: Omit<Student, 'id' | 'courseId' | 'createdAt'>[]) => number;
  updateStudent: (studentId: string, patch: Partial<Student>) => void;
  deleteStudent: (studentId: string) => void;
  // Attendance
  setSingleAttendance: (
    courseId: string,
    date: string,
    studentId: string,
    status: AttendanceStatus,
    reason?: string
  ) => void;
  markAllPresent: (courseId: string, date: string) => void;
  clearAttendanceForDate: (courseId: string, date: string) => void;
  applyQrCheckins: (courseId: string, date: string, checkedInIds: string[]) => number;
  // Evaluations & Grades
  addEvaluation: (evaluation: Omit<Evaluation, 'id' | 'createdAt'>) => Evaluation;
  updateEvaluation: (evaluationId: string, patch: Partial<Evaluation>) => void;
  deleteEvaluation: (evaluationId: string) => void;
  upsertGrade: (record: Omit<GradeRecord, 'id' | 'updatedAt'>) => void;
  // Lesson logs
  upsertLessonLog: (log: Omit<LessonLog, 'id' | 'updatedAt'> & { id?: string }) => void;
  deleteLessonLog: (logId: string) => void;
  // Observations
  addObservation: (obs: Omit<Observation, 'id' | 'createdAt'>) => void;
  deleteObservation: (obsId: string) => void;
  // Calendar
  addCalendarEvent: (ev: Omit<CalendarEvent, 'id' | 'cycleId'>) => void;
  deleteCalendarEvent: (evId: string) => void;
  // Rubrics
  addRubric: (rubric: Omit<Rubric, 'id' | 'createdAt'>) => Rubric;
  updateRubric: (rubricId: string, patch: Partial<Rubric>) => void;
  deleteRubric: (rubricId: string) => void;
  // Classroom tools
  saveSeating: (courseId: string, seats: Record<string, string>) => void;
  updatePickerState: (courseId: string, pickedStudentIds: string[]) => void;
  saveGroupSet: (set: Omit<SavedGroupSet, 'id' | 'createdAt'>) => void;
  deleteGroupSet: (id: string) => void;
  // Templates
  addMessageTemplate: (tpl: Omit<MessageTemplate, 'id'>) => void;
  updateMessageTemplate: (id: string, patch: Partial<MessageTemplate>) => void;
  deleteMessageTemplate: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const MODE_STORAGE_KEY = 'appdocente_preferred_mode';
const THEME_STORAGE_KEY = 'appdocente_theme';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppDatabaseSnapshot>(() => createEmptySnapshot());
  const [mode, setMode] = useState<AppMode>(
    process.env.NEXT_PUBLIC_APP_MODE === 'cloud' ? 'cloud' : 'local'
  );
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [backendInfo, setBackendInfo] = useState<BackendInfo>({
    hasPostgres: false,
    isVercel: false,
    defaultMode: process.env.NEXT_PUBLIC_APP_MODE === 'cloud' ? 'cloud' : 'local',
  });
  const [isOnline, setIsOnline] = useState(true);
  const [syncState, setSyncState] = useState<'synced' | 'saving' | 'offline-pending'>('synced');
  const [privacyMode, setPrivacyMode] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const adapterRef = useRef<StorageAdapter | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDataRef = useRef<AppDatabaseSnapshot>(data);
  latestDataRef.current = data;

  const toast = useCallback((message: string, variant: ToastItem['variant'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadForMode = useCallback(async (targetMode: AppMode, user: AuthUser | null) => {
    if (targetMode === 'cloud' && !user) {
      adapterRef.current = null;
      setMode('cloud');
      setReady(true);
      return;
    }
    const adapter = createStorageAdapter(targetMode, user?.id);
    adapterRef.current = adapter;
    setMode(targetMode);
    const result = await adapter.load();
    setData(result.snapshot);
    setSyncState(result.synced ? 'synced' : 'offline-pending');
    setReady(true);
  }, []);

  // Bootstrap theme, online status, session, and initial storage adapter
  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const isDark = document.documentElement.classList.contains('dark');
    setTheme(isDark ? 'dark' : 'light');

    let cancelled = false;

    async function bootstrap() {
      let user: AuthUser | null = null;
      let bInfo: BackendInfo = {
        hasPostgres: false,
        isVercel: false,
        defaultMode: process.env.NEXT_PUBLIC_APP_MODE === 'cloud' ? 'cloud' : 'local',
      };

      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (res.ok) {
          const json = (await res.json()) as { user: AuthUser | null; backend: BackendInfo };
          user = json.user;
          if (json.backend) bInfo = json.backend;
        }
      } catch {
        // Offline launch: proceed seamlessly with local mode
      }

      if (cancelled) return;
      setAuthUser(user);
      setBackendInfo(bInfo);

      const savedMode = (localStorage.getItem(MODE_STORAGE_KEY) as AppMode | null) || null;
      const initialMode: AppMode =
        savedMode && ['local', 'cloud'].includes(savedMode)
          ? savedMode
          : bInfo.defaultMode;

      await loadForMode(initialMode, user);
    }

    bootstrap();

    const handleOnline = async () => {
      setIsOnline(true);
      if (adapterRef.current && latestDataRef.current) {
        setSyncState('saving');
        const res = await adapterRef.current.save(latestDataRef.current);
        setSyncState(res.synced ? 'synced' : 'offline-pending');
        if (res.synced) {
          toast('Conexión recuperada: datos sincronizados.', 'info');
        }
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncState('offline-pending');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPrivacyMode((prev) => !prev);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && saveTimerRef.current && adapterRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        void adapterRef.current.save(latestDataRef.current);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadForMode, toast]);

  const schedulePersist = useCallback((nextSnapshot: AppDatabaseSnapshot) => {
    if (!adapterRef.current) return;
    setSyncState('saving');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      if (!adapterRef.current) return;
      const res = await adapterRef.current.save(nextSnapshot);
      setSyncState(res.synced ? 'synced' : 'offline-pending');
    }, 280);
  }, []);

  const mutate = useCallback(
    (updater: (prev: AppDatabaseSnapshot) => AppDatabaseSnapshot) => {
      setData((prev) => {
        const next = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        schedulePersist(next);
        return next;
      });
    },
    [schedulePersist]
  );

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      toast(
        next
          ? 'Modo Privacidad activado (notas y alertas ocultas para proyectar).'
          : 'Modo Privacidad desactivado.',
        'info'
      );
      return next;
    });
  }, [toast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const switchMode = useCallback(
    async (nextMode: AppMode) => {
      try {
        localStorage.setItem(MODE_STORAGE_KEY, nextMode);
      } catch {
        // ignore
      }
      await loadForMode(nextMode, authUser);
      toast(
        nextMode === 'local'
          ? 'Cambiaste a Versión Local Personal.'
          : 'Modo Nube Multi-Docente seleccionado.',
        'info'
      );
    },
    [authUser, loadForMode, toast]
  );

  const resetToEmpty = useCallback(async () => {
    const empty = createEmptySnapshot(data.profile.name || '');
    empty.profile = { ...data.profile };
    setData(empty);
    if (adapterRef.current) {
      await adapterRef.current.save(empty);
    }
    toast('Espacio vaciado listo para empezar desde cero.');
  }, [data.profile, toast]);

  // ---------- Auth ----------
  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const json = (await res.json()) as { user?: AuthUser; error?: string };
        if (!res.ok || !json.user) {
          return { ok: false, error: json.error || 'Error de inicio de sesión' };
        }
        setAuthUser(json.user);
        try {
          localStorage.setItem(MODE_STORAGE_KEY, 'cloud');
        } catch {
          // ignore
        }
        await loadForMode('cloud', json.user);
        toast(`¡Bienvenido/a, ${json.user.name}!`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Sin conexión con el servidor.' };
      }
    },
    [loadForMode, toast]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password }),
        });
        const json = (await res.json()) as { user?: AuthUser; error?: string };
        if (!res.ok || !json.user) {
          return { ok: false, error: json.error || 'No se pudo registrar' };
        }
        setAuthUser(json.user);
        try {
          localStorage.setItem(MODE_STORAGE_KEY, 'cloud');
        } catch {
          // ignore
        }
        await loadForMode('cloud', json.user);
        toast(`Cuenta creada para ${json.user.name}.`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Sin conexión con el servidor.' };
      }
    },
    [loadForMode, toast]
  );

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthUser(null);
    if (mode === 'cloud') {
      adapterRef.current = null;
    }
    toast('Sesión cerrada.', 'info');
  }, [mode, toast]);

  // ---------- Profile & Backup ----------
  const updateProfile = useCallback(
    (patch: Partial<TeacherProfile>) => {
      mutate((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
    },
    [mutate]
  );

  const exportJsonBackup = useCallback(() => {
    const blob = new Blob([JSON.stringify(latestDataRef.current, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `appdocente-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Respaldo JSON descargado.');
  }, [toast]);

  const importJsonBackup = useCallback(
    (snapshot: AppDatabaseSnapshot, strategy: 'replace' | 'merge') => {
      if (strategy === 'replace') {
        mutate(() =>
          normalizeSnapshotCycles({ ...snapshot, schemaVersion: CURRENT_SCHEMA_VERSION })
        );
        toast('Respaldo restaurado completamente.');
        return;
      }

      mutate((prev) => {
        const mergeById = <T extends { id: string }>(base: T[], incoming: T[]) => {
          const map = new Map(base.map((i) => [i.id, i]));
          for (const item of incoming) map.set(item.id, item);
          return Array.from(map.values());
        };
        return normalizeSnapshotCycles({
          ...prev,
          cycles: mergeById(prev.cycles, snapshot.cycles || []),
          courses: mergeById(prev.courses, snapshot.courses || []),
          periods: mergeById(prev.periods, snapshot.periods || []),
          students: mergeById(prev.students, snapshot.students || []),
          evaluations: mergeById(prev.evaluations, snapshot.evaluations || []),
          grades: mergeById(prev.grades, snapshot.grades || []),
          attendance: mergeById(prev.attendance, snapshot.attendance || []),
          lessonLogs: mergeById(prev.lessonLogs, snapshot.lessonLogs || []),
          observations: mergeById(prev.observations, snapshot.observations || []),
          calendarEvents: mergeById(prev.calendarEvents, snapshot.calendarEvents || []),
          rubrics: mergeById(prev.rubrics, snapshot.rubrics || []),
          messageTemplates: mergeById(prev.messageTemplates, snapshot.messageTemplates || []),
        });
      });
      toast('Respaldo combinado con tus datos actuales.');
    },
    [mutate, toast]
  );

  // ---------- Cycles ----------
  const setActiveCycle = useCallback(
    (cycleId: string) => {
      const target = latestDataRef.current.cycles.find((c) => c.id === cycleId);
      mutate((prev) => ({ ...prev, activeCycleId: cycleId }));
      if (target) {
        toast(`Ciclo activo: ${target.name}`, 'info');
      }
    },
    [mutate, toast]
  );

  const cloneCoursesToCycle = useCallback(
    (params: { fromCycleId: string; toCycleId: string; cloneStudents?: boolean }) => {
      const targetCycle = latestDataRef.current.cycles.find(
        (c) => c.id === params.toCycleId
      );
      if (!targetCycle || params.fromCycleId === params.toCycleId) return 0;

      const sourceCourses = latestDataRef.current.courses.filter(
        (c) => c.cycleId === params.fromCycleId
      );
      if (sourceCourses.length === 0) return 0;

      mutate((prev) => {
        const nextCourses: Course[] = [];
        const nextPeriods: Period[] = [];
        const nextStudents: Student[] = [];

        for (const sc of sourceCourses) {
          const newCourseId = generateId('course');
          nextCourses.push({
            ...sc,
            id: newCourseId,
            cycleId: targetCycle.id,
            createdAt: new Date().toISOString(),
          });
          nextPeriods.push(
            ...createDefaultPeriods(newCourseId, targetCycle.year, sc.periodScheme)
          );
          if (params.cloneStudents) {
            const sourceStudents = prev.students.filter(
              (s) => s.courseId === sc.id && s.status === 'activo'
            );
            for (const st of sourceStudents) {
              nextStudents.push({
                ...st,
                id: generateId('st'),
                courseId: newCourseId,
                createdAt: new Date().toISOString(),
              });
            }
          }
        }

        return {
          ...prev,
          activeCycleId: targetCycle.id,
          courses: [...prev.courses, ...nextCourses],
          periods: [...prev.periods, ...nextPeriods],
          students: [...prev.students, ...nextStudents],
        };
      });

      toast(
        `${sourceCourses.length} cursos copiados a ${targetCycle.name}.`
      );
      return sourceCourses.length;
    },
    [mutate, toast]
  );

  const createCycle = useCallback(
    (params: {
      year: number;
      name: string;
      cloneFromCycleId?: string;
      cloneStudents?: boolean;
    }) => {
      const newCycle: AcademicCycle = {
        id: generateId('cycle'),
        year: params.year,
        name: params.name,
        archived: false,
        createdAt: new Date().toISOString(),
      };

      mutate((prev) => {
        const nextCourses: Course[] = [];
        const nextPeriods: Period[] = [];
        const nextStudents: Student[] = [];

        if (params.cloneFromCycleId) {
          const sourceCourses = prev.courses.filter(
            (c) => c.cycleId === params.cloneFromCycleId
          );
          for (const sc of sourceCourses) {
            const newCourseId = generateId('course');
            nextCourses.push({
              ...sc,
              id: newCourseId,
              cycleId: newCycle.id,
              createdAt: new Date().toISOString(),
            });
            nextPeriods.push(
              ...createDefaultPeriods(newCourseId, params.year, sc.periodScheme)
            );
            if (params.cloneStudents) {
              const sourceStudents = prev.students.filter(
                (s) => s.courseId === sc.id && s.status === 'activo'
              );
              for (const st of sourceStudents) {
                nextStudents.push({
                  ...st,
                  id: generateId('st'),
                  courseId: newCourseId,
                  createdAt: new Date().toISOString(),
                });
              }
            }
          }
        }

        return {
          ...prev,
          cycles: [...prev.cycles, newCycle].sort((a, b) => a.year - b.year),
          activeCycleId: newCycle.id,
          courses: [...prev.courses, ...nextCourses],
          periods: [...prev.periods, ...nextPeriods],
          students: [...prev.students, ...nextStudents],
        };
      });

      toast(`Ciclo "${params.name}" creado.`);
      return newCycle;
    },
    [mutate, toast]
  );

  const toggleArchiveCycle = useCallback(
    (cycleId: string) => {
      mutate((prev) => ({
        ...prev,
        cycles: prev.cycles.map((c) =>
          c.id === cycleId ? { ...c, archived: !c.archived } : c
        ),
      }));
      toast('Estado de archivo del ciclo actualizado.');
    },
    [mutate, toast]
  );

  // ---------- Courses & Periods ----------
  const addCourse = useCallback(
    (courseInput: Omit<Course, 'id' | 'cycleId' | 'createdAt'>) => {
      const cycle =
        latestDataRef.current.cycles.find(
          (c) => c.id === latestDataRef.current.activeCycleId
        ) || latestDataRef.current.cycles[0];
      const newCourse: Course = {
        ...courseInput,
        id: generateId('course'),
        cycleId: cycle?.id || latestDataRef.current.activeCycleId,
        createdAt: new Date().toISOString(),
      };
      const newPeriods = createDefaultPeriods(
        newCourse.id,
        cycle?.year || new Date().getFullYear(),
        newCourse.periodScheme
      );
      mutate((prev) => ({
        ...prev,
        courses: [...prev.courses, newCourse],
        periods: [...prev.periods, ...newPeriods],
      }));
      toast(`Curso ${newCourse.yearDivision} — ${newCourse.subject} creado.`);
      return newCourse;
    },
    [mutate, toast]
  );

  const updateCourse = useCallback(
    (courseId: string, patch: Partial<Course>) => {
      mutate((prev) => ({
        ...prev,
        courses: prev.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c)),
      }));
    },
    [mutate]
  );

  const deleteCourse = useCallback(
    (courseId: string) => {
      mutate((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== courseId),
        periods: prev.periods.filter((p) => p.courseId !== courseId),
        students: prev.students.filter((s) => s.courseId !== courseId),
        evaluations: prev.evaluations.filter((e) => e.courseId !== courseId),
        grades: prev.grades.filter((g) => g.courseId !== courseId),
        attendance: prev.attendance.filter((a) => a.courseId !== courseId),
        lessonLogs: prev.lessonLogs.filter((l) => l.courseId !== courseId),
        observations: prev.observations.filter((o) => o.courseId !== courseId),
        calendarEvents: prev.calendarEvents.filter((ev) => ev.courseId !== courseId),
        seating: prev.seating.filter((s) => s.courseId !== courseId),
        pickerStates: prev.pickerStates.filter((p) => p.courseId !== courseId),
        savedGroups: prev.savedGroups.filter((g) => g.courseId !== courseId),
      }));
      toast('Curso eliminado.');
    },
    [mutate, toast]
  );

  const addPeriod = useCallback(
    (period: Omit<Period, 'id'>) => {
      mutate((prev) => ({
        ...prev,
        periods: [...prev.periods, { ...period, id: generateId('per') }],
      }));
    },
    [mutate]
  );

  const updatePeriod = useCallback(
    (periodId: string, patch: Partial<Period>) => {
      mutate((prev) => ({
        ...prev,
        periods: prev.periods.map((p) => (p.id === periodId ? { ...p, ...patch } : p)),
      }));
    },
    [mutate]
  );

  const deletePeriod = useCallback(
    (periodId: string) => {
      mutate((prev) => ({
        ...prev,
        periods: prev.periods.filter((p) => p.id !== periodId),
      }));
    },
    [mutate]
  );

  // ---------- Students ----------
  const addStudent = useCallback(
    (input: Omit<Student, 'id' | 'createdAt'>) => {
      const student: Student = {
        ...input,
        id: generateId('st'),
        createdAt: new Date().toISOString(),
      };
      mutate((prev) => ({ ...prev, students: [...prev.students, student] }));
      toast(`Alumno ${student.lastName}, ${student.firstName} agregado.`);
      return student;
    },
    [mutate, toast]
  );

  const addStudentsBulk = useCallback(
    (courseId: string, items: Omit<Student, 'id' | 'courseId' | 'createdAt'>[]) => {
      const now = new Date().toISOString();
      const created: Student[] = items
        .filter((i) => i.lastName.trim() || i.firstName.trim())
        .map((i) => ({
          ...i,
          id: generateId('st'),
          courseId,
          createdAt: now,
        }));
      if (created.length === 0) return 0;
      mutate((prev) => ({ ...prev, students: [...prev.students, ...created] }));
      toast(`${created.length} alumnos importados correctamente.`);
      return created.length;
    },
    [mutate, toast]
  );

  const updateStudent = useCallback(
    (studentId: string, patch: Partial<Student>) => {
      mutate((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, ...patch } : s)),
      }));
    },
    [mutate]
  );

  const deleteStudent = useCallback(
    (studentId: string) => {
      mutate((prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== studentId),
        grades: prev.grades.filter((g) => g.studentId !== studentId),
        attendance: prev.attendance.filter((a) => a.studentId !== studentId),
        observations: prev.observations.filter((o) => o.studentId !== studentId),
      }));
      toast('Alumno eliminado del curso.');
    },
    [mutate, toast]
  );

  // ---------- Attendance ----------
  const setSingleAttendance = useCallback(
    (
      courseId: string,
      date: string,
      studentId: string,
      status: AttendanceStatus,
      reason?: string
    ) => {
      const id = `${courseId}_${date}_${studentId}`;
      const record: AttendanceRecord = {
        id,
        courseId,
        date,
        studentId,
        status,
        reason,
        updatedAt: new Date().toISOString(),
      };
      mutate((prev) => {
        const exists = prev.attendance.some((a) => a.id === id);
        return {
          ...prev,
          attendance: exists
            ? prev.attendance.map((a) => (a.id === id ? record : a))
            : [...prev.attendance, record],
        };
      });
    },
    [mutate]
  );

  const markAllPresent = useCallback(
    (courseId: string, date: string) => {
      const now = new Date().toISOString();
      mutate((prev) => {
        const activeStudents = prev.students.filter(
          (s) => s.courseId === courseId && s.status === 'activo'
        );
        const byId = new Map(prev.attendance.map((a) => [a.id, a]));
        for (const st of activeStudents) {
          const id = `${courseId}_${date}_${st.id}`;
          byId.set(id, {
            id,
            courseId,
            date,
            studentId: st.id,
            status: 'presente',
            updatedAt: now,
          });
        }
        return { ...prev, attendance: Array.from(byId.values()) };
      });
      toast('Todos los alumnos marcados como Presentes.');
    },
    [mutate, toast]
  );

  const clearAttendanceForDate = useCallback(
    (courseId: string, date: string) => {
      mutate((prev) => ({
        ...prev,
        attendance: prev.attendance.filter(
          (a) => !(a.courseId === courseId && a.date === date)
        ),
      }));
      toast('Asistencia de la fecha eliminada.', 'info');
    },
    [mutate, toast]
  );

  const applyQrCheckins = useCallback(
    (courseId: string, date: string, checkedInIds: string[]) => {
      if (checkedInIds.length === 0) return 0;
      const now = new Date().toISOString();
      mutate((prev) => {
        const byId = new Map(prev.attendance.map((a) => [a.id, a]));
        for (const studentId of checkedInIds) {
          const id = `${courseId}_${date}_${studentId}`;
          byId.set(id, {
            id,
            courseId,
            date,
            studentId,
            status: 'presente',
            reason: 'Check-in QR',
            updatedAt: now,
          });
        }
        return { ...prev, attendance: Array.from(byId.values()) };
      });
      toast(`${checkedInIds.length} asistencias sincronizadas desde QR.`);
      return checkedInIds.length;
    },
    [mutate, toast]
  );

  // ---------- Evaluations & Grades ----------
  const addEvaluation = useCallback(
    (input: Omit<Evaluation, 'id' | 'createdAt'>) => {
      const ev: Evaluation = {
        ...input,
        id: generateId('ev'),
        createdAt: new Date().toISOString(),
      };
      mutate((prev) => ({ ...prev, evaluations: [...prev.evaluations, ev] }));
      toast(`Evaluación "${ev.title}" creada.`);
      return ev;
    },
    [mutate, toast]
  );

  const updateEvaluation = useCallback(
    (evaluationId: string, patch: Partial<Evaluation>) => {
      mutate((prev) => ({
        ...prev,
        evaluations: prev.evaluations.map((e) =>
          e.id === evaluationId ? { ...e, ...patch } : e
        ),
      }));
    },
    [mutate]
  );

  const deleteEvaluation = useCallback(
    (evaluationId: string) => {
      mutate((prev) => ({
        ...prev,
        evaluations: prev.evaluations.filter((e) => e.id !== evaluationId),
        grades: prev.grades.filter((g) => g.evaluationId !== evaluationId),
      }));
      toast('Evaluación eliminada.');
    },
    [mutate, toast]
  );

  const upsertGrade = useCallback(
    (input: Omit<GradeRecord, 'id' | 'updatedAt'>) => {
      const id = `${input.evaluationId}_${input.studentId}`;
      const record: GradeRecord = {
        ...input,
        id,
        updatedAt: new Date().toISOString(),
      };
      mutate((prev) => {
        const exists = prev.grades.some((g) => g.id === id);
        return {
          ...prev,
          grades: exists
            ? prev.grades.map((g) => (g.id === id ? record : g))
            : [...prev.grades, record],
        };
      });
    },
    [mutate]
  );

  // ---------- Lesson Logs ----------
  const upsertLessonLog = useCallback(
    (input: Omit<LessonLog, 'id' | 'updatedAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      mutate((prev) => {
        const existing = input.id
          ? prev.lessonLogs.find((l) => l.id === input.id)
          : prev.lessonLogs.find(
              (l) => l.courseId === input.courseId && l.date === input.date
            );
        if (existing) {
          return {
            ...prev,
            lessonLogs: prev.lessonLogs.map((l) =>
              l.id === existing.id ? { ...existing, ...input, updatedAt: now } : l
            ),
          };
        }
        return {
          ...prev,
          lessonLogs: [
            { ...input, id: generateId('log'), updatedAt: now },
            ...prev.lessonLogs,
          ],
        };
      });
      toast('Registro del libro de temas guardado.');
    },
    [mutate, toast]
  );

  const deleteLessonLog = useCallback(
    (logId: string) => {
      mutate((prev) => ({
        ...prev,
        lessonLogs: prev.lessonLogs.filter((l) => l.id !== logId),
      }));
      toast('Registro de clase eliminado.');
    },
    [mutate, toast]
  );

  // ---------- Observations ----------
  const addObservation = useCallback(
    (input: Omit<Observation, 'id' | 'createdAt'>) => {
      const obs: Observation = {
        ...input,
        id: generateId('obs'),
        createdAt: new Date().toISOString(),
      };
      mutate((prev) => ({ ...prev, observations: [obs, ...prev.observations] }));
      toast('Observación registrada en el legajo.');
    },
    [mutate, toast]
  );

  const deleteObservation = useCallback(
    (obsId: string) => {
      mutate((prev) => ({
        ...prev,
        observations: prev.observations.filter((o) => o.id !== obsId),
      }));
    },
    [mutate]
  );

  // ---------- Calendar ----------
  const addCalendarEvent = useCallback(
    (input: Omit<CalendarEvent, 'id' | 'cycleId'>) => {
      mutate((prev) => ({
        ...prev,
        calendarEvents: [
          ...prev.calendarEvents,
          { ...input, id: generateId('cal'), cycleId: prev.activeCycleId },
        ],
      }));
      toast('Evento agregado al calendario.');
    },
    [mutate, toast]
  );

  const deleteCalendarEvent = useCallback(
    (evId: string) => {
      mutate((prev) => ({
        ...prev,
        calendarEvents: prev.calendarEvents.filter((e) => e.id !== evId),
      }));
    },
    [mutate]
  );

  // ---------- Rubrics ----------
  const addRubric = useCallback(
    (input: Omit<Rubric, 'id' | 'createdAt'>) => {
      const rubric: Rubric = {
        ...input,
        id: generateId('rub'),
        createdAt: new Date().toISOString(),
      };
      mutate((prev) => ({ ...prev, rubrics: [...prev.rubrics, rubric] }));
      toast(`Rúbrica "${rubric.title}" creada.`);
      return rubric;
    },
    [mutate, toast]
  );

  const updateRubric = useCallback(
    (rubricId: string, patch: Partial<Rubric>) => {
      mutate((prev) => ({
        ...prev,
        rubrics: prev.rubrics.map((r) => (r.id === rubricId ? { ...r, ...patch } : r)),
      }));
    },
    [mutate]
  );

  const deleteRubric = useCallback(
    (rubricId: string) => {
      mutate((prev) => ({
        ...prev,
        rubrics: prev.rubrics.filter((r) => r.id !== rubricId),
      }));
      toast('Rúbrica eliminada.');
    },
    [mutate, toast]
  );

  // ---------- Classroom Tools ----------
  const saveSeating = useCallback(
    (courseId: string, seats: Record<string, string>) => {
      const now = new Date().toISOString();
      mutate((prev) => {
        const exists = prev.seating.some((s) => s.courseId === courseId);
        return {
          ...prev,
          seating: exists
            ? prev.seating.map((s) =>
                s.courseId === courseId ? { courseId, seats, updatedAt: now } : s
              )
            : [...prev.seating, { courseId, seats, updatedAt: now }],
        };
      });
    },
    [mutate]
  );

  const updatePickerState = useCallback(
    (courseId: string, pickedStudentIds: string[]) => {
      const now = new Date().toISOString();
      mutate((prev) => {
        const exists = prev.pickerStates.some((p) => p.courseId === courseId);
        return {
          ...prev,
          pickerStates: exists
            ? prev.pickerStates.map((p) =>
                p.courseId === courseId
                  ? { courseId, pickedStudentIds, updatedAt: now }
                  : p
              )
            : [...prev.pickerStates, { courseId, pickedStudentIds, updatedAt: now }],
        };
      });
    },
    [mutate]
  );

  const saveGroupSet = useCallback(
    (input: Omit<SavedGroupSet, 'id' | 'createdAt'>) => {
      mutate((prev) => ({
        ...prev,
        savedGroups: [
          { ...input, id: generateId('grp'), createdAt: new Date().toISOString() },
          ...prev.savedGroups,
        ],
      }));
      toast('Grupos guardados.');
    },
    [mutate, toast]
  );

  const deleteGroupSet = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        savedGroups: prev.savedGroups.filter((g) => g.id !== id),
      }));
    },
    [mutate]
  );

  // ---------- Templates ----------
  const addMessageTemplate = useCallback(
    (tpl: Omit<MessageTemplate, 'id'>) => {
      mutate((prev) => ({
        ...prev,
        messageTemplates: [...prev.messageTemplates, { ...tpl, id: generateId('tpl') }],
      }));
      toast('Plantilla guardada.');
    },
    [mutate, toast]
  );

  const updateMessageTemplate = useCallback(
    (id: string, patch: Partial<MessageTemplate>) => {
      mutate((prev) => ({
        ...prev,
        messageTemplates: prev.messageTemplates.map((t) =>
          t.id === id ? { ...t, ...patch } : t
        ),
      }));
    },
    [mutate]
  );

  const deleteMessageTemplate = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        messageTemplates: prev.messageTemplates.filter((t) => t.id !== id),
      }));
    },
    [mutate]
  );

  const activeCycle = useMemo(
    () => data.cycles.find((c) => c.id === data.activeCycleId) || data.cycles[0],
    [data.cycles, data.activeCycleId]
  );

  const cycleCourses = useMemo(
    () => data.courses.filter((c) => c.cycleId === activeCycle?.id),
    [data.courses, activeCycle?.id]
  );

  const isReadOnly = Boolean(activeCycle?.archived);
  const needsCloudLogin = mode === 'cloud' && !authUser;

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      data,
      mode,
      authUser,
      backendInfo,
      needsCloudLogin,
      isOnline,
      syncState,
      privacyMode,
      theme,
      activeCycle,
      isReadOnly,
      cycleCourses,
      toasts,
      toast,
      dismissToast,
      togglePrivacyMode,
      toggleTheme,
      switchMode,
      resetToEmpty,
      login,
      register,
      logout,
      updateProfile,
      exportJsonBackup,
      importJsonBackup,
      setActiveCycle,
      createCycle,
      cloneCoursesToCycle,
      toggleArchiveCycle,
      addCourse,
      updateCourse,
      deleteCourse,
      addPeriod,
      updatePeriod,
      deletePeriod,
      addStudent,
      addStudentsBulk,
      updateStudent,
      deleteStudent,
      setSingleAttendance,
      markAllPresent,
      clearAttendanceForDate,
      applyQrCheckins,
      addEvaluation,
      updateEvaluation,
      deleteEvaluation,
      upsertGrade,
      upsertLessonLog,
      deleteLessonLog,
      addObservation,
      deleteObservation,
      addCalendarEvent,
      deleteCalendarEvent,
      addRubric,
      updateRubric,
      deleteRubric,
      saveSeating,
      updatePickerState,
      saveGroupSet,
      deleteGroupSet,
      addMessageTemplate,
      updateMessageTemplate,
      deleteMessageTemplate,
    }),
    [
      ready,
      data,
      mode,
      authUser,
      backendInfo,
      needsCloudLogin,
      isOnline,
      syncState,
      privacyMode,
      theme,
      activeCycle,
      isReadOnly,
      cycleCourses,
      toasts,
      toast,
      dismissToast,
      togglePrivacyMode,
      toggleTheme,
      switchMode,
      resetToEmpty,
      login,
      register,
      logout,
      updateProfile,
      exportJsonBackup,
      importJsonBackup,
      setActiveCycle,
      createCycle,
      cloneCoursesToCycle,
      toggleArchiveCycle,
      addCourse,
      updateCourse,
      deleteCourse,
      addPeriod,
      updatePeriod,
      deletePeriod,
      addStudent,
      addStudentsBulk,
      updateStudent,
      deleteStudent,
      setSingleAttendance,
      markAllPresent,
      clearAttendanceForDate,
      applyQrCheckins,
      addEvaluation,
      updateEvaluation,
      deleteEvaluation,
      upsertGrade,
      upsertLessonLog,
      deleteLessonLog,
      addObservation,
      deleteObservation,
      addCalendarEvent,
      deleteCalendarEvent,
      addRubric,
      updateRubric,
      deleteRubric,
      saveSeating,
      updatePickerState,
      saveGroupSet,
      deleteGroupSet,
      addMessageTemplate,
      updateMessageTemplate,
      deleteMessageTemplate,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
