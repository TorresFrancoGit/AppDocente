-- AppDocente — Esquema PostgreSQL para despliegue en Vercel (Neon / Supabase)
-- Nota: Si utilizás Neon con DATABASE_URL, las tablas se crean automáticamente al iniciar.
-- Si utilizás Supabase con Auth nativo, las políticas RLS debajo aíslan cada docente.

CREATE TABLE IF NOT EXISTS appdocente_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appdocente_workspaces (
  user_id TEXT PRIMARY KEY REFERENCES appdocente_users(id) ON DELETE CASCADE,
  snapshot JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appdocente_qr_sessions (
  token TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_qr_expires_at ON appdocente_qr_sessions (expires_at);

-- Políticas Row Level Security (opcionales si conectás Supabase Auth directamente)
ALTER TABLE appdocente_workspaces ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Docente solo accede a su propio workspace" ON appdocente_workspaces;
CREATE POLICY "Docente solo accede a su propio workspace"
  ON appdocente_workspaces
  FOR ALL
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);
