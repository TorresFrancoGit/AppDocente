import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Course,
  Evaluation,
  GradeRecord,
  Observation,
  Period,
  Student,
  StudentAttendanceSummary,
  TeacherProfile,
} from '@/types/domain';
import {
  calculateStudentAverage,
  EVALUATION_CATEGORY_LABELS,
  formatGradeDisplay,
  numericToConceptual,
} from '@/lib/calculations';
import { formatDateES, studentFullName, todayISO } from '@/lib/utils';

export function exportStudentReportPdf(params: {
  profile: TeacherProfile;
  course: Course;
  student: Student;
  periods: Period[];
  evaluations: Evaluation[];
  grades: GradeRecord[];
  attendanceSummary: StudentAttendanceSummary;
  observations: Observation[];
}): void {
  const {
    profile,
    course,
    student,
    periods,
    evaluations,
    grades,
    attendanceSummary,
    observations,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 118, 110); // teal-700
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('INFORME PEDAGÓGICO INDIVIDUAL', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${course.school} — ${course.yearDivision} · ${course.subject}`, 14, 21);
  doc.text(`Fecha de emisión: ${formatDateES(todayISO())}`, pageWidth - 14, 21, {
    align: 'right',
  });

  // Student info box
  doc.setTextColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 36, pageWidth - 28, 24, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 36, pageWidth - 28, 24, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Estudiante: ${studentFullName(student)}`, 18, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`DNI: ${student.dni || 'No registrado'}   ·   Turno: ${course.shift}`, 18, 51);
  doc.text(`Docente: ${profile.name || 'Docente a cargo'}`, 18, 57);

  // Summary metrics
  const finalAvg = calculateStudentAverage(student.id, course, evaluations, grades);
  const avgStr = numericToConceptual(finalAvg, course.gradeScale);

  autoTable(doc, {
    startY: 66,
    head: [['Promedio General', '% Asistencia', 'Presentes', 'Ausentes', 'Tardanzas', 'Justificadas']],
    body: [
      [
        avgStr,
        `${attendanceSummary.percentage}% (Mín. ${course.minAttendancePct}%)`,
        String(attendanceSummary.present),
        String(attendanceSummary.absent),
        String(attendanceSummary.tardy),
        String(attendanceSummary.justified),
      ],
    ],
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9.5, halign: 'center' },
    margin: { left: 14, right: 14 },
  });

  // Period averages
  const sortedPeriods = [...periods].sort((a, b) => a.order - b.order);
  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 88;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Promedios por Período', 14, afterSummaryY + 10);

  autoTable(doc, {
    startY: afterSummaryY + 13,
    head: [sortedPeriods.map((p) => p.name)],
    body: [
      sortedPeriods.map((p) =>
        numericToConceptual(
          calculateStudentAverage(student.id, course, evaluations, grades, p.id),
          course.gradeScale
        )
      ),
    ],
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 10, halign: 'center', fontStyle: 'bold' },
    margin: { left: 14, right: 14 },
  });

  // Detailed evaluations
  const afterPeriodsY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 116;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Detalle de Evaluaciones y Trabajos Prácticos', 14, afterPeriodsY + 10);

  const gradeMap = new Map<string, GradeRecord>();
  for (const g of grades) {
    if (g.studentId === student.id) gradeMap.set(g.evaluationId, g);
  }
  const periodMap = new Map(periods.map((p) => [p.id, p.name]));

  const evalRows = [...evaluations]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((ev) => {
      const rec = gradeMap.get(ev.id);
      return [
        formatDateES(ev.date),
        periodMap.get(ev.periodId) || '—',
        ev.title + (ev.isMakeup ? ' (Recup.)' : ''),
        EVALUATION_CATEGORY_LABELS[ev.category],
        formatGradeDisplay(rec, course.gradeScale),
        ev.trackDelivery ? rec?.deliveryStatus || 'sin registro' : '—',
      ];
    });

  autoTable(doc, {
    startY: afterPeriodsY + 13,
    head: [['Fecha', 'Período', 'Instancia', 'Tipo', 'Nota', 'Entrega']],
    body: evalRows.length > 0 ? evalRows : [['—', '—', 'Sin evaluaciones registradas', '—', '—', '—']],
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 14, right: 14 },
  });

  // Pedagogical observations
  const afterEvalsY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170;

  if (observations.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Observaciones Pedagógicas', 14, afterEvalsY + 10);

    autoTable(doc, {
      startY: afterEvalsY + 13,
      head: [['Fecha', 'Categoría', 'Observación']],
      body: observations.map((o) => [formatDateES(o.date), o.tag.toUpperCase(), o.content]),
      headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 28 } },
      margin: { left: 14, right: 14 },
    });
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generado con AppDocente · Página ${i} de ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'center' }
    );
  }

  const fileSafe = `${student.lastName}_${student.firstName}_${course.subject}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toLowerCase();
  doc.save(`informe_${fileSafe}.pdf`);
}
