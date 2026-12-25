'use client';

import React, { useEffect, useState } from 'react';
import {
  Archive,
  Cloud,
  CopyPlus,
  Download,
  HardDrive,
  LogOut,
  Plus,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
} from '@/components/ui/Primitives';
import { useApp } from '@/context/AppContext';
import type { AppDatabaseSnapshot } from '@/types/domain';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function SettingsPage() {
  const {
    data,
    mode,
    authUser,
    backendInfo,
    isOnline,
    syncState,
    activeCycle,
    updateProfile,
    switchMode,
    logout,
    exportJsonBackup,
    importJsonBackup,
    resetToEmpty,
    createCycle,
    cloneCoursesToCycle,
    toggleArchiveCycle,
    setActiveCycle,
    toast,
  } = useApp();

  // Profile form
  const [profName, setProfName] = useState(data.profile.name);
  const [profEmail, setProfEmail] = useState(data.profile.email);
  const [profSchool, setProfSchool] = useState(data.profile.defaultSchool);

  // New Cycle Modal
  const [cycleModalOpen, setCycleModalOpen] = useState(false);
  const [newYear, setNewYear] = useState(2025);
  const [newCycleName, setNewCycleName] = useState('Ciclo Lectivo 2025');
  const [cloneFromId, setCloneFromId] = useState(activeCycle?.id || '');
  const [cloneStudents, setCloneStudents] = useState(false);

  // Clone Courses into Existing Cycle Modal
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [cloneSourceId, setCloneSourceId] = useState(activeCycle?.id || '');
  const [cloneTargetId, setCloneTargetId] = useState('');
  const [cloneIncludeStudents, setCloneIncludeStudents] = useState(false);

  // Import JSON preview modal
  const [pendingBackup, setPendingBackup] = useState<AppDatabaseSnapshot | null>(null);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    setProfName(data.profile.name);
    setProfEmail(data.profile.email);
    setProfSchool(data.profile.defaultSchool);
  }, [data.profile]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    updateProfile({
      name: profName.trim(),
      email: profEmail.trim(),
      defaultSchool: profSchool.trim(),
    });
    toast('Perfil docente guardado.');
  }

  function handleCreateCycle(e: React.FormEvent) {
    e.preventDefault();
    const yearNum = Number(newYear);
    if (!yearNum || yearNum < 2020 || yearNum > 2030) {
      toast('El año del ciclo debe estar entre 2020 y 2030.', 'error');
      return;
    }
    const existing = data.cycles.find((c) => c.year === yearNum);
    if (existing) {
      setActiveCycle(existing.id);
      toast(`El Ciclo Lectivo ${yearNum} ya existe y fue seleccionado.`, 'info');
      setCycleModalOpen(false);
      return;
    }
    createCycle({
      year: yearNum,
      name: newCycleName.trim() || `Ciclo Lectivo ${yearNum}`,
      cloneFromCycleId: cloneFromId || undefined,
      cloneStudents,
    });
    setCycleModalOpen(false);
  }

  function handleCloneToExisting(e: React.FormEvent) {
    e.preventDefault();
    if (!cloneSourceId || !cloneTargetId || cloneSourceId === cloneTargetId) {
      toast('Elegí un ciclo de origen y uno de destino distintos.', 'error');
      return;
    }
    const count = cloneCoursesToCycle({
      fromCycleId: cloneSourceId,
      toCycleId: cloneTargetId,
      cloneStudents: cloneIncludeStudents,
    });
    if (count === 0) {
      toast('El ciclo de origen no tiene cursos para copiar.', 'info');
      return;
    }
    setCloneModalOpen(false);
  }

  async function handleBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppDatabaseSnapshot;
      if (!parsed || !Array.isArray(parsed.cycles) || !Array.isArray(parsed.courses)) {
        toast('El archivo JSON no corresponde a un respaldo de AppDocente.', 'error');
        return;
      }
      setPendingBackup(parsed);
    } catch {
      toast('No se pudo leer el archivo JSON.', 'error');
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Configuración, Modos y Respaldos
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cambiá entre tu versión local personal y la nube compartida en Vercel, gestioná
            ciclos lectivos y backups.
          </p>
        </div>

        {/* Dual Architecture Mode Switcher */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Modo de almacenamiento (Arquitectura Dual)
              </h2>
              <p className="text-xs text-slate-500">
                Un mismo código base para tu versión local personal y la versión compartida en
                Vercel.
              </p>
            </div>
            <Badge variant={isOnline ? 'emerald' : 'amber'}>
              {isOnline
                ? syncState === 'saving'
                  ? 'Guardando...'
                  : 'Sincronizado'
                : 'Sin conexión (IndexedDB)'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Local Personal */}
            <div
              className={`rounded-2xl border p-4 space-y-2.5 ${
                mode === 'local'
                  ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <HardDrive className="h-4 w-4 text-teal-600" />
                  Local Personal
                </div>
                {mode === 'local' ? <Badge variant="teal">Activo</Badge> : null}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Datos 100% privados en tu equipo (IndexedDB + archivo local{' '}
                <code>data/appdocente-personal.json</code> con <code>npm run dev:local</code>).
                Sin login.
              </p>
              <Button
                size="sm"
                variant={mode === 'local' ? 'primary' : 'outline'}
                className="w-full"
                onClick={() => switchMode('local')}
              >
                {mode === 'local' ? 'Usando Local Personal' : 'Activar Local Personal'}
              </Button>
            </div>

            {/* Cloud Multi-Teacher (Vercel) */}
            <div
              className={`rounded-2xl border p-4 space-y-2.5 ${
                mode === 'cloud'
                  ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Cloud className="h-4 w-4 text-indigo-600" />
                  Nube Multi-Docente
                </div>
                {mode === 'cloud' ? <Badge variant="indigo">Activo</Badge> : null}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Para Vercel compartido: cuentas aisladas por docente y sincronización Laptop ↔
                Celular ({backendInfo.hasPostgres ? 'PostgreSQL activo' : 'Almacén servidor listo para PostgreSQL'}).
              </p>
              {authUser ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 truncate">
                    Sesión: {authUser.email}
                  </div>
                  <div className="flex gap-1.5">
                    {mode !== 'cloud' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => switchMode('cloud')}
                      >
                        Cambiar a Nube
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={logout}>
                      <LogOut className="h-3.5 w-3.5" /> Salir
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant={mode === 'cloud' ? 'primary' : 'outline'}
                  className="w-full"
                  onClick={() => switchMode('cloud')}
                >
                  Iniciar sesión / Crear cuenta
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Two columns: Profile + Cycles */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Teacher Profile */}
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Perfil docente (se muestra en informes PDF y plantillas)
            </h2>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Nombre y Apellido
                </label>
                <Input
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  placeholder="Tu nombre y apellido"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Correo electrónico
                </label>
                <Input
                  type="email"
                  value={profEmail}
                  onChange={(e) => setProfEmail(e.target.value)}
                  placeholder="tu.correo@institucion.edu"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Escuela predeterminada
                </label>
                <Input
                  value={profSchool}
                  onChange={(e) => setProfSchool(e.target.value)}
                  placeholder="Nombre de tu institución"
                />
              </div>
              <Button type="submit" size="sm">
                Guardar perfil
              </Button>
            </form>
          </Card>

          {/* Academic Cycles Management */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Ciclos Lectivos (hasta 2030) y Archivo Anual
                </h2>
                <p className="text-xs text-slate-500">
                  Cambiá de año escolar en 1 clic, archivá ciclos pasados o copiá tus cursos a
                  un nuevo ciclo.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const src = activeCycle?.id || data.cycles[0]?.id || '';
                    const nextTarget =
                      data.cycles.find((c) => c.id !== src && !c.archived)?.id || '';
                    setCloneSourceId(src);
                    setCloneTargetId(nextTarget);
                    setCloneIncludeStudents(false);
                    setCloneModalOpen(true);
                  }}
                >
                  <CopyPlus className="h-3.5 w-3.5" /> Copiar cursos
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setCloneFromId(activeCycle?.id || '');
                    setCycleModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Otro año
                </Button>
              </div>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {data.cycles.map((c) => {
                const count = data.courses.filter((co) => co.cycleId === c.id).length;
                const isCurrent = c.id === activeCycle?.id;
                return (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                      isCurrent
                        ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {c.name}
                        </span>
                        {isCurrent ? <Badge variant="teal">Seleccionado</Badge> : null}
                        {c.archived ? <Badge variant="amber">Archivado</Badge> : null}
                      </div>
                      <p className="text-xs text-slate-500">{count} cursos registrados</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isCurrent ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveCycle(c.id)}
                        >
                          Abrir
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toggleArchiveCycle(c.id)}
                        title={c.archived ? 'Reactivar ciclo' : 'Archivar solo lectura'}
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Backup & PWA */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Copias de seguridad (Backup JSON) y Datos
              </h2>
              <p className="text-xs text-slate-500">
                Exportá toda tu base de datos en un archivo JSON para resguardarla o migrarla
                entre tu PC local y Vercel.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={exportJsonBackup}>
                <Download className="h-4 w-4" /> Descargar backup (.json)
              </Button>
              <label className="inline-flex items-center gap-2 h-8 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer">
                <Upload className="h-3.5 w-3.5" /> Importar backup (.json)
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleBackupFile}
                  className="hidden"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="ghost"
                className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                onClick={() => {
                  if (
                    window.confirm(
                      '¿Vaciar todos los cursos, alumnos y registros de este espacio para empezar desde cero? (Te recomendamos descargar un backup JSON antes).'
                    )
                  ) {
                    resetToEmpty();
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Vaciar todos los datos
              </Button>
            </div>
          </Card>

          {/* PWA / Install Card */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                App Instalable (PWA) y Uso Offline
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              AppDocente funciona sin conexión dentro del aula gracias a IndexedDB y Service
              Worker. Podés instalarla como app en tu celular Android/iOS o en tu laptop.
            </p>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs space-y-1 text-slate-600 dark:text-slate-300">
              <div>
                • <strong>Chrome / Edge / Android:</strong> Menú → &ldquo;Instalar
                AppDocente&rdquo; o &ldquo;Agregar a pantalla de inicio&rdquo;.
              </div>
              <div>
                • <strong>iPhone / iPad (Safari):</strong> Compartir → &ldquo;Agregar a inicio&rdquo;.
              </div>
            </div>
            {installPrompt ? (
              <Button
                size="sm"
                onClick={async () => {
                  await installPrompt.prompt();
                  setInstallPrompt(null);
                }}
              >
                <Smartphone className="h-4 w-4" /> Instalar AppDocente ahora
              </Button>
            ) : null}
          </Card>
        </div>
      </div>

      {/* Create New Cycle Modal */}
      <Modal
        open={cycleModalOpen}
        onClose={() => setCycleModalOpen(false)}
        title="Abrir nuevo ciclo lectivo"
        description="Podés empezar vacío o clonar los cursos, horarios y reglas de un ciclo anterior."
      >
        <form onSubmit={handleCreateCycle} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Año
              </label>
              <Input
                type="number"
                required
                min={2020}
                max={2030}
                value={newYear}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  setNewYear(y);
                  setNewCycleName(`Ciclo Lectivo ${y}`);
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Nombre
              </label>
              <Input
                required
                value={newCycleName}
                onChange={(e) => setNewCycleName(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Clonar estructura de cursos desde:
            </label>
            <Select value={cloneFromId} onChange={(e) => setCloneFromId(e.target.value)}>
              <option value="">No clonar (empezar vacío)</option>
              {data.cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          {cloneFromId ? (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={cloneStudents}
                onChange={(e) => setCloneStudents(e.target.checked)}
                className="accent-teal-700"
              />
              Incluir también el listado de alumnos activos (sin notas ni asistencias viejas)
            </label>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCycleModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              <CopyPlus className="h-4 w-4" /> Crear ciclo lectivo
            </Button>
          </div>
        </form>
      </Modal>

      {/* Clone Courses to Existing Cycle Modal */}
      <Modal
        open={cloneModalOpen}
        onClose={() => setCloneModalOpen(false)}
        title="Copiar cursos hacia otro ciclo lectivo"
        description="Copia tus cursos, horarios, ponderaciones y reglas hacia un ciclo ya creado (por ejemplo, de 2026 a 2027)."
      >
        <form onSubmit={handleCloneToExisting} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Ciclo de origen
            </label>
            <Select
              value={cloneSourceId}
              onChange={(e) => setCloneSourceId(e.target.value)}
            >
              {data.cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({data.courses.filter((co) => co.cycleId === c.id).length} cursos)
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Ciclo de destino
            </label>
            <Select
              value={cloneTargetId}
              onChange={(e) => setCloneTargetId(e.target.value)}
            >
              <option value="">— Seleccioná el ciclo destino —</option>
              {data.cycles
                .filter((c) => c.id !== cloneSourceId && !c.archived)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={cloneIncludeStudents}
              onChange={(e) => setCloneIncludeStudents(e.target.checked)}
              className="accent-teal-700"
            />
            Copiar también la nómina de alumnos activos (sin notas ni asistencias previas)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCloneModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              <CopyPlus className="h-4 w-4" /> Copiar estructura
            </Button>
          </div>
        </form>
      </Modal>

      {/* Import JSON Confirmation Modal */}
      <Modal
        open={Boolean(pendingBackup)}
        onClose={() => setPendingBackup(null)}
        title="Restaurar respaldo JSON"
        description="Elegí si querés reemplazar todo tu espacio actual o combinar los registros."
      >
        {pendingBackup ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3.5 text-xs space-y-1">
              <div>
                <strong>Ciclos:</strong> {pendingBackup.cycles.length}
              </div>
              <div>
                <strong>Cursos:</strong> {pendingBackup.courses.length}
              </div>
              <div>
                <strong>Alumnos:</strong> {pendingBackup.students.length}
              </div>
              <div>
                <strong>Evaluaciones:</strong> {pendingBackup.evaluations.length} ·{' '}
                <strong>Asistencias:</strong> {pendingBackup.attendance.length}
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setPendingBackup(null)}>
                Cancelar
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  importJsonBackup(pendingBackup, 'merge');
                  setPendingBackup(null);
                }}
              >
                Combinar
              </Button>
              <Button
                onClick={() => {
                  importJsonBackup(pendingBackup, 'replace');
                  setPendingBackup(null);
                }}
              >
                Reemplazar todo
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}
