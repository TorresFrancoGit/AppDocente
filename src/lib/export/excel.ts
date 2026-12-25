import * as XLSX from 'xlsx';
import type {
  AttendanceRecord,
  Course,
  Evaluation,
  GradeRecord,
  Period,
  Student,
} from '@/types/domain';
import {
  calculateAttendanceSummary,
  calculateStudentAverage,
  formatGradeDisplay,
  numericToConceptual,
} from '@/lib/calculations';
import { formatShortDateES, sortStudentsAlpha, studentFullName } from '@/lib/utils';

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Record<string, string>[];
}

export function downloadStudentsTemplate(): void {
  const headers = [
    ['Apellido', 'Nombre', 'DNI', 'Email', 'Adulto Responsable', 'Teléfono Responsable'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(headers);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Alumnos');
  XLSX.writeFile(wb, 'plantilla-alumnos-appdocente.xlsx');
}

export async function parseStudentsSpreadsheet(file: File): Promise<ParsedSpreadsheet> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    return { headers: [], rows: [] };
  }
  const sheet = workbook.Sheets[firstSheet];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (raw.length === 0) {
    return { headers: [], rows: [] };
  }
  const headers = Object.keys(raw[0]);
  const rows = raw.map((row) => {
    const clean: Record<string, string> = {};
    for (const h of headers) {
      clean[h] = String(row[h] ?? '').trim();
    }
    return clean;
  });
  return { headers, rows };
}

export function exportCourseGradesExcel(
  course: Course,
  students: Student[],
  periods: Period[],
  evaluations: Evaluation[],
  grades: GradeRecord[]
): void {
  const sortedStudents = sortStudentsAlpha(students.filter((s) => s.status === 'activo'));
  const sortedPeriods = [...periods].sort((a, b) => a.order - b.order);
  const sortedEvals = [...evaluations].sort((a, b) => a.date.localeCompare(b.date));

  const gradeMap = new Map<string, GradeRecord>();
  for (const g of grades) {
    gradeMap.set(`${g.evaluationId}_${g.studentId}`, g);
  }

  const rows = sortedStudents.map((student) => {
    const row: Record<string, string | number> = {
      Alumno: studentFullName(student),
      DNI: student.dni || '',
    };

    for (const ev of sortedEvals) {
      const rec = gradeMap.get(`${ev.id}_${student.id}`);
      row[`${ev.title} (${formatShortDateES(ev.date)})`] = formatGradeDisplay(
        rec,
        course.gradeScale
      );
    }

    for (const per of sortedPeriods) {
      const avg = calculateStudentAverage(student.id, course, evaluations, grades, per.id);
      row[`Prom. ${per.name}`] = numericToConceptual(avg, course.gradeScale);
    }

    const finalAvg = calculateStudentAverage(student.id, course, evaluations, grades);
    row['Promedio Final'] = numericToConceptual(finalAvg, course.gradeScale);

    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Calificaciones');
  const safeName = `${course.yearDivision}-${course.subject}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toLowerCase();
  XLSX.writeFile(wb, `notas_${safeName}.xlsx`);
}

export function exportCourseAttendanceExcel(
  course: Course,
  students: Student[],
  attendance: AttendanceRecord[]
): void {
  const sortedStudents = sortStudentsAlpha(students.filter((s) => s.status === 'activo'));
  const uniqueDates = Array.from(
    new Set(attendance.filter((a) => a.courseId === course.id).map((a) => a.date))
  ).sort();

  const attMap = new Map<string, AttendanceRecord>();
  for (const r of attendance) {
    if (r.courseId === course.id) {
      attMap.set(`${r.date}_${r.studentId}`, r);
    }
  }

  const shortStatus: Record<string, string> = {
    presente: 'P',
    ausente: 'A',
    tardanza: 'T',
    justificado: 'J',
  };

  const rows = sortedStudents.map((student) => {
    const summary = calculateAttendanceSummary(student.id, course, attendance);
    const row: Record<string, string | number> = {
      Alumno: studentFullName(student),
      Presentes: summary.present,
      Ausentes: summary.absent,
      Tardanzas: summary.tardy,
      Justificados: summary.justified,
      'Faltas Efectivas': summary.effectiveAbsences,
      '% Asistencia': `${summary.percentage}%`,
    };

    for (const date of uniqueDates) {
      const rec = attMap.get(`${date}_${student.id}`);
      row[formatShortDateES(date)] = rec ? shortStatus[rec.status] : '—';
    }

    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Asistencia');
  const safeName = `${course.yearDivision}-${course.subject}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toLowerCase();
  XLSX.writeFile(wb, `asistencia_${safeName}.xlsx`);
}

export function exportCourseCsv(
  course: Course,
  students: Student[],
  evaluations: Evaluation[],
  grades: GradeRecord[],
  attendance: AttendanceRecord[]
): void {
  const sortedStudents = sortStudentsAlpha(students.filter((s) => s.status === 'activo'));
  const headers = [
    'Apellido',
    'Nombre',
    'DNI',
    'Promedio Final',
    'Asistencia %',
    'Presentes',
    'Ausentes',
    'Tardanzas',
  ];

  const lines = [headers.join(';')];
  for (const student of sortedStudents) {
    const avg = calculateStudentAverage(student.id, course, evaluations, grades);
    const att = calculateAttendanceSummary(student.id, course, attendance);
    const cols = [
      student.lastName,
      student.firstName,
      student.dni || '',
      numericToConceptual(avg, course.gradeScale),
      `${att.percentage}%`,
      String(att.present),
      String(att.absent),
      String(att.tardy),
    ].map((c) => `"${c.replace(/"/g, '""')}"`);
    lines.push(cols.join(';'));
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = `${course.yearDivision}-${course.subject}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toLowerCase();
  a.href = url;
  a.download = `resumen_${safeName}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
