# AppDocente — Gestión Académica para Nivel Secundario

Aplicación web responsiva e instalable (**PWA / Offline-First**) para docentes de nivel secundario, pensada para usarse en **laptop** y **celular**, con **arquitectura dual**:

1. **Versión Local Personal (`npm run dev:local`)**: Sin pantalla de login obligatoria. Guarda tus datos de forma 100% privada en tu equipo (`./data/appdocente-personal.json` + IndexedDB offline en el navegador) y permite respaldos en JSON en un clic.
2. **Versión Compartida en Vercel (`NEXT_PUBLIC_APP_MODE=cloud`)**: Multi-docente con cuentas aisladas por usuario, sincronización Laptop ↔ Celular y base PostgreSQL opcional (`DATABASE_URL` con Neon/Supabase).

---

## Funcionalidades implementadas (Fases 0 a 6)

- **Cursos y Ciclos Lectivos:** Escuelas, año/división, materia, turno, horarios, períodos (trimestres/cuatrimestres/bimestres), archivo anual solo lectura y clonación de estructura para nuevos ciclos.
- **Alumnos e Importación Masiva:** ABM completo, búsqueda rápida, estados (activo/pase/egresado) e importación masiva desde **Excel (`.xlsx`) y CSV** con plantilla descargable y mapeo de columnas.
- **Asistencia Ágil + QR:** Toma de lista en 1 clic (*"Todos presentes"*), estados (Presente, Ausente, Tardanza con regla configurable de equivalencia y Ausente justificado), cálculo automático de **porcentaje de asistencia**, alertas por racha y **pase de lista por código QR** (`/checkin/[token]`).
- **Calificaciones y Promedios:** Planilla tipo Excel en laptop y tarjetas rápidas en celular, escalas configurables (`1–10`, `1–100`, `TEA/TEP/TED`, `Destacado/Logrado/En proceso/Inicial`), **promedios ponderados**, **control de entregas** y **recuperatorios vinculados** (reemplaza si mejora, reemplaza siempre o promedia).
- **Legajo Individual del Alumno (`/alumnos/[id]`):** Gráficos de evolución de notas y asistencia, bitácora pedagógica etiquetada (con notas confidenciales ocultables) y descarga de **Informe Pedagógico en PDF**.
- **Alertas Tempranas y Comunicación:** Detección automática de riesgo académico, baja asistencia, rachas de 3+ faltas seguidas y entregas pendientes, con **plantillas de mensajes** listas para copiar o enviar por **WhatsApp**.
- **Libro de Temas y Calendario:** Diario de clase por fecha integrado con asistencia + calendario mensual y semanal con evaluaciones sincronizadas.
- **Herramientas de Aula y Rúbricas:** Generador de grupos (aleatorios o equilibrados por rendimiento), sorteo de participación sin repeticiones, mapa de asientos editable y **rúbricas** con cálculo automático de calificación.
- **Privacidad, Tema Oscuro, PWA y Backups:** **Modo Privacidad (Proyector)** con atajo `Ctrl+Shift+P`, modo claro/oscuro, PWA instalable offline y exportación/importación completa en JSON y Excel/CSV.

---

## Uso rápido

### 1. Tu versión local personal
```bash
npm install
npm run dev:local
```
Abrí `http://localhost:3000`. Tus datos personales se guardan automáticamente en IndexedDB y en `./data/appdocente-personal.json` (excluido de Git en `.gitignore`).

### 2. Despliegue compartido en Vercel
1. Subí el repositorio a GitHub e importalo en Vercel (o ejecutá `vercel`).
2. Configurá las variables de entorno en Vercel:
   - `NEXT_PUBLIC_APP_MODE=cloud`
   - `AUTH_SECRET=<cadena-aleatoria-segura>`
   - `DATABASE_URL=<tu-postgres-neon-o-supabase>` *(podés aprovisionarla en 1 clic con `vercel integration add neon`; las tablas se crean automáticamente al iniciar, o podés aplicar [supabase/schema.sql](./supabase/schema.sql))*.

---

## Scripts disponibles

- `npm run dev:local` — Inicia tu versión personal local.
- `npm run dev:cloud` — Prueba el modo multi-docente en local.
- `npm run build` — Genera el build de producción para Vercel.
- `npm run typecheck` — Verifica tipos con TypeScript (`tsc --noEmit`).
