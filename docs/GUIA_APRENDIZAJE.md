# Cómo funciona el primer prototipo de asistencia

> Actualización: la navegación y las pantallas descritas en versiones anteriores se reorganizaron. La referencia vigente es [ORGANIZACION_PORTAL.md](ORGANIZACION_PORTAL.md). Las páginas de aprendizaje y laboratorio ya no forman parte del producto; el backend anterior se conserva sin cambios.

> Esta guía describe el laboratorio técnico anterior, ahora disponible en `/laboratorio`. El nuevo frontend académico funciona por separado y se explica en [GUIA_FRONTEND_MODULOS.md](GUIA_FRONTEND_MODULOS.md). Sus datos todavía no se envían a la API descrita aquí.

Esta guía acompaña al código de la primera entrega. El objetivo es que puedas explicar qué construiste, seguir un evento de principio a fin y reconocer qué está comprobado y qué sigue pendiente.

## 1. Qué producto estamos construyendo

Una aplicación web especializada en ingresos escolares. El reconocimiento facial será una fuente externa de observaciones. La aplicación administra la interpretación de esas observaciones: identidad asociada, horario, repeticiones y resultado.

Todavía no es un ERP ni una plataforma SaaS multiinstitución. Tampoco hemos construido un reconocedor facial. Esta entrega usa alumnos y mensajes ficticios para desarrollar el mecanismo de asistencia sin depender del almacenamiento pendiente de Protect.

## 2. Las piezas y sus responsabilidades

| Pieza | Qué hace | Por qué separamos esa responsabilidad |
|---|---|---|
| React | Presenta datos y recoge acciones del operador. | La apariencia puede cambiar sin reescribir las reglas. |
| TypeScript | Describe qué datos espera el frontend. | Detecta incompatibilidades mientras desarrollamos; no sustituye validación en el servidor. |
| FastAPI | Expone operaciones HTTP. | Centraliza el acceso al backend desde cualquier interfaz futura. |
| Pydantic | Valida la estructura de entrada. | No confiar en que un mensaje es correcto porque proviene del panel. |
| Dominio | Decide si una observación es elegible. | Permite probar reglas sin HTTP ni base de datos. |
| SQLAlchemy | Expresa consultas y transacciones desde Python. | Organiza persistencia y evita concatenar datos en SQL. |
| PostgreSQL | Guarda datos y protege invariantes. | La coherencia debe sobrevivir a concurrencia y reinicios. |
| Worker | Evalúa observaciones pendientes. | El trabajo no depende de mantener abierta la solicitud HTTP. |
| Alembic | Versiona cambios de tablas. | Una instalación nueva debe reproducir el mismo esquema. |
| Docker | Ejecuta PostgreSQL con almacenamiento persistente. | Hace explícito el servicio, su puerto y su volumen. |

Python no es obligatorio por tratarse de IA. Lo elegimos para el backend y las reglas; UniFi será quien aporte su identificación nativa. Otro backend podría aplicar el mismo contrato.

## 3. Sigue una acción real del panel

### Paso A La interfaz construye el mensaje

En `frontend/src/features/simulator/hooks/useSimulator.ts`, la función `simulate()` toma el alumno ficticio, la fecha y la hora. Genera un `source_event_id` nuevo con UUID y envía el mensaje mediante `laboratoryApi.sendSimulatedEvent()`, definido en `frontend/src/shared/api/laboratoryApi.ts`. Ese cliente utiliza `post()` de `shared/api/http.ts`.

`SimulatorPanel.tsx` presenta los controles y utiliza el hook. `AttendancePage.tsx` compone la página. `App.tsx` solo arranca el enrutador. La distribución y sus motivos se detallan en [ARQUITECTURA_FRONTEND.md](ARQUITECTURA_FRONTEND.md).

Un UUID es un identificador prácticamente único. Permite distinguir una nueva aparición del reenvío del mismo mensaje. El botón Reenviar último conserva el identificador y el contenido; Diez apariciones genera diez identificadores distintos.

La hora introducida pertenece a Lima. La interfaz envía una fecha con zona explícita. Esa fecha no es la hora en que llega el mensaje a la API: ambas se conservan por separado.

### Paso B El receptor valida y guarda

`POST /api/demo/events` en `backend/app/main.py` recibe un `SimulatedEvent` definido en `schemas.py`.

Comprueba que exista identificador, que su tamaño y caracteres sean válidos, que la cámara sea una de las dos de ensayo y que la fecha incluya zona. Los campos extra se rechazan. La aplicación asigna el origen simulado desde el servidor; el cliente no puede declarar una asistencia aceptada.

La ruta llama a `ingest_simulated()` en `services.py`. La observación se guarda como pendiente y se ejecuta `commit()` antes de responder.

**HTTP 202 significa recibido y persistido para procesamiento. No significa alumno presente.** Un envío inválido devuelve 422; el mismo identificador con otro contenido devuelve 409. Si falla la base no confirmamos una recepción exitosa.

### Paso C El worker toma trabajo pendiente

`worker.py` ejecuta un bucle. En cada vuelta abre una sesión y llama a `process_next()`.

La consulta utiliza `FOR UPDATE SKIP LOCKED`: reclama una observación dentro de una transacción y permite que otro worker omita las filas ya tomadas. No hacemos llamadas de red dentro de esa transacción.

Si el proceso termina antes del commit, PostgreSQL revierte la transacción y libera el bloqueo. La observación original continúa pendiente. Por eso no basta con guardar trabajos en una lista Python: esa lista desaparecería al reiniciar.

El procesamiento de cada observación usa además un savepoint. Si falla, se revierten sus efectos parciales y se cuenta el intento. Tras tres fallos se marca como error técnico. El manejo con plazos, alertas y reejecución autorizada se ampliará después.

### Paso D Una función toma la decisión

`_evaluate_observation()` busca la asociación de identidad, el alumno y la jornada que corresponde a la fecha en Lima. Luego llama a `evaluate_entry()` en `domain.py`.

La función de dominio pregunta:

1. ¿La identidad tiene una asociación conocida?
2. ¿El alumno está activo?
3. ¿Existe jornada para esa fecha?
4. ¿La hora está dentro de la ventana configurada?
5. Si es válida, ¿está dentro del límite puntual?

Devuelve un resultado con código y explicación. No escribe en una tabla ni conoce el formato de UniFi. Esto permite probar límites exactos como 08:00:00 frente a 08:00:01.

La regla actual supone un acceso de ingreso SIMULADO. En producción tendremos que demostrar qué contexto corresponde realmente a un ingreso, además de matrícula, calendario y reglas del colegio.

### Paso E La base protege la asistencia

Si la observación es elegible, se intenta crear una marca. En `models.py`, `AttendanceRecord` tiene una restricción única sobre `student_id` y `session_id`.

No usamos solamente este patrón:

```text
si no existe asistencia:
    crear asistencia
```

Dos solicitudes simultáneas podrían consultar antes de que cualquiera escriba y ambas concluir que no existe. La restricción de PostgreSQL resuelve ese conflicto al escribir. El código utiliza `INSERT ... ON CONFLICT DO NOTHING` y después consulta la marca existente.

Si la nueva observación ocurrió después, conserva la marca y explica que ya había ingreso. Si ocurrió antes, actualiza la primera hora válida y recalcula puntualidad sin crear otra marca. La observación que originó esa conciliación conserva su explicación.

Eso no sustituye una auditoría completa de correcciones humanas. Ese mecanismo y sus permisos siguen pendientes.

### Paso F El panel consulta resultados

El hook `shared/hooks/useSnapshot.ts` llama a `GET /api/snapshot` aproximadamente cada 1,2 segundos. El backend devuelve alumnos, marcas, estadísticas y las últimas cien observaciones de la fecha seleccionada. `LaboratoryProvider` conserva la jornada y los datos compartidos mientras las páginas cambian mediante React Router.

Usamos consultas periódicas por simplicidad en esta fase. El webhook futuro será para Protect → backend; no implica que el backend deba usar también un webhook para actualizar el navegador. Podremos evaluar SSE o WebSocket si la experiencia necesita una actualización distinta.

Una tarjeta de salud confirma API y PostgreSQL; no afirma que el worker esté funcionando. Un contador pendiente que no baja puede señalar un procesador detenido.

## 4. Dos tipos de repetición

| Caso | Qué se conserva | Qué se evita |
|---|---|---|
| El mismo mensaje llega varias veces | Una observación y su contador de recepciones. | Repetir sus efectos. |
| La misma persona aparece varias veces | Varias observaciones con sus decisiones. | Crear varias asistencias de la misma jornada. |
| Dos cámaras observan al mismo alumno | Dos observaciones asociadas con una misma marca. | Duplicar la asistencia por dispositivo. |

El ID del simulador tiene semántica conocida porque lo controlamos. No asumiremos que el webhook real de Protect ofrece un ID equivalente. Si no existe, diseñaremos su adaptación sin descartar eventos legítimos por una comparación apresurada.

## 5. Qué guarda cada tabla

| Tabla actual | Ejemplo |
|---|---|
| students | Alumno DEMO-001 y si está activo. |
| identity_links | La referencia ficticia demo-lucia corresponde a DEMO-001. |
| attendance_sessions | Fecha, apertura, límite puntual, cierre y versión de regla. |
| observations | Mensaje recibido, hora original, estado, intentos y explicación. |
| attendance_records | Primera hora válida del alumno en la jornada. |

Estos cinco modelos son un recorte del plan general. No hay todavía matrícula completa, dirección de paso real, revisión resuelta, historial versionado de asociaciones ni entrega escolar.

## 6. Por qué estas decisiones y no otras

| Decisión | Alternativa | Motivo actual |
|---|---|---|
| PostgreSQL desde el inicio | SQLite para la demo | Queremos probar restricciones y concurrencia sobre el motor del piloto. |
| Worker y tabla persistente | Background task solo en memoria | Necesitamos conservar trabajo después de reiniciar. |
| Un backend modular | Microservicios | La aplicación aún es pequeña y comparte reglas y transacciones. |
| Regla en Python | Regla en React | Todos los clientes deben recibir la misma decisión y no confiar en la interfaz. |
| Confirmar después del commit | Responder antes de guardar | Una confirmación no debe anticipar persistencia inexistente. |
| Jornada fija una vez creada | Editar un horario sobre registros existentes | Evitar cambiar silenciosamente la explicación de las marcas. |
| Operación local | Primera versión completamente en AWS | Mantener el recorrido disponible en la LAN y validar antes de agregar sincronización. |
| Simulación explícita | Mostrar video y un nombre sin origen claro | Diferenciar pruebas de software de reconocimiento facial demostrado. |

FastAPI no es superior en todo. Django puede ahorrar trabajo administrativo y NestJS puede convenir a un equipo que domina TypeScript. El diseño de reglas y datos importa más que atribuir capacidades mágicas al framework.

## 7. Qué cambiará cuando conectemos UniFi

Protect ejecutará su reconocimiento y enviará un POST de alarma a un receptor que construiremos después de capturar su contenido real. Un adaptador extraerá únicamente lo que podamos demostrar: cámara, tiempo, tipo y referencia de identidad, si están disponibles.

Ese receptor no confiará en el código escolar enviado por un tercero. Resolverá la asociación en un catálogo aprobado. La autenticación, los reenvíos y la recuperación del origen se comprobarán con la instalación.

No copiaremos directamente `SimulatedEvent` como si fuera el esquema de UniFi. Tampoco inventaremos confianza, dirección o prueba de vida.

Si Protect identifica a una persona como otra con aparente validez, nuestras reglas podrían aceptar la identidad errónea. La deduplicación no descubre ese error. Se requiere piloto observado, medición y correcciones humanas antes de automatizar asistencia oficial.

## 8. Recorrido de aprendizaje sugerido

1. Genera un ingreso y abre su detalle. Busca la explicación de la decisión.
2. Revisa `schemas.py` y relaciona sus campos con lo enviado por el simulador.
3. Lee `evaluate_entry()` y prueba 06:59, 07:00, 08:00 y 08:01.
4. Prueba una identidad desconocida y un alumno inactivo.
5. Genera diez apariciones; compara observaciones con asistencias.
6. Reenvía el mismo mensaje; observa el contador de recepciones.
7. Registra primero 08:20 y después 07:50 para un alumno sin marca. Comprueba la conciliación.
8. Detén el worker, envía un evento y confirma que queda pendiente. Reinícialo y observa su resolución.
9. Lee las pruebas concurrentes en `backend/tests/test_attendance.py`.

## 9. Cómo explicarlo ante un técnico

> Tenemos un backend Python/FastAPI, un frontend React/TypeScript y PostgreSQL. Primero persistimos una observación y después un worker aplica reglas de identidad, alumno y jornada. La base impide dos asistencias para el mismo alumno y sesión. Conservamos la decisión de cada observación y reconciliamos eventos fuera de orden. Hoy la fuente es un simulador; UniFi se conectará mediante un adaptador de webhook después de homologar su contrato real.

Debes acompañar esa descripción con los límites: todavía no hay reconocimiento comprobado, roles productivos, correcciones autorizadas ni integración escolar. El despliegue es un laboratorio local con datos ficticios.

## 10. Fuentes para profundizar

- FastAPI y su validación/documentación: [características oficiales](https://fastapi.tiangolo.com/features/).
- PostgreSQL y sus restricciones: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html).
- PostgreSQL y sus transacciones: [Transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html).
- Reclamación de filas: [SELECT y SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html).
- SQLAlchemy y la inserción en conflicto: [PostgreSQL dialect](https://docs.sqlalchemy.org/en/20/dialects/postgresql.html#insert-on-conflict-upsert).
- Futuro webhook de UniFi: [guía de Ubiquiti](https://help.ui.com/hc/en-us/articles/25478744592023-Send-UniFi-Protect-Alerts-to-Web-Services-using-Webhooks).

