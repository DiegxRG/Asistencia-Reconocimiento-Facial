# Turnos de ingreso, sesiones mañana/tarde y reporte diario

Actualizado: 18 de diciembre de 2026.

Estado: documento de análisis y propuesta. No implementado. No se modificó código.

Alcance: colegio único, sede única, ingreso por portón, cámaras como fuente de observación. No cubre asistencia clase por clase ni salidas.

## 1. Pregunta original y respuestas del usuario

La conversación partió de un riesgo concreto: si existe un mismo grado con grupos en mañana y tarde, ¿puede el sistema confundir el turno, esperar a otro turno o registrar dos ingresos para una misma persona?

Respuestas dadas por el usuario:

1. Los grupos son distintos. Un alumno no tiene doble horario; pertenece a un solo grupo y a una sola sesión.
2. El reporte debe ser diario, con separación mañana/tarde.
3. La cámara solo detecta entrada, no salida.
4. Quedó pendiente definir quién cierra una sesión y hasta cuándo se admite corrección; este documento explica la decisión requerida y propone una regla.
5. No se debe usar una cámara que detecta caras como prueba de cruce sin verificación del acceso físico.

Con esas respuestas, el caso “Diego en los dos horarios” desaparece como escenario válido: Diego pertenece a un grupo, y ese grupo tiene una sola sesión. Si aparece una detección en la otra sesión, el sistema debe tratarla como evento fuera de su sesión, no como una segunda asistencia.

## 2. Hallazgos en el código actual

### 2.1 Operación real: Ingreso de hoy y PostgreSQL

El piloto real no modela turnos.

| Hallazgo | Evidencia en código | Consecuencia |
|---|---|---|
| Una jornada por fecha | `backend/app/pilot_journey.py:30-40` | No hay mañana/tarde como registros independientes. |
| Una hora de ingreso y una tolerancia por configuración semanal | `backend/app/pilot_schedule.py:25-30`, `backend/app/pilot_models.py:74-84` | No se pueden configurar dos ventanas para la misma fecha. |
| Una excepción por fecha | `backend/app/pilot_models.py:87-99` | Cierre o horario especial aplica al día completo. |
| Sección como texto simple | `backend/app/pilot_models.py:10-16` | La sección no lleva turno, vigencia relacional ni horario propio. |
| Un alumno por código en el padrón | `backend/app/pilot_roster.py:108-115` | El CSV rechaza código repetido en el mismo archivo. |
| Una marca por alumno y fecha | `backend/app/pilot_models.py:30`, `backend/app/pilot_ingress.py:248-253` | Ya existe una marca, segundo intento la conserva. |
| Segundo intento manual sin cambios | `backend/app/pilot_ingress.py:254-260` | Responde `created=false` y devuelve la marca original. |

La hora de puntualidad real es `entry_time + tolerance_minutes` (`backend/app/pilot_journey.py:21-22`). La detección automática usa `detected_at` de Protect, exige que sea del día en Lima, posterior a la activación, con antigüedad máxima de dos minutos, perfil vinculado, matrícula vigente y jornada abierta (`backend/app/pilot_automatic.py:14-18`). La clasificación compara esa hora con el límite indicado (`backend/app/pilot_automatic.py:31-37`).

El registro manual usa la hora escrita por el operador. Solo comprueba que no sea futura, que exista matrícula vigente y que la fecha tenga jornada abierta (`backend/app/pilot_ingress.py:208-218`). No valida una ventana de apertura y cierre. Por eso una hora tardía se guarda como tardanza, no se rechaza por estar fuera de ventana.

La regla con ventana completa `opens / punctual / closes` existe en el dominio general (`backend/app/domain.py:18-33`), pero pertenece al simulador anterior (`backend/app/services.py:63-74`). No gobierna el ingreso real del piloto.

### 2.2 Prototipo local: Asistencia y Horarios

El prototipo de `localStorage` sí permite horarios por sección. Tiene plantillas, asignaciones con vigencia y excepciones (`frontend/src/features/schedules/domain/scheduling.ts:10-109`). `scheduleFor` resuelve horario por sección y fecha (`frontend/src/features/schedules/domain/scheduling.ts:96`).

Pero tampoco resuelve turnos por alumno:

- Solo admite una matrícula por alumno y año (`frontend/src/features/organization/domain/academic.ts:60-61`).
- `resolveEnrollment` exige exactamente una matrícula y una ubicación vigente (`frontend/src/features/attendance/domain/ingress.ts:14-24`).
- Valida ventana con apertura incluida y cierre excluido (`frontend/src/features/attendance/domain/ingress.ts:41-43`).
- Busca marca por matrícula y fecha, sin turno (`frontend/src/features/attendance/domain/ingress.ts:44-46`).
- Si llega otra observación, la agrega a la misma marca (`frontend/src/features/attendance/domain/ingress.ts:49-63`).
- Si una observación anterior llega después, reemplaza la primera hora y deja auditoría (`frontend/src/features/attendance/domain/ingress.ts:51-62`).
- Una marca manual bloquea la automática posterior (`frontend/src/features/attendance/domain/ingress.ts:48`).

Se podrían crear dos secciones con nombres “5.º C Mañana” y “5.º C Tarde” porque `addSection` solo exige nombre distinto dentro del mismo grado y año (`frontend/src/features/organization/domain/academic.ts:24-38`). Eso no convierte los turnos en un modelo: solo disfraza el turno como sección. Un alumno sigue teniendo una sola ubicación vigente.

### 2.3 Trazabilidad disponible hoy

La marca real conserva hora de ingreso, hora de registro, puntualidad, origen, operador, comprobación y detección de Protect asociada (`backend/app/pilot_ingress.py:57-62`). El detalle de pantalla muestra esos campos (`frontend/src/features/attendance/pages/PilotIngressPage.tsx:186-196`).

El prototipo local conserva más detalle: observaciones, recepciones, `eventIds`, motivo, auditoría de creación, conciliación, anulación y cierre de revisión (`frontend/src/features/attendance/components/MarkTrace.tsx:25-56`).

El adaptador de vista real genera un horario sintético `00:00–23:59` para que el módulo genérico pueda mostrar una marca (`frontend/src/app/providers/projectSchool.ts:20-21`). Ese horario no es una ventana real y no debe interpretarse como turno.

### 2.4 Conclusión del análisis

Hoy no hay confusión entre turnos porque no existen turnos. Todo se trata como una jornada diaria única. Si se necesita mañana/tarde con reglas distintas, el cambio es de modelo de datos y de reglas, no un ajuste de hora ni un filtro de pantalla.

## 3. Decisión de modelado

No usar “cierre de caja doble”. No hay dinero ni operación contable.

No usar “salón duplicado” para representar turno. El salón o sección responde dónde y con qué grupo; el turno responde cuándo.

Modelo propuesto:

- **Sección o grupo:** `5.º C`, con identidad estable.
- **Sesión de asistencia:** `5.º C · Mañana` o `5.º C · Tarde`, con fecha, apertura, límite puntual, cierre y estado.
- **Asignación sección-sesión:** relación con vigencia. Una sección puede tener una o más sesiones por fecha; cada alumno solo hereda la sesión de su grupo vigente.
- **Expectativa del alumno:** la sesión que el alumno debe cursar en esa fecha. No se inventa por hora; viene del grupo/matrícula.
- **Marca:** decisión de ingreso para `alumno + fecha + sesión`.
- **Evento:** detección o recepción cruda. Puede terminar en marca, revisión o descarte, pero siempre conserva su hora y origen.

La clave de unicidad propuesta es:

```text
unique(student, school_date, attendance_session)
```

Esto sustituye la clave actual `alumno + fecha`.

## 4. Reglas propuestas de asignación

1. Resolver identidad desde el perfil de Protect o desde verificación manual.
2. Resolver matrícula vigente y grupo vigente en la fecha local de Lima.
3. Resolver la sesión asignada a ese grupo para esa fecha.
4. Comparar hora del evento con la ventana de esa sesión.
5. Dentro de ventana, con ingreso verificado: crear marca para esa sesión.
6. Fuera de ventana: crear observación en revisión. No asignar automáticamente a la otra sesión.
7. Identidad no resuelta: aviso abierto. La hora puede orientar al operador, pero no crea marca.
8. Ventanas solapadas para el mismo alumno: configuración inválida o revisión obligatoria. No elegir turno por “el más cercano”.
9. Cámara solo entrada: una detección es candidata a ingreso; no prueba salida, reingreso ni asistencia a clase.

## 5. Escenarios

| Escenario | Comportamiento propuesto |
|---|---|
| `5.º C Mañana` y `5.º C Tarde`, alumnos distintos | Dos sesiones, dos grupos, reglas independientes. No se mezclan. |
| Diego pertenece a `5.º C Mañana` | Solo puede generar marca en la sesión mañana. |
| Detección de Diego a las 08:02 | Marca en mañana si identidad e ingreso están verificados. |
| Detección de Diego a las 14:05 | Evento fuera de su sesión; revisión, no marca de tarde. |
| Segunda detección de Diego a las 08:20 | No crea segunda marca; se asocia como observación a la misma sesión o queda en revisión según regla de ventana. |
| Ausencia de detección | “Sin marca” en la sesión esperada. No ausencia automática. |
| Grupo de tarde consultado en columna mañana | `No aplica`, no `Sin marca`. |
| Feriado o suspensión | Sesión cerrada por calendario; sin marca automática. |
| Horario especial | Sesión con ventana propia, vigente solo esa fecha. |
| Evento anterior llega después | Reconciliar primera llegada dentro de la misma sesión, conservando auditoría. |
| Marca manual anterior | No sobrescribir con automático; requiere revisión. |

## 6. Reporte diario mañana/tarde

El reporte diario puede conservar una fila por alumno y fecha con dos bloques:

| Alumno | Grupo | Fecha | Mañana | Tarde |
|---|---|---|---|---|
| Diego | 5.º C Mañana | 2026-12-18 | Puntual 08:02 | No aplica |
| Ana | 5.º C Tarde | 2026-12-18 | No aplica | Tardanza 13:12 |

Valores posibles por celda: `Puntual`, `Tardanza`, `Sin marca`, `En revisión`, `No aplica`.

`No aplica` es obligatorio para no convertir el turno ajeno en ausencia. La política institucional debe confirmar si el resumen general muestra “presente” cuando la sesión esperada tiene marca, o si exige estado por bloque.

## 7. Cierre de sesión y corrección

La pregunta 4 de la reunión era: ¿quién cierra la sesión y hasta cuándo se admite corrección?

“Cerrar” no significa cerrar una caja. Significa que, al terminar la ventana, dejan de aceptarse marcas automáticas para esa sesión.

Ejemplo:

```text
Mañana:
  apertura: 07:00
  puntual hasta: 08:05
  cierre: 08:05
  08:06 en adelante: automatismo detenido; evento va a revisión
```

Después del cierre pueden existir dos tipos de acción:

- **Registro manual dentro del plazo acordado:** operador vio el ingreso, indica hora real y motivo.
- **Corrección fuera del plazo:** requiere responsable superior, motivo fuerte y auditoría visible.

Regla propuesta, pendiente de aprobación:

1. El cierre automático ocurre en `closes_at`.
2. El operador puede registrar manualmente hasta el final de la jornada escolar.
3. Pasado ese momento, solo dirección o administración puede corregir.
4. Toda corrección conserva marca anterior, hora nueva, actor, fecha y motivo.
5. Ninguna corrección elimina la observación original.

El colegio debe confirmar roles y plazos. Mientras tanto, el sistema debe mostrar la sesión como cerrada y conservar el evento en revisión; no debe decidir solo.

## 8. Comparación con prácticas y plataformas

La documentación consultada el 18/12/2026 muestra un patrón consistente: separar día escolar, sesiones/periodos, matrícula y registros de asistencia.

- **Civica School Admin** mantiene un registro diario, registros de media jornada AM/PM y registros de detalle por sesión o periodo. El resumen diario se calcula desde los detalles; no los sobrescribe. Fuente: <https://desa.civica.education/Help/attendance_calculations_and_processes.htm>.
- **Edsembli SIS** permite tres métodos: mañana/tarde, por periodo, o ambos. Define el primer periodo de la tarde y decide si una clase de doble periodo cuenta una vez al día o una vez por periodo. Fuente: <https://sis.support.edsembli.com/en/support/solutions/articles/8000095621-attendance-entry-half-day-and-by-period->.
- **Veracross** permite marcar AM/PM por bloque o por hora del bloque según el día, cuando la franja cambia por rotación. Fuente: <https://community.veracross.com/s/article/Taking-AM-and-PM-registers-for-daily-attendance>.
- **PowerSchool**, en documentación/comunidad, muestra el uso de periodos, secciones y fechas de matrícula; cuando no hay matrícula o no hay clase aparece guion, no una inferencia automática. Fuente: <https://help.powerschool.com/t5/Community-Forum/Dashes-on-Student-attendance/m-p/534004>.

Conclusión: las plataformas no resuelven turnos duplicando salones. Usan entidades de sesión/periodo y calculan el resumen. La elección entre asistencia AM/PM, por periodo o ambas depende del nivel y de la política del colegio.

Estas referencias respaldan el patrón general. No acreditan que Trener ya lo implemente ni que el colegio haya aprobado estas reglas.

## 9. Impacto estimado en este repositorio

El cambio propuesto afecta varias capas. No se realizó.

### Backend

- `backend/app/pilot_models.py`: nueva tabla de sesiones, relación sección-sesión y cambio de unicidad de marca.
- `backend/app/pilot_journey.py`: resolver sesión por fecha/grupo en lugar de jornada global.
- `backend/app/pilot_schedule.py`: permitir plantillas y excepciones por sesión, con validación de solapes.
- `backend/app/pilot_ingress.py`: registrar y consultar por sesión; validar ventana manual.
- `backend/app/pilot_automatic.py`: enrutar detección por identidad, grupo y sesión.
- Migración aditiva en `backend/migrations/versions/`, preservando marcas históricas.

### Frontend

- `frontend/src/app/providers/projectSchool.ts`: retirar horario sintético y proyectar sesiones reales.
- `frontend/src/features/attendance/pages/PilotIngressPage.tsx`: selector visual mañana/tarde y detalle por sesión.
- `frontend/src/features/attendance/pages/SchoolAttendancePage.tsx`: estado por sesión.
- `frontend/src/features/schedules/pages/SchedulesPage.tsx`: alta/asignación de sesiones, no solo plantillas por salón.
- Módulo de reportes: columnas AM/PM y valor `No aplica`.

### Datos históricos

Las marcas actuales no tienen sesión. Una migración debe asignarlas a una sesión por política explícita o conservarlas como “histórico sin sesión”. No debe inventar turno para marcas antiguas.

## 10. Validación futura

Cuando se implemente, la validación mínima debe cubrir:

1. Dos sesiones del mismo día con ventanas distintas.
2. Un alumno por sesión, sin doble horario.
3. Detección dentro y fuera de ventana.
4. Segunda detección sin duplicar marca.
5. Marca manual y posterior detección automática.
6. Cierre de sesión y evento posterior en revisión.
7. Reporte con `No aplica` en la sesión ajena.
8. Persistencia tras reinicio de API.
9. Solape de sesiones rechazado.
10. Secretos y datos personales fuera de respuestas y pruebas.

Comandos existentes cuando corresponda:

```powershell
pwsh -NoProfile -File .\scripts\check.ps1
```

En backend con PostgreSQL disponible, ejecutar `pytest` dentro de `backend`. En frontend, `npm test` y `npm run build` desde `frontend`. Las pruebas reales de UniFi siguen siendo explícitas y no se ejecutan por defecto.

## 11. Pendiente de aprobación del colegio

Antes de implementar, Trener debe confirmar:

1. Nombres y horas de las sesiones mañana/tarde.
2. Tolerancia de puntualidad por sesión.
3. Grupos pertenecientes a cada sesión.
4. Responsable de cierre automático.
5. Plazo y rol para registro manual y corrección.
6. Si el resumen general muestra `Presente`, `Puntual`, `Tardanza` o estado por bloque.
7. Cómo tratar marcas históricas sin sesión.
8. Condición verificable de cruce de entrada, porque el rostro detectado por sí solo no acredita ingreso.

## 12. Estado de este documento

Este documento registra análisis, investigación y propuesta. No modifica código, no crea migraciones, no cambia padrón, no activa modo automático y no acredita integración real con Protect. Toda implementación futura debe conservar la distinción entre detección, ingreso verificado, marca y reporte.
