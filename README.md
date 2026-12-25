# AppDocente — Gestión Académica para Nivel Secundario

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PWA Offline-First](https://img.shields.io/badge/PWA-Offline--First-0f766e)](#pwa-y-modo-offline)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel)](https://app-docente-eight.vercel.app)

Aplicación web responsiva e instalable (**PWA**) diseñada para el trabajo cotidiano de docentes de **nivel secundario**, pensada para usarse con la misma comodidad en **laptop** (planillas, carga masiva, informes PDF/Excel) y **celular** (toma de lista rápida en el aula, carga de notas al paso, libro de temas).

> **Versión en línea:** [https://app-docente-eight.vercel.app](https://app-docente-eight.vercel.app)

---

## Arquitectura Dual (Local Personal + Vercel Compartido)

El proyecto funciona bajo dos modalidades sobre un mismo código base mediante una capa de almacenamiento desacoplada (`StorageAdapter`):

1. **Versión Local Personal (`npm run dev:local`):** Sin login obligatorio. Persiste tus datos de forma 100% privada en tu computadora (`./data/appdocente-personal.json`) y en **IndexedDB** para uso sin conexión, con copias de seguridad en JSON en un clic.
2. **Versión Compartida en Vercel (`NEXT_PUBLIC_APP_MODE=local | cloud`):**
   - En modo `local` (predeterminado en producción sin base de datos): cada docente que ingresa guarda sus datos de manera privada y persistente en su propio navegador/celular (IndexedDB offline-first).
   - En modo `cloud` (conectando PostgreSQL vía `DATABASE_URL`): cuentas aisladas por docente con sincronización automática entre laptop y celular.

---

## Funcionalidades principales

| Módulo | Qué incluye |
| :--- | :--- |
| **Dashboard ("Hoy")** | Clases del día según horarios cargados, KPIs del ciclo, alertas prioritarias y accesos rápidos a lista, notas y libro de temas. |
| **Cursos y Ciclos Lectivos** | Escuelas, año/división, materia, turno, horarios, períodos (trimestres/cuatrimestres/bimestres), archivo anual solo lectura y clonación de estructura para nuevos ciclos. |
| **Alumnos e Importación Masiva** | Alta/baja lógica (activo, pase, egresado), buscador rápido e **importación desde Excel (`.xlsx`) y CSV** con plantilla descargable y mapeo de columnas. |
| **Asistencia Ágil + QR** | Toma de lista en 1 clic (*"Marcar todos presentes"*), estados **Presente / Ausente / Tardanza / Justificado** con motivo, regla configurable de tardanzas, cálculo automático de **porcentaje de asistencia** y **pase de lista por QR** (`/checkin/[token]`). |
| **Notas, Promedios y Rúbricas** | Planilla editable en laptop y vista en tarjetas en celular; escalas `1–10`, `1–100`, `TEA/TEP/TED` y `Logro`; **promedios ponderados**, **control de entregas**, **recuperatorios vinculados** y calificación automática con **rúbricas**. |
| **Legajo Individual + PDF** | Gráficos de evolución de notas y asistencia, bitácora pedagógica etiquetada (con notas confidenciales ocultables) y descarga de **Informe Pedagógico en PDF**. |
| **Alertas Tempranas y Mensajes** | Detección automática de promedio bajo, asistencia crítica, rachas de 3+ inasistencias seguidas y entregas pendientes; **plantillas de comunicación** listas para copiar o abrir en **WhatsApp**. |
| **Libro de Temas y Calendario** | Diario de clase vinculado por fecha con la asistencia + calendario mensual y semanal con evaluaciones sincronizadas automáticamente. |
| **Herramientas de Aula** | **Generador de grupos** (aleatorios o equilibrados por rendimiento), **sorteo de participación** sin repeticiones y **mapa de asientos** editable por curso. |
| **Privacidad, Tema Oscuro y Backups** | **Modo Privacidad (Proyector)** con atajo `Ctrl+Shift+P`, **Modo Oscuro**, exportación a **Excel (`.xlsx`) / CSV** y respaldo/restauración completa en **JSON**. |

---

## Inicio rápido

### Requisitos
- Node.js 22+ (recomendado Node 26 LTS)
- npm 10+

### 1. Ejecutar tu versión local personal
```bash
git clone https://github.com/TorresFrancoGit/AppDocente.git
cd AppDocente
npm install
npm run dev:local
```
Abrí [http://localhost:3000](http://localhost:3000). Tus datos se guardan automáticamente en IndexedDB y en `./data/appdocente-personal.json` (excluido de Git).

### 2. Desplegar en Vercel
1. Importá este repositorio en Vercel.
2. Variables de entorno (ver [.env.example](./.env.example)):
   - `NEXT_PUBLIC_APP_MODE`: `local` (persistencia por dispositivo en IndexedDB sin DB) o `cloud` (cuentas con sincronización entre dispositivos).
   - `AUTH_SECRET`: clave aleatoria larga para firmar sesiones en modo `cloud`.
   - `DATABASE_URL` *(opcional, requerido para modo `cloud` persistente)*: conexión PostgreSQL (por ejemplo Neon o Supabase; el esquema se inicializa automáticamente y también está disponible en [supabase/schema.sql](./supabase/schema.sql)).

---

## Scripts disponibles

```bash
npm run dev:local   # Inicia la versión local personal
npm run dev:cloud   # Inicia en modo multi-docente local
npm run build       # Compila para producción (Vercel)
npm run typecheck   # Verificación estricta de TypeScript
npm run lint        # Análisis de código con ESLint
npm run test        # Pruebas unitarias del motor de cálculos académicos
npm run test:e2e    # Verificación end-to-end del servidor de producción y APIs
```

---

## PWA y Modo Offline

AppDocente incluye manifiesto web (`public/manifest.webmanifest`) y Service Worker (`public/sw.js`). Podés instalarla como aplicación en Android, iOS, Windows o macOS y seguir cargando asistencia, notas y observaciones incluso sin conexión a internet dentro de la escuela.

---

## Roadmap

Consultá el detalle de todas las fases y arquitectura en [ROADMAP.md](./ROADMAP.md).
