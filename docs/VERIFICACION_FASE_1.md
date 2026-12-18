# Verificación de la primera entrega

Fecha: 30 de octubre de 2026, America/Lima.

Este registro describe lo realmente comprobado en el laboratorio local. No certifica reconocimiento facial, integración escolar ni disponibilidad productiva.

## Entorno

- Python 3.13 y Node.js 24 en Windows.
- PostgreSQL 17 en Docker Desktop, con volumen persistente.
- FastAPI y worker en procesos separados.
- Frontend React/TypeScript con Vite.
- API y panel publicados solo en 127.0.0.1; PostgreSQL en 127.0.0.1:55432.
- Pruebas automatizadas en la base dedicada trener_lab_test, separada de trener_dev.

## Pruebas automatizadas

Resultado: **13 aprobadas** mediante scripts/check.ps1. La misma ejecución compila TypeScript y construye el frontend.

| Prueba | Qué comprueba |
|---|---|
| Persistencia antes de procesar | Una conexión nueva encuentra la observación pendiente antes de crear asistencia. |
| Diez apariciones concurrentes | Diez observaciones y una sola asistencia, con varios workers. |
| Reenvíos concurrentes | Una observación con seis recepciones; mismo ID con contenido distinto se rechaza. |
| Excepciones | Desconocido, inactivo, sin jornada y fuera de ventana no generan asistencia. |
| Evento anterior recibido después | Una primera marca tardía se reconcilia a una hora válida anterior, sin duplicar. |
| Rollback del procesamiento | Un evento permanece pendiente si la transacción no se confirma. |
| Apertura de ventana | 07:00:00 es elegible en el ejemplo. |
| Límite puntual | 08:00:00 todavía es puntual. |
| Un segundo después | 08:00:01 es tardanza. |
| Cierre de ventana | 10:00:00 sigue siendo elegible en el ejemplo. |
| Contrato HTTP | Rechaza fecha sin zona, campo escolar inventado y origen web ajeno; confirma 202 tras persistir y respeta desactivación del simulador. |
| Fecha local | Una observación de 23:55 en Lima no se asigna al día UTC siguiente. |
| Reglas fijas | Una jornada existente no cambia silenciosamente; permite crear otra fecha y rechaza una ventana inválida. |

La suite emite una advertencia de deprecación de Starlette sobre el uso de httpx en TestClient. Las pruebas pasan; la actualización del cliente de pruebas se deberá revisar al actualizar dependencias. No se ocultó el aviso ni se atribuyó a un fallo de negocio.

## Verificaciones adicionales

| Verificación | Resultado |
|---|---|
| Migración inicial aplicada | Correcta. |
| alembic check | Sin nuevas operaciones de migración pendientes. |
| Compilación de frontend | TypeScript y Vite completados. |
| Salud API | Respuesta correcta y conexión real a PostgreSQL. |
| Panel y proxy /api | HTTP 200 y datos de la base. |
| Sintaxis de scripts PowerShell | Validada. |
| scripts/start.ps1 y stop.ps1 | Arranque y parada de los procesos registrados comprobados. |

## Reinicio y recuperación comprobados

1. Se generaron un primer ingreso y diez apariciones del mismo alumno ficticio. Quedaron once observaciones y una sola asistencia.
2. Se detuvieron los servicios y se reinició el contenedor PostgreSQL sin eliminar su volumen.
3. Se iniciaron los servicios con scripts/start.ps1. Permanecieron once observaciones y una asistencia.
4. Se detuvo únicamente el worker y se envió una observación de identidad desconocida por HTTP.
5. Se reenvió el mismo mensaje con el mismo ID. Persistió una observación pendiente con dos recepciones.
6. Se detuvo y reinició la aplicación usando sus scripts.
7. El worker recuperó esa observación y la resolvió como review_unknown.

Estado al cerrar la prueba de recuperación: doce observaciones, una asistencia, una observación para revisar, cero pendientes y cero errores de procesamiento. La base conserva estas pruebas como ejemplos; nuevas acciones del usuario cambiarán los contadores.

Esta prueba demuestra recuperación de trabajo ya persistido. No prueba recuperación de detecciones ocurridas mientras Protect o el receptor real estén fuera de servicio.

## Límites y pendientes

### Actualización de organización del frontend

El 30/10/2026 se separó App.tsx en rutas, layout, páginas, componentes, hooks, tipos y cliente HTTP. Se mantuvo CSS propio y se formatearon los archivos fuente. No se modificaron el backend, el esquema ni los datos por esta reorganización.

Se agregaron siete pruebas de frontend ejecutadas por comandos con Vitest/jsdom: cuatro accesos directos a rutas, conservación de jornada e historial, envío de diez eventos con reenvío de un ID y manejo de error de API. Las siete pasaron. TypeScript y Vite compilaron; las cuatro URL respondieron HTTP 200 en el servidor local. No se controló el navegador para esta verificación.

Las trece pruebas anteriores del backend siguen siendo la referencia de la lógica de asistencia. No se atribuye a las pruebas de frontend una comprobación de reconocimiento facial ni de efectos reales en PostgreSQL: sus respuestas HTTP son controladas dentro del entorno de prueba.

### Funcionalidades todavía pendientes

- No se ejecutó una identificación facial ni se recibió un webhook real de UniFi.
- No se midió reconocimiento ni flujo físico de estudiantes.
- No se probó una integración de asistencia oficial, outbox externo o conciliación con API escolar.
- No se implementaron login, roles, correcciones autorizadas ni restauración operativa desde respaldos.
- Las revisiones son observaciones pendientes, no expedientes agrupados ni resueltos.
- Se hizo una inspección inicial del panel antes de la indicación del usuario de evitar control de la máquina. A partir de esa indicación se verificó exclusivamente mediante comandos y pruebas; no se declara una revisión visual exhaustiva de dispositivos o navegadores.
- El perfil opcional de contenedores de aplicación no sustituye el recorrido local comprobado con Python y Node del equipo.

