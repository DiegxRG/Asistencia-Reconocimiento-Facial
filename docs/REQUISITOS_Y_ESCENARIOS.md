# Alcance funcional y escenarios de Trener

Actualizado: 30 de octubre de 2026. Este documento recoge la conversación con el usuario. Las propuestas del informe del proveedor son antecedentes, no políticas aprobadas por el colegio.

## Decisiones y pendientes

Confirmado: un colegio, una sede, inicial/primaria/secundaria; comenzar por el frontend; ingreso regular con marcas automáticas y revisión de excepciones; separar ingreso físico de asistencia a talleres o clases. Se contempla conservar historial ante cambios de sección. Multicolegio, salidas y reingresos quedan para otra etapa.

Pendiente de validar con Trener: responsables y permisos, padrón oficial, sistema escolar/API, cantidad y concurrencia de alumnos, calendario, horarios, tolerancias, condiciones para considerar un cruce como ingreso, procedimiento de corrección y condiciones de uso de datos biométricos. Los horarios, nombres y roles del prototipo son ejemplos ficticios.

El laboratorio tiene una G6 Turret y un UCG Fiber. Hay video y salida RTSPS; falta almacenamiento compatible detectado por Protect. No se ha validado un evento facial real ni el contenido de un webhook. Crear una identidad o ver video no demuestra que el reconocimiento funcione. La simulación de esta entrega genera observaciones ficticias: no usa otra cámara, no reconoce rostros y no activa funciones de UniFi.

## Qué significa cada registro

- **Estudiante:** persona con código institucional estable.
- **Matrícula:** vínculo de un estudiante con un año lectivo, con vigencia y estado.
- **Grupo o sección anual:** sección de un grado/nivel dentro de un año lectivo.
- **Asignación a sección:** intervalo de fechas; un traslado cierra el anterior y abre el siguiente. Los intervalos no se superponen.
- **Horario de ingreso:** ventana y límite de puntualidad asignados a grupos. Los días no lectivos y horarios especiales requieren calendario.
- **Observación:** mensaje del origen, con hora de ocurrencia, recepción e identidad externa si existe. No equivale a asistencia.
- **Marca:** decisión de ingreso para una matrícula y jornada regular. Mantiene la referencia y el contexto histórico de su decisión.
- **Excepción:** situación con motivo que necesita revisión; no convierte automáticamente a un desconocido en alumno.
- **Entrega:** intento/confirmación de enviar una marca al sistema escolar. Es independiente de la marca local.

Ejemplo: Lucía pasa frente a dos cámaras. Conservamos las dos observaciones, pero una marca de ingreso. Si se queda para un taller, ese ingreso no acredita asistencia al taller.

## Módulos y responsabilidad

| Módulo | Primera versión de la interfaz | Pendiente para producción |
|---|---|---|
| Organización escolar | Año, niveles, grados y secciones anuales | Validación del catálogo oficial |
| Estudiantes y matrículas | Alta ficticia, matrícula, filtros e historial de sección | Fuente oficial, importación y validación del padrón |
| Horarios y reglas | Plantillas por grupo y excepciones del calendario | Políticas firmadas y versionado en servidor |
| Asistencia | Consulta por fecha/grupo; sin marca, puntual o tardanza; registro manual trazable | Decisiones transaccionales del servidor |
| Revisión | Motivo, evidencias y resolución con justificación | Autorización real y procedimiento institucional |
| Cámaras y eventos | Registro de equipos, asociaciones e ingreso simulado | Contrato y autenticación del webhook real |
| Usuarios y permisos | Usuarios ficticios y matriz propuesta de capacidades | Login, autorización en API y responsables reales |
| Reportes e integración | Resumen y CSV local; estado explícito de integración pendiente | Conector, reintentos y confirmación externa |

## Matriz inicial de casos

Propuestas para revisar; no es una lista exhaustiva. En la columna «verificación» se indica qué debe demostrar una implementación completa. El prototipo no acredita los casos de infraestructura.

| Caso / ejemplo | Comportamiento propuesto | Verificación y alcance |
|---|---|---|
| Identidad única, matrícula y grupo vigentes, ingreso elegible | Marca automática | Una marca con referencias de origen y horario; prototipo |
| Diez apariciones del alumno o dos cámaras | Conservar observaciones, mantener una marca | Una marca por matrícula/jornada regular; prototipo |
| Mismo mensaje reenviado | Mismos efectos, aumentar contador de recepciones | Misma clave con contenido distinto se rechaza; prototipo |
| Identidad desconocida | Revisión sin asignar alumno | Motivo visible, sin marca inventada; prototipo |
| Padre, visitante o personal | Clasificar sin asistencia estudiantil | Se puede cerrar como no alumno con motivo; prototipo. Filtrado operativo pendiente |
| Un rostro asociado a dos estudiantes | Bloquear marca automática | Excepción por asociación ambigua; prototipo |
| Identificación incorrecta descubierta después | Anular/corregir con justificación y conservar historial | La corrección no borra observación ni autoría; prototipo manual. Remediación biométrica pendiente |
| Rostro no detectado | Alternativa manual controlada | Hora, alumno, motivo y actor; prototipo |
| Solo pasó por fuera o espera frente a la puerta | No basta la aparición para marcar | Validar zona, recorrido y procedimiento; prototipo exige declarar cruce simulado |
| Sale y vuelve a entrar | Mantener primer ingreso | Seguimiento de salida/reingreso fuera de esta versión |
| Permanece dentro para un taller | No inferir asistencia a actividad | Módulo de actividades futuro |
| Llega antes de ventana | Revisión según política | No inventar autorización para llegada anticipada; prototipo |
| Llega después del límite puntual | Tardanza dentro de ventana | Umbrales por grupo, no global; prototipo |
| Feriado, suspensión u horario especial | Aplicar excepción del calendario | Sin marca automática en cierre; prototipo |
| Cambia de sección | Resolver asignación vigente al ocurrir el evento | Historial y eventos demorados conservan contexto; prototipo |
| Matrícula retirada/inactiva o sin grupo | No marcar automáticamente | Motivo específico; prototipo |
| Sin observaciones de un alumno | Mostrar «sin marca» | No declarar ausente automáticamente; prototipo |
| Evento anterior llega después | Reconciliar la primera llegada válida | Separar ocurrencia/recepción, conservar auditoría; prototipo |
| Cámara o red interrumpida | Mostrar incidencia, permitir alternativa manual | No mostrar conectado sin prueba; piloto de infraestructura pendiente |
| Receptor/BD saturados o caídos | Recepción durable, contrapresión y recuperación | Dimensionar con tráfico real; pendiente. Una cola en la misma BD no recibe si esta cae |
| Sistema escolar no responde | Marca local y entrega pendiente separadas | Reintentos con idempotencia; pendiente, no se envía desde este frontend |
| Sistema escolar recibió pero se perdió respuesta | Consultar/reconciliar antes de duplicar | Contrato de idempotencia externo; pendiente |
| Corrección o captura manual | Actor, motivo, antes/después | Historial consultable; prototipo con actor ficticio, seguridad pendiente |

## Límites de esta entrega de frontend

Los datos académicos del prototipo se guardan en localStorage del navegador con versión de esquema. Son datos ficticios, de un usuario y un navegador. Borrar datos del sitio elimina el ensayo. No hay sincronización entre equipos, seguridad de permisos, almacenamiento durable productivo, reconocimiento facial ni integración escolar.

Las reglas se ejecutan localmente para poder discutirlas y probarlas. En producción la API deberá ser la autoridad: revalidar datos y permisos, asegurar unicidad/transacciones, conservar auditoría e integrar recepción durable. Ocultar botones no es autorización.

El laboratorio técnico anterior permanece en `/laboratorio`: usa FastAPI/PostgreSQL con un modelo simplificado. No comparte el padrón ni las marcas con este nuevo prototipo; no debe interpretarse como backend de los módulos nuevos.

## Orden de implementación

1. Revisar navegación, relaciones académicas y flujos con datos ficticios (esta entrega).
2. Validar con el colegio el catálogo, calendario, operadores, procedimientos y criterios de ingreso.
3. Capturar un evento real de UniFi; confirmar identidad, identificadores, reenvíos, timestamps y si existe información de dirección. No asumir estos campos.
4. Diseñar contratos API y migraciones del modelo académico; mover reglas al backend con pruebas de concurrencia, autorización e idempotencia.
5. Resolver recepción durable y entrega escolar según infraestructura/contrato medidos.
6. Piloto supervisado con alternativas manuales, medición de errores, carga y recuperación antes de uso oficial.
