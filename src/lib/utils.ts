import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { CourseColor, Period, PeriodScheme } from '@/types/domain';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function todayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateES(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function formatShortDateES(isoDate: string): string {
  if (!isoDate) return '—';
  const [, m, d] = isoDate.split('-').map(Number);
  if (!m || !d) return isoDate;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

export const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
export const DAY_NAMES_FULL = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

export const COURSE_COLOR_STYLES: Record<
  CourseColor,
  { badge: string; dot: string; border: string; bgSoft: string; text: string }
> = {
  teal: {
    badge: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300',
    dot: 'bg-teal-600 dark:bg-teal-400',
    border: 'border-l-teal-600 dark:border-l-teal-400',
    bgSoft: 'bg-teal-50/70 dark:bg-teal-950/30',
    text: 'text-teal-700 dark:text-teal-300',
  },
  indigo: {
    badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300',
    dot: 'bg-indigo-600 dark:bg-indigo-400',
    border: 'border-l-indigo-600 dark:border-l-indigo-400',
    bgSoft: 'bg-indigo-50/70 dark:bg-indigo-950/30',
    text: 'text-indigo-700 dark:text-indigo-300',
  },
  amber: {
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
    dot: 'bg-amber-600 dark:bg-amber-400',
    border: 'border-l-amber-600 dark:border-l-amber-400',
    bgSoft: 'bg-amber-50/70 dark:bg-amber-950/30',
    text: 'text-amber-700 dark:text-amber-300',
  },
  rose: {
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
    dot: 'bg-rose-600 dark:bg-rose-400',
    border: 'border-l-rose-600 dark:border-l-rose-400',
    bgSoft: 'bg-rose-50/70 dark:bg-rose-950/30',
    text: 'text-rose-700 dark:text-rose-300',
  },
  emerald: {
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    border: 'border-l-emerald-600 dark:border-l-emerald-400',
    bgSoft: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  sky: {
    badge: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
    dot: 'bg-sky-600 dark:bg-sky-400',
    border: 'border-l-sky-600 dark:border-l-sky-400',
    bgSoft: 'bg-sky-50/70 dark:bg-sky-950/30',
    text: 'text-sky-700 dark:text-sky-300',
  },
  violet: {
    badge: 'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300',
    dot: 'bg-violet-600 dark:bg-violet-400',
    border: 'border-l-violet-600 dark:border-l-violet-400',
    bgSoft: 'bg-violet-50/70 dark:bg-violet-950/30',
    text: 'text-violet-700 dark:text-violet-300',
  },
};

export function createDefaultPeriods(
  courseId: string,
  year: number,
  scheme: PeriodScheme
): Period[] {
  if (scheme === 'cuatrimestres') {
    return [
      {
        id: generateId('per'),
        courseId,
        name: '1° Cuatrimestre',
        order: 1,
        startDate: `${year}-03-01`,
        endDate: `${year}-07-15`,
      },
      {
        id: generateId('per'),
        courseId,
        name: '2° Cuatrimestre',
        order: 2,
        startDate: `${year}-07-16`,
        endDate: `${year}-12-15`,
      },
    ];
  }
  if (scheme === 'bimestres') {
    return [
      { id: generateId('per'), courseId, name: '1° Bimestre', order: 1, startDate: `${year}-03-01`, endDate: `${year}-04-30` },
      { id: generateId('per'), courseId, name: '2° Bimestre', order: 2, startDate: `${year}-05-01`, endDate: `${year}-07-15` },
      { id: generateId('per'), courseId, name: '3° Bimestre', order: 3, startDate: `${year}-07-16`, endDate: `${year}-09-30` },
      { id: generateId('per'), courseId, name: '4° Bimestre', order: 4, startDate: `${year}-10-01`, endDate: `${year}-12-15` },
    ];
  }
  return [
    {
      id: generateId('per'),
      courseId,
      name: '1° Trimestre',
      order: 1,
      startDate: `${year}-03-01`,
      endDate: `${year}-05-31`,
    },
    {
      id: generateId('per'),
      courseId,
      name: '2° Trimestre',
      order: 2,
      startDate: `${year}-06-01`,
      endDate: `${year}-08-31`,
    },
    {
      id: generateId('per'),
      courseId,
      name: '3° Trimestre',
      order: 3,
      startDate: `${year}-09-01`,
      endDate: `${year}-12-15`,
    },
  ];
}

export function studentFullName(student: { lastName: string; firstName: string }): string {
  return `${student.lastName}, ${student.firstName}`;
}

export function sortStudentsAlpha<T extends { lastName: string; firstName: string }>(
  students: T[]
): T[] {
  return [...students].sort((a, b) =>
    studentFullName(a).localeCompare(studentFullName(b), 'es', { sensitivity: 'base' })
  );
}
