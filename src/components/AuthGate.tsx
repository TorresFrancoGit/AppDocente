'use client';

import React, { useState } from 'react';
import { GraduationCap, HardDrive, LogIn, UserPlus } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Button, Card, Input } from '@/components/ui/Primitives';

export function AuthGate() {
  const { login, register, switchMode, backendInfo } = useApp();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const result =
      tab === 'login'
        ? await login(email, password)
        : await register(name, email, password);
    setLoading(false);
    if (!result.ok) {
      setError(result.error || 'Error de autenticación');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-teal-50/70 via-slate-50 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/20">
            <GraduationCap className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            AppDocente
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Gestión académica para secundaria · Laptop y Celular
          </p>
        </div>

        <Card className="p-6">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-5">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                tab === 'login'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" /> Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                tab === 'register'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" /> Crear cuenta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'register' ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Nombre y Apellido
                </label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Prof. Laura Gómez"
                />
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Correo electrónico
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="docente@escuela.edu.ar"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Contraseña
              </label>
              <Input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
              />
            </div>

            {error ? (
              <p className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading
                ? 'Procesando...'
                : tab === 'login'
                  ? 'Entrar a mi espacio docente'
                  : 'Crear cuenta docente gratuita'}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              o elegí otro modo
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <Button
            variant="outline"
            onClick={() => switchMode('local')}
            className="w-full text-xs"
          >
            <HardDrive className="h-3.5 w-3.5 text-teal-600" />
            Usar Modo Local Personal
          </Button>
        </Card>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          {backendInfo.hasPostgres
            ? 'Sincronización segura con PostgreSQL activa · Aislamiento por docente.'
            : 'Cada docente accede solo a sus cursos y alumnos · Offline-first en tu dispositivo.'}
        </p>
      </div>
    </div>
  );
}
