# Roadmap — AppDocente (Nivel Secundario)

Aplicación web responsiva y PWA pensada para el trabajo diario de docentes de **nivel secundario**, diseñada para usarse con igual comodidad en **laptop** (planillas, carga masiva, informes) y **celular** (toma de asistencia rápida en el aula, notas al paso, libro de temas).

---

## 1. Visión y Arquitectura Dual (Local Personal + Vercel Compartido)

Uno de los pilares del proyecto es permitir **dos modos de uso sobre el mismo código base**:

1. **Versión Local Personal:** Pensada para correr en tu propia máquina (o en red local), sin depender de servicios externos obligatorios, con datos 100% privados en tu dispositivo y copias de seguridad en un clic.
2. **Versión Compartida en Vercel:** Desplegada en producción para que otros docentes puedan usarla desde su celular y computadora con sincronización entre dispositivos y datos aislados por usuario.

### Estrategia técnica recomendada
- **Capa de almacenamiento desacoplada (`StorageAdapter` / Repositorios):** Toda la interfaz y las reglas de negocio consumen una misma interfaz de datos, intercambiable por variable de entorno (`NEXT_PUBLIC_APP_MODE=local | cloud`):
  - **Modo `local`:** Persistencia local (IndexedDB en navegador y/o SQLite local vía API local) sin pantalla de login obligatoria.
  - **Modo `cloud` (Vercel):** Autenticación por docente + PostgreSQL (ej. Supabase con *Row Level Security* para garantizar que cada docente acceda únicamente a sus datos) + caché local para uso offline en el aula.

### Stack tecnológico sugerido
| Capa | Tecnología recomendada | Motivo |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router) + TypeScript | Integración nativa con Vercel, rápido y mantenible. |
| **UI & Diseño** | Tailwind CSS + shadcn/ui + Lucide Icons | Interfaz limpia, adaptable a celular y escritorio (*mobile-first*). |
| **PWA & Offline** | Serwist / Web Manifest + IndexedDB (Dexie.js) | Instalable en el celular y funcional sin Wi-Fi en la escuela. |
| **Base de Datos** | SQLite / IndexedDB (Local) · Supabase PostgreSQL (Vercel) | Cero fricción en local y escalable/seguro en la nube. |
| **Reportes y Gráficos** | Recharts · SheetJS (Excel/CSV) · jsPDF / Print CSS | Evolución visual, carga masiva y boletines descargables. |

---

## 2. Modelo de Datos Inicial

```mermaid
erDiagram
    DOCENTE ||--o{ CICLO_LECTIVO : gestiona
    CICLO_LECTIVO ||--o{ CURSO : contiene
    CURSO ||--o{ PERIODO : divide_en
    CURSO ||--o{ ALUMNO : inscribe
    CURSO ||--o{ EVALUACION : define
    CURSO ||--o{ CLASE_REGISTRO : documenta
    ALUMNO ||--o{ CALIFICACION : obtiene
    EVALUACION ||--o{ CALIFICACION : agrupa
    ALUMNO ||--o{ ASISTENCIA : registra
    CLASE_REGISTRO ||--o{ ASISTENCIA : corresponde_a
    ALUMNO ||--o{ OBSERVACION : tiene
```

---

## 3. Fases del Proyecto

### Fase 0 — Base Técnica y Diseño UX
*Objetivo: Dejar el proyecto listo para escalar en ambos modos (local y Vercel) con una experiencia pensada para el aula.*

- [x] Inicializar repositorio con Next.js, TypeScript, Tailwind CSS y configuración de linting/formateo.
- [x] Definir el sistema de diseño *mobile-first*:
  - Navegación inferior (*bottom bar*) en celular para operar con una sola mano.
  - Barra lateral (*sidebar*) y vistas tipo planilla en laptop.
- [x] Diseñar e implementar los tipos de dominio y la capa de repositorios (`StorageAdapter`) con proveedor local funcional desde el día 1.
- [x] Crear un set de datos de demostración (cursos y alumnos ficticios) para pruebas rápidas.

---

### Fase 1 — MVP Funcional (Núcleo Docente)
*Objetivo: Cubrir el uso real diario en secundaria: cursos, alumnos, asistencia y notas con promedios.*

- [x] **Gestión de Ciclos Lectivos y Cursos:**
  - Crear/editar cursos con: Escuela/Institución, Año y División (ej. `3° B`), Materia, Turno, días/horarios de cursada.
  - Configurar reglas por curso: nota mínima de aprobación, escala de calificación y porcentaje mínimo de asistencia (ej. 75% u 80%).
- [x] **Gestión de Alumnos:**
  - Alta, baja lógica (activo / pase / egresado) y edición de alumnos por curso.
  - Buscador rápido y ordenamiento alfabético por apellido.
  - **Importación masiva desde Excel / CSV** con plantilla descargable y vista previa antes de confirmar.
- [x] **Registro de Asistencia Ágil:**
  - Toma de lista en 1 clic: botón **"Todos presentes"** para luego marcar solo excepciones.
  - Estados: **Presente**, **Ausente**, **Tardanza** (con equivalencia configurable, ej. 2 o 3 tardanzas = 1 falta) y **Ausente justificado** (con nota/motivo).
  - Cálculo automático del **porcentaje de asistencia** (por período y acumulado anual).
- [x] **Notas y Promedios:**
  - División por períodos (trimestres, cuatrimestres o bimestres).
  - Creación de evaluaciones (examen escrito, oral, trabajo práctico, concepto).
  - Escalas configurables: numérica (1–10 / 1–100) o conceptual (ej. TEA / TEP / TED, Logrado / En proceso).
  - Carga rápida: vista tipo planilla editable en laptop y tarjetas ágiles en celular.
  - Cálculo automático de **promedio por período** y **promedio final**.
- [x] **Panel Principal (Dashboard):**
  - Vista de "Cursos de hoy" según el horario cargado.
  - Accesos directos a tomar lista o cargar notas con 1 toque.

---

### Fase 2 — Evaluación Avanzada y Seguimiento Académico
*Objetivo: Pasar de una planilla digital a una herramienta real de seguimiento pedagógico.*

- [x] **Ponderación de calificaciones:**
  - Configurar pesos por categoría de evaluación (ej. Exámenes 50%, Trabajos Prácticos 30%, Participación 20%).
- [x] **Control de entregas y recuperatorios:**
  - Estados de seguimiento para trabajos prácticos: *Entregado*, *Entregado tarde*, *Pendiente*, *A rehacer*.
  - Vinculación de recuperatorios e instancias de intensificación a evaluaciones previas (eligiendo si reemplaza la nota o promedia).
- [x] **Ficha Individual del Alumno (Legajo):**
  - **Bitácora pedagógica:** registro cronológico de observaciones cualitativas con etiquetas (*Avance*, *Dificultad*, *Adaptación curricular*, *Conducta*, *Reunión con familia*).
  - **Gráficos de evolución:** tendencia de calificaciones y porcentaje de asistencia a lo largo del ciclo lectivo.
- [x] **Alertas Tempranas Automáticas:**
  - Indicadores visuales para alumnos en riesgo académico (promedio debajo del mínimo).
  - Alertas de asistencia crítica (debajo del % mínimo o rachas de 3+ inasistencias seguidas).

---

### Fase 3 — Organización Diaria del Aula
*Objetivo: Centralizar la planificación cotidiana sin necesidad de cuadernos o apps separadas.*

- [x] **Libro de temas / Diario de clase:**
  - Asociado a cada fecha de clase del curso: temas dictados, actividades realizadas, tareas asignadas y recordatorios para el próximo encuentro.
- [x] **Calendario docente por curso:**
  - Fechas de exámenes, entregas de trabajos, actos escolares, jornadas y feriados.
  - Vista semanal/mensual con filtro por curso o escuela.
- [x] **Herramientas prácticas de aula:**
  - **Generador de grupos:** armado aleatorio, por tamaño de grupo o equilibrado según rendimiento.
  - **Sorteo de participación:** elige alumnos al azar sin repetir hasta completar la lista.
  - **Mapa de asientos:** distribución visual del aula editable por curso.

---

### Fase 4 — Reportes, Respaldos y Modo Offline (PWA)
*Objetivo: Garantizar disponibilidad sin internet y salidas listas para directivos y familias.*

- [x] **Exportación de Planillas:**
  - Descarga de planillas de notas y asistencia en **Excel (`.xlsx`)** y **CSV**.
- [x] **Informes Individuales en PDF:**
  - Generación de boletín/informe pedagógico por alumno (notas, promedio, % de asistencia y observaciones seleccionadas) listo para imprimir o enviar.
- [x] **PWA Completa y Modo Offline:**
  - Configuración instalable en Android, iOS y escritorio.
  - Operación 100% funcional sin conexión dentro de la escuela, con sincronización automática al recuperar señal (en modo nube).
- [x] **Backup y Portabilidad:**
  - Exportar e importar respaldo completo en formato **JSON** (fundamental para la versión local personal y para migrar datos entre dispositivos).

---

### Fase 5 — Despliegue en Vercel y Experiencia Multi-Docente
*Objetivo: Publicar la app para otros docentes manteniendo limpia e independiente tu versión local.*

- [x] **Autenticación y Seguridad (Modo Nube):**
  - Inicio de sesión con aislamiento estricto por docente + esquema PostgreSQL con políticas *Row Level Security (RLS)* listo en `supabase/schema.sql`.
  - Sincronización transparente entre laptop y celular bajo una misma cuenta (`/api/cloud-sync`).
- [x] **Modo Demo Público:**
  - Permitir que cualquier docente que entre al link de Vercel pruebe la app con datos de ejemplo antes de crearse una cuenta.
- [x] **Despliegue y Flujo Dual Documentado:**
  - Listo para despliegue continuo en **Vercel** (`NEXT_PUBLIC_APP_MODE=cloud` + `DATABASE_URL`). *(Pendiente: conectar tu cuenta de Vercel / DB para publicar en línea).*
  - Guía y scripts simples para levantar tu **versión local personal** (`npm run dev:local` con persistencia en `./data/appdocente-personal.json` e IndexedDB).
- [x] **Cierre y Apertura de Ciclo Lectivo:**
  - Archivar cursos de años anteriores (en modo solo lectura) y clonar estructura de cursos/reglas para iniciar un nuevo año escolar.

---

### Fase 6 — Mejoras Post-Lanzamiento (Backlog Opcional)
*Objetivo: Funciones de alto valor agregado una vez consolidado el uso diario.*

- [x] **Rúbricas de evaluación:** creación de matrices de criterios que calculan la calificación automáticamente.
- [x] **Modo Privacidad (Proyector):** botón rápido (`Ctrl+Shift+P`) que difumina u oculta notas y observaciones sensibles cuando compartís pantalla o proyectás en el aula.
- [x] **Modo Oscuro:** pensado para corregir de noche o proyectar en clase.
- [x] **Toma de asistencia con QR:** opción para cursos numerosos donde los alumnos escanean un código temporal (`/checkin/[token]`).
- [x] **Plantillas de comunicación:** textos rápidos prearmados para enviar avisos a preceptores o familias (copiar/pegar o compartir por WhatsApp).

---

## 4. Criterios Transversales de Calidad

- **Velocidad en el aula:** Tomar lista o cargar una observación debe tomar menos de 30 segundos desde el celular.
- **Privacidad de menores:** Buenas prácticas de resguardo de datos (acceso autenticado en nube, cero exposición pública de listados y opción de uso 100% local).
- **Cero pérdida de datos:** Guardado automático (*autosave*), confirmación en acciones destructivas y backups simples.

---

## 5. Próximo Paso Sugerido

1. Revisar este roadmap y confirmar si querés sumar, quitar o cambiar prioridades (por ejemplo, si preferís **escala numérica 1–10**, **conceptual TEA/TEP/TED**, o ambas desde la Fase 1).
2. Confirmar el enfoque de la **versión local personal** (100% en el navegador con IndexedDB + backup JSON, o corriendo localmente con Node + SQLite).
3. Iniciar la **Fase 0 y Fase 1** creando la estructura base del proyecto en este repositorio.
