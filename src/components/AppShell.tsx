'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  HardDrive,
  Home,
  Menu,
  Moon,
  Settings,
  Sun,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { computeCourseAlerts } from '@/lib/calculations';
import { cn } from '@/lib/utils';
import { AuthGate } from './AuthGate';
import { Badge } from './ui/Primitives';

const NAV_ITEMS = [
  { href: '/', label: 'Hoy', icon: Home, mobilePrimary: true },
  { href: '/cursos', label: 'Cursos', icon: Users, mobilePrimary: true },
  { href: '/asistencia', label: 'Asistencia', icon: ClipboardCheck, mobilePrimary: true },
  { href: '/notas', label: 'Notas', icon: FileSpreadsheet, mobilePrimary: true },
  { href: '/alertas', label: 'Alertas', icon: AlertTriangle, mobilePrimary: false },
  { href: '/diario', label: 'Libro de Temas', icon: BookOpen, mobilePrimary: false },
  { href: '/calendario', label: 'Calendario', icon: CalendarDays, mobilePrimary: false },
  { href: '/herramientas', label: 'Aula y Rúbricas', icon: Wrench, mobilePrimary: false },
  { href: '/configuracion', label: 'Configuración', icon: Settings, mobilePrimary: false },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    ready,
    data,
    mode,
    authUser,
    needsCloudLogin,
    isOnline,
    syncState,
    privacyMode,
    theme,
    activeCycle,
    isReadOnly,
    cycleCourses,
    toasts,
    dismissToast,
    togglePrivacyMode,
    toggleTheme,
    setActiveCycle,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const totalAlerts = useMemo(() => {
    let count = 0;
    for (const course of cycleCourses) {
      count += computeCourseAlerts(
        course,
        data.students,
        data.evaluations,
        data.grades,
        data.attendance
      ).length;
    }
    return count;
  }, [cycleCourses, data.students, data.evaluations, data.grades, data.attendance]);

  if (!ready) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)]">
        <div className="h-11 w-11 rounded-2xl bg-teal-700 text-white flex items-center justify-center animate-pulse">
          <GraduationCap className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Cargando AppDocente...
        </p>
      </div>
    );
  }

  if (needsCloudLogin) {
    return <AuthGate />;
  }

  const modeBadge =
    mode === 'cloud' ? (
      <Badge variant="indigo" className="hidden sm:inline-flex">
        <Cloud className="h-3 w-3" /> {authUser?.name.split(' ')[0] || 'Nube'}
      </Badge>
    ) : (
      <Badge variant="teal" className="hidden sm:inline-flex">
        <HardDrive className="h-3 w-3" /> Local Personal
      </Badge>
    );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/95 z-30">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-100 dark:border-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
              AppDocente
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Nivel Secundario
            </div>
          </div>
        </div>

        {/* Cycle selector in sidebar */}
        <div className="px-4 pt-4 pb-2">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Ciclo Lectivo
          </label>
          <select
            value={activeCycle?.id || ''}
            onChange={(e) => setActiveCycle(e.target.value)}
            aria-label="Seleccionar ciclo lectivo"
            className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
          >
            {data.cycles.map((cycle) => (
              <option key={cycle.id} value={cycle.id}>
                {cycle.name} {cycle.archived ? '(Archivado)' : ''}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                )}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active
                        ? 'text-teal-700 dark:text-teal-300'
                        : 'text-slate-400 dark:text-slate-500'
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.href === '/alertas' && totalAlerts > 0 && !privacyMode ? (
                  <span className="rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                    {totalAlerts}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 truncate">
              {data.profile.name || 'Docente'}
            </span>
            {isOnline ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {syncState === 'saving' ? 'Guardando' : 'Al día'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                <CloudOff className="h-3.5 w-3.5" /> Offline
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Utility Header */}
        <header className="no-print sticky top-0 z-20 h-14 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" className="lg:hidden flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
                <GraduationCap className="h-4 w-4" />
              </div>
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                AppDocente
              </span>
            </Link>
            {modeBadge}
            {isReadOnly ? (
              <Badge variant="amber">
                <Archive className="h-3 w-3" /> Solo lectura ({activeCycle?.year})
              </Badge>
            ) : null}
            {!isOnline ? (
              <Badge variant="amber">
                <CloudOff className="h-3 w-3" /> Modo sin conexión
              </Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Mobile cycle selector */}
            <select
              value={activeCycle?.id || ''}
              onChange={(e) => setActiveCycle(e.target.value)}
              aria-label="Ciclo lectivo"
              className="lg:hidden h-8 max-w-[118px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {data.cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.year} {c.archived ? '🔒' : ''}
                </option>
              ))}
            </select>

            {/* Privacy / Projector Mode toggle */}
            <button
              type="button"
              onClick={togglePrivacyMode}
              title="Modo Privacidad para proyector (Ctrl+Shift+P)"
              className={cn(
                'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border',
                privacyMode
                  ? 'bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-950/70 dark:border-amber-700 dark:text-amber-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
              )}
            >
              {privacyMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {privacyMode ? 'Privacidad ON' : 'Proyector'}
              </span>
            </button>

            {/* Dark mode toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar tema claro u oscuro"
              title="Cambiar tema claro/oscuro"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Mobile more menu trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú completo"
              className="lg:hidden flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-6 pt-5 pb-24 lg:pb-10">
          {isReadOnly ? (
            <div className="no-print mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <span className="flex items-center gap-2 font-medium">
                <Archive className="h-4 w-4 shrink-0" />
                Estás viendo <strong>{activeCycle?.name}</strong> en modo solo lectura (ciclo
                archivado).
              </span>
              <Link
                href="/configuracion"
                className="font-semibold underline hover:text-amber-700 dark:hover:text-amber-100"
              >
                Administrar ciclos
              </Link>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.filter((n) => n.mobilePrimary).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                  active
                    ? 'text-teal-700 dark:text-teal-300'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 relative cursor-pointer"
          >
            <Menu className="h-5 w-5" />
            <span>Más</span>
            {totalAlerts > 0 && !privacyMode ? (
              <span className="absolute top-2 right-4 h-2 w-2 rounded-full bg-rose-500" />
            ) : null}
          </button>
        </div>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen ? (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex justify-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full p-5 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <GraduationCap className="h-5 w-5 text-teal-600" />
                Menú Docente
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              <div className="px-1 pb-3 mb-2 border-b border-slate-100 dark:border-slate-800">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Ciclo Lectivo
                </label>
                <select
                  value={activeCycle?.id || ''}
                  onChange={(e) => setActiveCycle(e.target.value)}
                  className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  {data.cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.archived ? '(Archivado)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center justify-between rounded-xl px-3 py-3 text-sm font-medium',
                      active
                        ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.href === '/alertas' && totalAlerts > 0 && !privacyMode ? (
                      <Badge variant="rose">{totalAlerts}</Badge>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast Stack */}
      <div className="no-print fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            className={cn(
              'rounded-xl px-4 py-2.5 text-xs font-medium shadow-lg border cursor-pointer backdrop-blur-md transition',
              t.variant === 'error'
                ? 'bg-rose-600 text-white border-rose-500'
                : t.variant === 'info'
                  ? 'bg-slate-900 text-white border-slate-700 dark:bg-slate-800'
                  : 'bg-teal-700 text-white border-teal-600'
            )}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
