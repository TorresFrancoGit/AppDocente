'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  MessageSquare,
  Send,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Select,
  Textarea,
} from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import {
  calculateAttendanceSummary,
  calculateStudentAverage,
  computeCourseAlerts,
  interpolateTemplate,
  numericToConceptual,
} from '@/lib/calculations';
import { studentFullName } from '@/lib/utils';
import type { StudentAlert } from '@/types/domain';

const TYPE_LABELS: Record<StudentAlert['type'], string> = {
  promedio: 'Promedio bajo',
  asistencia: 'Asistencia crítica',
  racha: 'Faltas consecutivas',
  entregas: 'Entregas pendientes',
};

export default function AlertsPage() {
  const { data, cycleCourses, activeCycle, privacyMode, toast } = useApp();
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | StudentAlert['type']>('all');

  useEffect(() => {
    setCourseFilter('all');
  }, [activeCycle?.id]);

  const [msgTarget, setMsgTarget] = useState<{
    studentId: string;
    courseId: string;
    alertType: StudentAlert['type'];
  } | null>(null);
  const [tplId, setTplId] = useState('');
  const [msgBody, setMsgBody] = useState('');

  const allAlerts = useMemo(() => {
    const list: StudentAlert[] = [];
    for (const course of cycleCourses) {
      if (courseFilter !== 'all' && course.id !== courseFilter) continue;
      list.push(
        ...computeCourseAlerts(
          course,
          data.students,
          data.evaluations,
          data.grades,
          data.attendance
        )
      );
    }
    return typeFilter === 'all' ? list : list.filter((a) => a.type === typeFilter);
  }, [cycleCourses, courseFilter, typeFilter, data.students, data.evaluations, data.grades, data.attendance]);

  const studentById = useMemo(
    () => new Map(data.students.map((s) => [s.id, s])),
    [data.students]
  );
  const courseById = useMemo(
    () => new Map(cycleCourses.map((c) => [c.id, c])),
    [cycleCourses]
  );

  function buildMessage(studentId: string, courseId: string, templateId: string) {
    const st = studentById.get(studentId);
    const course = courseById.get(courseId);
    const tpl =
      data.messageTemplates.find((t) => t.id === templateId) ||
      data.messageTemplates[0];
    if (!st || !course || !tpl) return '';
    const avg = calculateStudentAverage(st.id, course, data.evaluations, data.grades);
    const att = calculateAttendanceSummary(st.id, course, data.attendance);
    return interpolateTemplate(tpl.body, {
      alumno: `${st.firstName} ${st.lastName}`,
      curso: course.yearDivision,
      materia: course.subject,
      escuela: course.school,
      promedio: numericToConceptual(avg, course.gradeScale),
      asistencia: String(att.percentage),
      docente: data.profile.name || 'Docente',
    });
  }

  function openQuickMessage(alert: StudentAlert) {
    const preferredCat =
      alert.type === 'asistencia' || alert.type === 'racha'
        ? 'asistencia'
        : alert.type === 'promedio'
          ? 'recuperatorio'
          : 'academico';
    const tpl =
      data.messageTemplates.find((t) => t.category === preferredCat) ||
      data.messageTemplates[0];
    const id = tpl?.id || '';
    setTplId(id);
    setMsgBody(buildMessage(alert.studentId, alert.courseId, id));
    setMsgTarget({
      studentId: alert.studentId,
      courseId: alert.courseId,
      alertType: alert.type,
    });
  }

  const targetStudent = msgTarget ? studentById.get(msgTarget.studentId) : null;

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Alertas Tempranas y Seguimiento
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Detección automática de riesgo académico, baja asistencia, rachas de faltas y
              entregas pendientes.
            </p>
          </div>
          <Badge variant={allAlerts.length > 0 ? 'rose' : 'emerald'}>
            {allAlerts.length} alertas activas
          </Badge>
        </div>

        {/* Filters */}
        <Card className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
              <option value="all">Todos los cursos</option>
              {cycleCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.yearDivision} — {c.subject}
                </option>
              ))}
            </Select>
            <Select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'all' | StudentAlert['type'])
              }
            >
              <option value="all">Todos los motivos</option>
              {Object.entries(TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        {privacyMode ? (
          <Card className="p-8 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Alertas ocultas por Modo Privacidad (Proyector)
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Desactivá el Modo Privacidad en la barra superior para consultar el detalle de
              riesgos individuales.
            </p>
          </Card>
        ) : allAlerts.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6 text-emerald-600" />}
            title="Sin alertas para los filtros elegidos"
            description="No se detectaron estudiantes en riesgo de promedio, asistencia o entregas pendientes."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {allAlerts.map((alert) => {
              const st = studentById.get(alert.studentId);
              const course = courseById.get(alert.courseId);
              if (!st || !course) return null;
              return (
                <Card
                  key={alert.id}
                  className={`p-4 border-l-4 ${
                    alert.severity === 'alta'
                      ? 'border-l-rose-600'
                      : 'border-l-amber-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/alumnos/${st.id}`}
                        className="font-semibold text-sm text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300"
                      >
                        {studentFullName(st)}
                      </Link>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {course.yearDivision} · {course.subject} · {course.school}
                      </div>
                    </div>
                    <Badge variant={alert.severity === 'alta' ? 'rose' : 'amber'}>
                      {TYPE_LABELS[alert.type]}
                    </Badge>
                  </div>

                  <p className="mt-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {alert.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {alert.detail}
                  </p>

                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <Link href={`/alumnos/${st.id}`}>
                      <Button size="sm" variant="outline">
                        Ver legajo
                      </Button>
                    </Link>
                    <Button size="sm" variant="primary" onClick={() => openQuickMessage(alert)}>
                      <MessageSquare className="h-3.5 w-3.5" /> Avisar a familia
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(msgTarget && targetStudent)}
        onClose={() => setMsgTarget(null)}
        title="Comunicar a familia / preceptoría"
        description={targetStudent ? studentFullName(targetStudent) : undefined}
      >
        {msgTarget && targetStudent ? (
          <div className="space-y-3.5">
            {data.messageTemplates.length > 0 ? (
              <Select
                value={tplId}
                onChange={(e) => {
                  setTplId(e.target.value);
                  setMsgBody(
                    buildMessage(msgTarget.studentId, msgTarget.courseId, e.target.value)
                  );
                }}
              >
                {data.messageTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            ) : (
              <p className="text-xs text-slate-500">
                Podés redactar el mensaje aquí o crear plantillas reutilizables en Aula y Rúbricas.
              </p>
            )}
            <Textarea
              rows={5}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(msgBody);
                  toast('Mensaje copiado al portapapeles.');
                }}
              >
                <Copy className="h-4 w-4" /> Copiar
              </Button>
              <a
                href={`https://wa.me/${(targetStudent.guardianPhone || '').replace(/\D/g, '')}?text=${encodeURIComponent(msgBody)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button>
                  <Send className="h-4 w-4" /> WhatsApp
                </Button>
              </a>
            </div>
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}
