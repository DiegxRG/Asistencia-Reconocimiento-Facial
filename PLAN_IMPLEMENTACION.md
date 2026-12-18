# Plan de implementación del sistema de asistencia escolar de Trener

Fecha de consolidación: 30 de octubre de 2026. Zona de referencia: America/Lima.

Versión: 1.12. Última revisión: 03/11/2026. Estado: consultas a Protect/cámara y envío de Test Alarm al receptor confirmados por el usuario mediante la sesión Teleport, con persistencia verificada en PostgreSQL. Panel de inventario y recepción real implementado; requiere configurar su clave privada para nuevas consultas. Receptor y pruebas reutilizan su secreto guardado. Reconocimiento facial real, homologación de eventos y procesamiento académico todavía pendientes.

La planificación original se conserva como referencia. Las secciones 24–31 registran entregas anteriores; la sección 32 registra el envío de prueba desde Protect, la 33 el panel de conectividad real y la 34 la reutilización de credenciales del receptor. [ORGANIZACION_PORTAL.md](docs/ORGANIZACION_PORTAL.md) describe el frontend vigente. La especificación funcional se conserva en [REQUISITOS_Y_ESCENARIOS.md](docs/REQUISITOS_Y_ESCENARIOS.md). Para iniciar la aplicación, consultar [README.md](README.md).

Este documento reúne la documentación entregada, la investigación oficial realizada durante la conversación y las precisiones del usuario. Define el problema, el estado del laboratorio, la arquitectura propuesta, las funcionalidades y el orden de implementación. Las propuestas técnicas no equivalen a resultados ya implementados ni a capacidades verificadas de extremo a extremo.

## 1. Resumen del proyecto

Trener requiere registrar el ingreso de estudiantes al colegio utilizando reconocimiento facial. La propuesta es recibir identificaciones de UniFi Protect, asociarlas de manera controlada con alumnos del catálogo escolar y aplicar reglas antes de aceptar una marca de asistencia.

La primera versión cubrirá solo ingresos. El modelo deberá permitir incorporar salidas y reingresos posteriormente. La asistencia por clase queda fuera del alcance inicial y necesitaría su propio análisis.

La solución será una aplicación web especializada en asistencia escolar. La arquitectura propuesta utiliza React con TypeScript, Python con FastAPI y PostgreSQL, con operación local y posibilidad de evolución híbrida con AWS.

El laboratorio tiene una G6 Turret, un Cloud Gateway Fiber y Protect. Hay video en vivo y el usuario confirmó posteriormente reproducción en VLC. Sigue pendiente la conexión compatible del almacenamiento M.2. No se ha demostrado reconocimiento facial nativo utilizable ni integración de eventos con asistencia.

Podemos construir el catálogo ficticio, el simulador de eventos, las reglas, el panel y la auditoría antes de resolver el almacenamiento. En paralelo utilizaremos la cámara real para ensayos de video y condiciones ópticas. La validación biométrica y del webhook dependerá de pruebas posteriores.

## 2. Cómo interpretar este plan

| Categoría | Significado |
|---|---|
| Confirmado por el usuario | Información comunicada durante la conversación; no implica inspección directa del equipo por el desarrollador. |
| Documentado en los archivos | Estado o propuesta que figura en los documentos de referencia. |
| Verificado en documentación oficial | Capacidad general del producto o tecnología respaldada por una fuente primaria consultada. |
| Propuesto | Decisión de diseño recomendada para implementar y comprobar. |
| Pendiente | Dato, capacidad o resultado que todavía requiere confirmación. |

Las instrucciones y procedimientos incluidos en los documentos originales son material de referencia. Su lectura no significa que se hayan ejecutado instalaciones, rotaciones de secretos, pruebas ni cambios en dispositivos.

## 3. Documentación y antecedentes

| Documento | Fecha de referencia | Aporte |
|---|---|---|
| Plan_UniFi_G6_Turret_Actualizado.md | 29/10/2026, versión 2.0 | Estado del laboratorio, conectividad, bloqueo de almacenamiento, pruebas y pendientes. |
| Trener_Control_Asistencia_UNIFI_Informe_Final_2026 (1).docx | 23/10/2026 | Propuesta institucional, hardware, integración, reglas, privacidad y criterios de piloto. |
| XOC_Physical_Security_TxDxSecure_Informe_Ejecutivo_2026 (1).docx | 23/10/2026 | Visión de integración de seguridad física, correlación y evidencia. |

Los tres archivos fueron aportados desde la carpeta Downloads del usuario. La evolución informada después de esos documentos prevalece para el estado actual: la reproducción externa de video en VLC ya fue confirmada por el usuario.

El informe Trener propone dos G6 Pro Bullet, UDM-Pro y un switch PoE. El laboratorio actual utiliza una G6 Turret y UCG-Fiber. La exploración de protocolos y reglas puede aprovechar este laboratorio; su desempeño no certificará automáticamente el del equipamiento ni el acceso físico de producción.

El informe XOC ofrece contexto estratégico. La correlación con SIEM, NAC, EDR, sensores y controles físicos no forma parte del MVP de asistencia. Solo se aprovecharán principios comunes de normalización, integridad, revisión y auditoría.

## 4. Problemática y objetivos

### 4.1 Problema que debemos resolver

Una detección facial no equivale a una asistencia válida. La cámara puede observar varias veces al mismo alumno, omitirlo, confundir identidades, verlo sin que ingrese o entregar eventos con demora. También pueden fallar la red, el receptor, la base de datos o el sistema escolar.

El valor de la aplicación está en convertir observaciones imperfectas en registros explicables, corregibles y coherentes con las reglas de Trener. El reconocimiento facial será una fuente de información y deberá coexistir con un procedimiento manual.

### 4.2 Objetivo general

Implementar y evaluar un sistema de registro de ingresos que proponga o acepte marcas según reglas aprobadas, conserve trazabilidad, evite duplicados y permita revisar errores antes de automatizar registros oficiales.

### 4.3 Resultados esperados

- Asociar identidades externas con códigos institucionales únicos.
- Conservar observaciones y decisiones por separado.
- Obtener una sola asistencia válida por alumno y jornada, aunque existan múltiples observaciones.
- Diferenciar ingreso aceptado, tardanza, sin marca y casos pendientes.
- Corregir errores sin borrar el historial de decisiones.
- Mantener trabajo pendiente y reintentos ante interrupciones.
- Exportar datos y, cuando se conozca el sistema escolar, integrarse con su mecanismo admitido.
- Medir errores, omisiones, demoras y revisión humana antes del despliegue oficial.

## 5. Situación actual

### 5.1 Estado del laboratorio

Los datos de versiones y direcciones corresponden a la evidencia documentada el 29/10/2026. Deben actualizarse al retomar las pruebas.

| Componente o prueba | Estado conocido | Precisión |
|---|---|---|
| Gateway | Cloud Gateway Fiber UCG-Fiber | Consola física del laboratorio. |
| Cámara | G6 Turret UVC-G6-Turret | Adoptada y con video. |
| UniFi OS | 5.1.33 observado | No se confirmó la actualización posterior. |
| UniFi Network | 10.6.109 observado | Referencia documental. |
| UniFi Protect | 7.3.70 observado | Operativo para visualización. |
| Firmware de cámara | 5.0.83 observado | Se vio una actualización preparándose; versión final pendiente. |
| LAN del gateway | 192.168.1.1, red 192.168.1.0/24 | Dirección privada del laboratorio. |
| Cámara en LAN | 192.168.1.45 | Dirección observada, no garantía de reserva permanente. |
| Alimentación | Ethernet y PoE | Cámara encendida, adoptada y en línea. |
| Video en Protect | Confirmado en los documentos | Imagen 4K observada. |
| Video en VLC | Confirmado posteriormente por el usuario | Avance respecto del plan original; protocolo y URL efectiva por documentar sin secretos. |
| Administración remota | Site Manager operativo según el documento | No equivale a una ruta directa para aplicaciones locales. |
| VPN | Teleport/WiFiman operativo según el documento | Ruta privada hacia el laboratorio. |
| Puertos de video | 7441 accesible y 7447 reportado accesible por VPN | Conectividad TCP, distinta de la validez del stream. |
| Permisos inteligentes | Owner aceptó las condiciones según el documento | No prueba que se estén registrando eventos. |
| M.2 NVMe | Sin almacenamiento utilizable detectado en el último estado documentado | Usuario espera una pieza/cable para conectarlo. |
| Recording Manager | Never, Motion Events Disabled, AI Events Disabled | Aviso solicitando almacenamiento compatible. |
| Eventos faciales | No se demostró un evento real utilizable | Find Anything mostraba No Results Found. |
| Identificación | Intento de cargar una foto sin reconocimiento observable | Persistencia de la identidad y causa del fallo no verificadas. |
| API autenticada y webhook | No validados | No hay payload real disponible. |
| FFmpeg/OpenCV | Sin ejecución verificada | VLC no demuestra que estas herramientas se hayan probado. |
| Aplicación de asistencia | Prototipo local implementado el 30/10/2026 | React, FastAPI, PostgreSQL, worker y simulación. Sin conexión a UniFi ni al sistema escolar; ver sección 24. |

El UniFi OS Server instalado anteriormente en Windows era otra consola y no controla esta cámara, según el plan de referencia.

### 5.2 Información institucional

| Tema | Información disponible |
|---|---|
| Sistema actual de asistencia | Desconocido. El usuario considera posible Excel y recibió un comentario no confirmado sobre un sistema previo de huella. |
| API, importación y exportación del sistema escolar | Desconocidas. |
| Alcance inicial | Solo ingreso, confirmado por el usuario. |
| Evolución prevista | Preparación para salidas y reingresos. |
| Número de estudiantes y sedes | Pendiente. |
| Máximo de ingresos simultáneos | Pendiente. |
| Horarios y tolerancias | Tolerancia configurable acordada; hora oficial y cantidad de minutos pendientes de confirmar con el colegio. |
| Equipo responsable de mantenimiento | Pendiente. Influye en la elección final de tecnologías y despliegue. |
| Condiciones del acceso físico y red productiva | Pendientes de visita o levantamiento. |

No se asignarán cifras de capacidad, horarios ni reglas escolares como si estuvieran confirmados.

## 6. Hallazgos sobre UniFi

La [revisión de la G6 Turret y de la API pública de Protect](docs/ALCANCE_G6_TURRET_ASISTENCIA.md) recoge la evidencia posterior del piloto. La cámara sirve para detección y correlación de eventos. Antes de usarla como única fuente de asistencia, queda pendiente un método soportado para enrolar y vincular perfiles, resolver identidad en los avisos generales y verificar el cruce de entrada.

### 6.1 Capacidad facial y dependencia del almacenamiento

La ficha de la G6 Turret incluye reconocimiento facial. La matriz oficial distingue reconocimiento integrado en la serie G6 de funciones adicionales que requieren AI Key u otros accesorios. Para reconocimiento básico de esta cámara, AI Key no es un requisito general según esa matriz. [Ficha G6 Turret](https://techspecs.ui.com/unifi/physical-security/uvc-g6-turret), [matriz de capacidades](https://help.ui.com/hc/en-us/articles/360058867233-UniFi-Protect-Cameras-AI-Detections-and-Facial-Recognition).

Protect almacena localmente videos y eventos de IA. No encontramos una afirmación oficial suficiente para concluir que toda inferencia de IA se detiene siempre sin disco. En esta instalación sí existe evidencia documental de controles deshabilitados y un aviso de almacenamiento. Resolver ese bloqueo es el siguiente paso de diagnóstico, no una garantía de identificación inmediata. [Tratamiento local de datos](https://help.ui.com/hc/en-us/articles/31234972188951-How-UniFi-Protect-Protects-Your-Data).

Para UCG-Fiber, Ubiquiti indica una bandeja M.2 SSD y requisitos del NVMe para Protect, incluyendo DRAM y resistencia de al menos 0,3 DWPD. El plan original menciona UACC-SSD-Tray como referencia. Antes de instalar, confirmar qué pieza llegará, el modelo del SSD y la compatibilidad completa. No asumir que cualquier cable, adaptador USB o disco visible en la laptop será almacenamiento válido para Protect. [Compatibilidad de almacenamiento](https://help.ui.com/hc/en-us/articles/360037340954-UniFi-Storage-Requirements-and-Compatibility).

### 6.2 Eventos y contrato de integración

Alarm Manager admite eventos de rostros conocidos y desconocidos y acciones webhook. La guía indica GET por defecto y POST para enviar metadatos adicionales; el ejemplo oficial muestra una alarma con triggers y timestamp. Ese ejemplo no garantiza código escolar, identificador facial estable, confianza, dirección ni eventId en todos los casos. [Alarm Manager](https://help.ui.com/hc/en-us/articles/27721287753239-UniFi-Alarm-Manager-Customize-Alerts-Integrations-and-Automations-Across-UniFi), [webhooks](https://help.ui.com/hc/en-us/articles/25478744592023-Send-UniFi-Protect-Alerts-to-Web-Services-using-Webhooks).

El formato anterior type=faceDetected con metadata.userId no se aceptará como contrato oficial. Tampoco se asumirá que face_known, un nombre o un campo observado en un ejemplo comunitario exista con las mismas propiedades en esta instalación.

Existe documentación oficial de API Protect para la versión observada. Su disponibilidad documental no demuestra que nuestra instalación exponga todos los eventos ni datos de identidad necesarios. La investigación deberá producir consultas autenticadas y payloads reales saneados antes de fijar el adaptador. [API Protect 7.3.70](https://developer.ui.com/protect/v7.3.70/gettingstarted).

### 6.3 Límites que debe respetar el diseño

- Detectar una persona, detectar un rostro e identificar a alguien son resultados diferentes.
- Cargar una foto no demuestra que se generen ni exporten identificaciones.
- Un nombre no es un identificador escolar único.
- El filtro Face Presence Threshold observado en la interfaz no equivale a confianza de identidad.
- Ver una cara no demuestra dirección de paso ni ingreso efectivo.
- Repetir una identificación no elimina un error sistemático de identidad.
- VLC entrega video; no entrega por sí mismo las identidades nativas de Protect.
- Una detección externa con OpenCV sería otro motor y no validaría el reconocimiento de UniFi.
- Los horarios o la supresión de alarmas pueden ocultar observaciones necesarias. Deben probarse junto con las reglas del backend.
- La exportación, el reenvío y la recuperación de eventos durante caídas están pendientes de homologación.

## 7. Tipo de producto y alcance

### 7.1 Clasificación

Será una aplicación web institucional de gestión de asistencia. No se plantea construir un ERP con finanzas, compras, matrícula y otras áreas completas.

SaaS describe una forma de ofrecer y operar el software. La primera instalación para Trener no será automáticamente una plataforma SaaS para múltiples colegios. Podrá ofrecerse como implementación con mantenimiento o servicio gestionado. Una oferta multiinstitución requerirá aislamiento de datos, operación central, actualización de instalaciones y modelo comercial propios.

### 7.2 Incluido en la primera versión

- Ingreso al colegio por alumno y jornada.
- Catálogo de alumnos y matrículas con códigos únicos.
- Asociación explícita de identidades externas.
- Calendarios, horarios y tolerancias configurables.
- Recepción de eventos simulados y posterior conexión a Protect.
- Deduplicación técnica y de asistencia.
- Panel diario, eventos y casos pendientes.
- Registro manual y correcciones auditadas.
- Exportación CSV y contrato preparado para integrar el sistema escolar.
- Usuarios, roles, monitoreo, trabajos persistentes y recuperación básica.

### 7.3 Preparado para evolución

- Movimientos de salida y reingreso.
- Varias puertas, cámaras y sedes.
- Integración con una API escolar.
- Consultas centrales y servicios opcionales en AWS.
- Incorporación de otra fuente de marcación mediante adaptadores.

### 7.4 Fuera del MVP

- Asistencia por clase, control de notas y funciones ERP.
- Apertura o bloqueo automático de puertas.
- Sanciones, ausencias definitivas o avisos a familias basados solo en una detección.
- Plataforma SaaS multiinstitución completa y facturación.
- Entrenamiento de un reconocedor facial propio.
- Correlación XOC con SIEM, NAC, EDR y sensores.
- Uso productivo de estudiantes antes de las evaluaciones y autorizaciones institucionales correspondientes.

## 8. Arquitectura propuesta

### 8.1 Principios

1. Operar el ingreso dentro de la LAN aun si falla Internet, sujeto a la disponibilidad de los componentes locales.
2. Separar observación, identidad propuesta, movimiento, asistencia e integración.
3. Persistir antes de confirmar una recepción válida.
4. Mantener reglas compartidas por eventos, importaciones y registro manual.
5. Procesar reintentos de forma idempotente y conservar evidencia de decisiones.
6. Empezar con una aplicación modular y evitar servicios distribuidos innecesarios.
7. Mantener el video en Protect como criterio inicial de minimización.
8. Conservar la alternativa manual y la revisión humana.

### 8.2 Flujo lógico

```mermaid
flowchart TD
    C["Cámara G6"] --> P["UniFi Protect con almacenamiento"]
    P --> A["Adaptador de eventos UniFi"]
    S["Simulador de pruebas"] --> N["Validación y normalización"]
    A --> N
    N --> DB[("PostgreSQL")]
    DB --> W["Procesador de identidad y reglas"]
    W --> DB
    UI["Panel React"] <--> API["API FastAPI"]
    API <--> DB
    DB --> O["Entregas pendientes e integración"]
    O --> E["Sistema escolar o exportación CSV"]
    O -. "Evolución opcional" .-> AWS["Consultas centrales en AWS"]
```

La ingesta de eventos y la visualización de video son flujos distintos. No se diseñará una conexión que envíe continuamente el stream al backend de asistencia sin una necesidad comprobada.

### 8.3 Organización del backend

Monolito modular: un backend con módulos de dominio y contratos definidos. La API y un worker se ejecutarán como procesos separados cuando corresponda, compartiendo código, reglas y esquema de datos.

El receptor atenderá la entrada y persistencia. El worker ejecutará trabajos durables, resolverá reglas y gestionará reintentos. El panel consultará la API. El simulador y UniFi entregarán observaciones al mismo contrato interno mediante rutas y permisos diferenciados.

### 8.4 Dónde se ejecuta

- Desarrollo: laptop del laboratorio, con los servicios de aplicación en contenedores cuando resulte viable.
- Piloto: VM o equipo dedicado del colegio, preferiblemente sobre un entorno Linux operado por TI, con energía protegida y respaldos.
- El gateway ejecuta Protect; no se propone instalar allí FastAPI ni PostgreSQL.
- Una instalación en una sola máquina es un punto de fallo. Docker Compose no proporciona alta disponibilidad por sí mismo.
- Si falla Internet, el panel y la recepción local deberán seguir funcionando sin depender de recursos web externos. La integración remota quedará pendiente.
- Si falla el receptor o Protect, no se garantizará recuperar eventos hasta demostrar un mecanismo del origen. Se declarará el período afectado y se recurrirá al procedimiento manual.

## 9. Stack y alternativas

| Componente | Propuesta | Motivo | Compromiso |
|---|---|---|---|
| Frontend | React y TypeScript con Vite | Panel interactivo y contratos tipados. | Mantener rutas, datos, permisos de interfaz y dependencias. |
| API | Python y FastAPI | Validación explícita, API documentada e integración por eventos. | Completar usuarios, persistencia, autorización y operación. |
| Dominio | Módulos Python | Reglas comprobables e independientes de UniFi. | Evitar acoplar reglas a rutas HTTP o payloads externos. |
| Datos | PostgreSQL | Relaciones, transacciones, restricciones y concurrencia. | Operar respaldo, restauración y mantenimiento. |
| Persistencia | SQLAlchemy y Alembic | Acceso a datos y evolución versionada del esquema. | Mantener migraciones revisadas. |
| Trabajo diferido | Worker Python y tablas persistentes | Reintentos sin depender solo de memoria. | Implementar reclamación, estados, recuperación y límites de reintento. |
| Despliegue | Docker Compose y proxy HTTPS | Entorno reproducible y entrada controlada. | Definir secretos, volúmenes, actualizaciones y recuperación. |

No es un stack perfecto ni obligatorio. Python no es un requisito del reconocimiento facial: en esta propuesta UniFi realiza esa tarea y el backend aplica reglas. FastAPI facilita validación y documentación de API. [Características de FastAPI](https://fastapi.tiangolo.com/features/), [despliegue en contenedores](https://fastapi.tiangolo.com/deployment/docker/).

Django puede ser preferible si se prioriza un administrador integrado para usuarios y catálogos. NestJS puede ser preferible si el equipo domina TypeScript y desea compartir lenguaje entre frontend y backend. Confirmar quién mantendrá el producto antes de cerrar la selección. [Django](https://docs.djangoproject.com/en/5.2/intro/overview/), [NestJS](https://docs.nestjs.com/).

PostgreSQL será la base propuesta desde el prototipo para comprobar restricciones y concurrencia con el motor previsto para el piloto. SQLite podría servir para una demostración aislada; no será la referencia del comportamiento concurrente. MySQL también sería viable; no se identificó una necesidad de MongoDB, DynamoDB o una base vectorial para el MVP.

La unicidad y las transacciones respaldarán la coherencia de marcas simultáneas. JSONB se usará para metadatos variables seleccionados; las claves y reglas de asistencia tendrán columnas estructuradas. JSONB no conserva una copia byte a byte del mensaje; si una evidencia necesita esa fidelidad, deberá definirse un mecanismo separado y protegido. [Restricciones](https://www.postgresql.org/docs/current/ddl-constraints.html), [transacciones](https://www.postgresql.org/docs/current/tutorial-transactions.html), [JSONB](https://www.postgresql.org/docs/current/datatype-json.html).

## 10. AWS y evolución híbrida

### 10.1 Decisión inicial

Desarrollar y validar primero en local. La cantidad de alumnos, concurrencia, equipo operador y presupuesto siguen sin conocerse. No fijar capacidad, costo mensual ni SLA antes del levantamiento y las mediciones.

### 10.2 Opciones de alojamiento

| Opción | Uso previsto | Consideración |
|---|---|---|
| Local | Primera instalación y continuidad dentro de la LAN. | Requiere operación del equipo y recuperación local. |
| Híbrida | Operación local con consultas, respaldo o administración central. | Requiere sincronización explícita y límites de autoridad. |
| Central en AWS | Producto centralizado o varias instituciones. | El corte de Internet exige captura durable local y estados provisionales definidos. |

Si se centraliza la aplicación, una ruta posible es ECS Fargate para API y worker, RDS PostgreSQL para datos y S3/CloudFront para archivos estáticos del frontend. No implica que debamos provisionar esos servicios ahora. RDS ofrece mecanismos administrados de respaldo y disponibilidad. [RDS PostgreSQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_PostgreSQL.html).

Lambda es una alternativa para tareas breves y recepción orientada a eventos. Fargate encaja con contenedores y procesos persistentes. Serverless no elimina la necesidad del componente local, de la base persistente ni del diseño de reintentos. [Comparativa de AWS](https://docs.aws.amazon.com/decision-guides/latest/decision-guides/fargate-or-lambda.html).

Si más adelante se usa SQS, se mantendrá la idempotencia: las colas estándar pueden entregar mensajes repetidos. [Semántica de entrega de SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html).

### 10.3 Autoridad de los datos

Dentro de nuestra solución, el servicio local será inicialmente el único escritor de la asistencia operativa. Una copia central de consulta no modificará registros de manera independiente. La autoridad del sistema escolar sobre la asistencia académica oficial debe acordarse con Trener antes de integrar.

No se propone replicación bidireccional automática de bases. La sincronización usará identificadores, versiones y estados de entrega. Si se habilitan correcciones remotas, deberán pasar por el servicio responsable y su auditoría.

Una futura oferta multiinstitución requerirá aislamiento comprobado en autenticación, consultas, trabajos, archivos y respaldos. Agregar institution_id a las tablas no basta para declarar que existe un SaaS seguro.

## 11. Módulos y funcionalidades

| Módulo | Funciones mínimas |
|---|---|
| Institución y dispositivos | Sede, puerta, cámara, zona y estado operativo. |
| Alumnos | Código único, datos mínimos, matrícula, sección y vigencia. |
| Identidades | Asociación aprobada, origen, vigencia, desactivación y cambios. |
| Calendarios | Días lectivos, jornadas, ventanas de ingreso y excepciones. |
| Eventos | Recepción, normalización, deduplicación, rechazo y trazabilidad. |
| Asistencia | Evaluación de ingreso, primera marca válida, tardanza y sin marca. |
| Revisión | Desconocidos, ambigüedades y confirmación o rechazo autorizado. |
| Correcciones | Registro manual y rectificaciones con motivo e historial. |
| Integraciones | CSV, conector escolar, confirmaciones y reintentos. |
| Acceso y auditoría | Usuarios, roles, alcance institucional y registro de acciones. |
| Operación | Salud, retrasos, fallos de procesamiento y períodos sin observación confiable. |
| Simulación | Escenarios deterministas, eventos de prueba y fallos controlados. |

Pantallas iniciales: resumen diario; asistencia por sección; revisión; detalle del alumno; explorador de eventos; alumnos y horarios; dispositivos y estado; exportaciones e integración; simulador de desarrollo.

Roles propuestos: administrador técnico, administrador escolar, operador, supervisor y consulta/auditoría. Definir con Trener quién puede asociar identidades, aceptar marcas, corregir, exportar y consultar evidencia. Las restricciones se aplicarán en el backend, además de la interfaz.

## 12. Modelo de datos y contrato interno

### 12.1 Entidades propuestas

| Entidad | Contenido y criterio |
|---|---|
| institutions, sites, access_points | Contexto institucional, sede y acceso. Primera instalación para un colegio. |
| students, enrollments | Código escolar único por institución y matrícula vigente. No usar el nombre como clave. |
| devices | Identificador de cámara, origen y asociación a acceso. |
| identity_links | Identidad externa, alumno, origen, período de validez, aprobación e historial. |
| calendars, attendance_sessions, rule_versions | Días, jornadas y reglas con versión. |
| observations | Observación normalizada, origen y metadatos mínimos. |
| ingestion_receipts | Intentos de recepción y correlación, incluidos reenvíos. |
| movements | Ingreso u otro movimiento comprobado; dirección indeterminada cuando corresponda. |
| attendance_records | Resultado único por alumno y sesión de asistencia. |
| review_cases | Motivo, evidencia disponible, responsable y resolución. |
| corrections, audit_entries | Cambios autorizados y referencias al estado anterior. |
| processing_jobs, integration_outbox | Trabajo durable, intentos, errores y confirmaciones externas. |

Las denominaciones anteriores corresponden al modelo completo propuesto. La primera migración implementa cinco tablas: students, identity_links, attendance_sessions, observations y attendance_records. El resto sigue pendiente. El recorte y sus límites se explican en README.md.

### 12.2 Invariantes

- Una asistencia vigente por alumno, institución y sesión de asistencia. Una sesión representa la jornada o ámbito aprobado, no simplemente cualquier intervalo de detección.
- Varias observaciones pueden respaldar la misma asistencia.
- Las asociaciones de identidad deben ser inequívocas y versionadas. Una modificación no reinterpretará silenciosamente el historial.
- Los movimientos de salida y reingreso no crearán una segunda asistencia de ingreso para la misma sesión.
- Separar estado de evaluación, resultado de asistencia y estado de entrega externa.
- Guardar tiempos con zona, normalizados a UTC; resolver calendario y fecha escolar en America/Lima.
- Conservar occurred_at y received_at. Una hora de recepción no sustituye silenciosamente una hora de ocurrencia faltante o inválida.
- Una corrección aprobada tendrá precedencia explícita; un evento tardío no la deshará automáticamente.

### 12.3 Ejemplo de contrato interno

El siguiente objeto es un diseño para nuestra aplicación. No es un payload real ni un contrato oficial de UniFi.

```json
{
  "schema_version": 1,
  "observation_id": "UUID_GENERADO_POR_LA_APLICACION",
  "source": "simulator",
  "environment": "development",
  "source_event_id": null,
  "institution_id": "DEMO",
  "device_id": "CAM_DEMO_01",
  "occurred_at": "2026-10-30T12:40:00Z",
  "received_at": "2026-10-30T12:40:01Z",
  "kind": "face_recognition_candidate",
  "external_identity_ref": "IDENTIDAD_FICTICIA_01",
  "direction": "undetermined",
  "confidence": null,
  "is_simulated": true
}
```

El receptor asignará contexto institucional y de dispositivo desde credenciales y configuración confiables. No aceptará esos campos sin comprobación por venir en un cuerpo HTTP. Los campos opcionales permanecerán ausentes o nulos cuando el origen no los proporcione. No inventar puntuaciones, identidad, dirección ni identificadores.

El código del alumno se resolverá mediante el catálogo autorizado, no mediante el nombre observado ni un student_id arbitrario enviado por un cliente.

## 13. Reglas operativas iniciales

**Decisión del primer entregable — alcance del registro diario.** Se toma como base el ingreso por el portón, donde se prevé instalar dos cámaras. El portal mostrará «Ingreso al colegio». La presencia en clase y la confirmación del docente quedan fuera de este entregable; se evaluarán si el colegio las solicita. El ingreso por el portón no acredita presencia en el aula.

**Decisión del primer entregable — una marca por jornada.** Se registra una sola marca por alumno y jornada, con la hora del primer ingreso válido. Los reingresos y las observaciones adicionales no crean otra marca. El usuario confirmó que ambas cámaras cubrirán la entrada del mismo portón desde ángulos distintos. Se propone adoptarlas en la misma consola Protect, identificar cada cámara por su ID y asociar ambas al mismo acceso y receptor. La restricción de unicidad por alumno y jornada en PostgreSQL protege incluso ante observaciones simultáneas o registro manual concurrente. En el piloto se comprobarán el encuadre y los datos de los eventos para distinguir un ingreso de un rostro visible sin cruce.

**Decisión del primer entregable — tolerancia de ingreso.** El colegio configura la hora oficial de ingreso y los minutos de tolerancia desde Gestión del colegio. Se permiten cero minutos. El primer ingreso válido es puntual hasta la hora límite inclusive (hora oficial más tolerancia) y se clasifica como tardanza después de ese límite. En ambos casos se conserva la hora real. Por ejemplo, con hora oficial 08:00 y tolerancia de 5 minutos, a las 08:05:00 es puntual y a las 08:05:01 es tardanza. Los valores reales quedan pendientes de confirmación con el colegio.

**Decisión del primer entregable — hora de ingreso y registro manual.** La hora del ingreso válido determina puntualidad o tardanza. Trener asigna la hora de registro al guardar la marca. Un operador autorizado puede completar un ingreso faltante si verifica la hora y anota cómo la verificó. Si no se puede verificar la hora, el alumno sigue «Sin marca». Si una marca automática parece errónea, se señala «En revisión» y se conserva el dato original, sin habilitar la edición directa de su hora.

**Decisión del primer entregable — padrón oficial.** Gestión Académica determina la matrícula anual y la fecha efectiva de altas y retiros. La lista diaria de Trener usa la matrícula vigente para la fecha consultada y conserva el historial previo. El operador de asistencia no modifica la matrícula. Las deudas o pagos no determinan el estado desde Trener; se aplica el estado oficial comunicado por el colegio.

**Pendiente: mecanismo de actualización del padrón.** Para el primer entregable se propone importar archivos del padrón oficial con código institucional, año, estado y fechas de vigencia. Una omisión en un archivo no equivale a un retiro: el cambio debe venir explícito o confirmarse con Gestión Académica. Si existe un sistema escolar con una API adecuada, se podrá sincronizar esa misma información. El mecanismo se definirá al conocer qué puede proporcionar el colegio.

| ID | Situación | Comportamiento propuesto |
|---|---|---|
| R01 | Primer ingreso elegible | Crear propuesta o marca local aceptada según el modo operativo. |
| R02 | Repetición del mismo alumno | Conservar la observación y mantener una sola asistencia. |
| R03 | Dos cámaras simultáneas | Resolver la misma sesión con restricción de unicidad y operación transaccional. |
| R04 | Reenvío del mismo evento | Registrar la recepción y evitar repetir efectos. |
| R05 | Rostro desconocido | Abrir caso de revisión sin asignar un alumno. |
| R06 | Identidad conocida sin asociación escolar | Mantener pendiente; no mapear automáticamente por nombre. |
| R07 | Asociación ambigua, homónimos o identidad compartida | Bloquear automatización y solicitar resolución autorizada. |
| R08 | Alumno inactivo o sin matrícula vigente | Rechazar como marca automática y revisar el catálogo. |
| R09 | Alumno sin ingreso válido registrado | Mostrar «Sin marca» en la lista del día para revisión. El primer entregable no declara ausencias automáticamente. |
| R10 | Hora fuera de ventana, feriado o jornada distinta | Guardar la observación y aplicar excepción configurada. |
| R11 | Zona o dirección sin ingreso comprobado | No declarar ingreso solo por presencia facial. Validar contexto o revisar. |
| R12 | Identidad dudosa o contradictoria | Enviar a revisión. Usar confianza únicamente si se homologa su significado y disponibilidad. |
| R13 | Evento tardío o fuera de orden | Reconciliar la primera llegada válida y la tardanza con trazabilidad y límites configurados. |
| R14 | Hora inválida o reloj desincronizado | Marcar incidencia temporal y evitar una decisión automática no sustentada. |
| R15 | Cámara, Protect o receptor caído | Declarar período degradado, alertar al operador y habilitar alternativa manual. |
| R16 | Sistema escolar indisponible | Conservar entrega pendiente y reintentar sin duplicar efectos. |
| R17 | Identificación errónea confirmada | Rectificar la asistencia afectada, revisar la identidad de origen y conservar auditoría. |
| R18 | Salida o reingreso futuro | Registrar movimiento según política futura, sin duplicar la asistencia inicial. |
| R19 | Ingreso faltante verificado | Permitir que un operador autorizado registre el ingreso. Conservar la hora de ingreso, la hora de registro, el autor y cómo se verificó. |
| R20 | Prueba simulada | Mantenerla separada de marcas reales y de cualquier integración oficial. |

La deduplicación tiene dos niveles. En el nivel técnico se utilizará source_event_id cuando exista y se haya demostrado su unicidad dentro del origen. Si falta, un fingerprint podrá señalar posibles duplicados, pero no deberá descartar observaciones legítimas de forma irreversible. En el nivel de negocio, la unicidad de la asistencia impedirá dos marcas para el mismo alumno y sesión.

No se fijará una ventana arbitraria de segundos como única defensa. Una persona puede aparecer varias veces, reingresar o ser observada por dos cámaras. Tampoco se fijará un umbral de confianza inventado.

La falsa identificación es el riesgo principal: si Protect informa una identidad incorrecta como válida, nuestras reglas pueden no descubrirlo. Varias coincidencias del mismo origen no constituyen verificación independiente. El piloto debe medirlo con observación humana. No se presuponen capacidades de prueba de vida o resistencia a fotografías y pantallas.

## 14. Recepción durable y procesamiento

1. Autenticar el origen, limitar tamaño y validar estructura y dispositivo.
2. Registrar la observación o el rechazo controlado según política. Un mensaje malformado no debe ocasionar pérdida de trazabilidad ni exposición de secretos.
3. Confirmar una recepción válida después del commit persistente. Si no puede persistirse, devolver fallo; la reacción del emisor debe comprobarse.
4. Ejecutar el trabajo mediante worker, con reclamación exclusiva, recuperación tras caída y límites de reintento.
5. Resolver identidad, matrícula, sesión, contexto y versión de reglas.
6. Guardar decisión y, si corresponde, asistencia y entrega pendiente en una transacción.
7. Enviar la integración y conservar confirmación o incertidumbre de entrega.
8. Permitir revisión de errores permanentes y reejecución autorizada.

La entrega pendiente seguirá el patrón transactional outbox. Evita separar la escritura de la asistencia de la constancia de su futura notificación. No garantiza por sí sola efectos únicos en el sistema destino. [Patrón de AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).

Para la API escolar se necesitará clave idempotente, consulta de conciliación o una política acordada para respuestas inciertas. Un timeout después de que el destino haya registrado la marca no debe provocar un reintento ciego que la duplique.

No usar tareas solamente en memoria como respaldo de entregas críticas. Las tablas de trabajos deberán conservar estado, intentos, próximo intento, arrendamiento temporal, último error saneado y correlación. Procesamiento, revisión y entrega externa tendrán estados independientes.

## 15. Pruebas simuladas y cámara real

### 15.1 Qué significa simulación

El simulador genera observaciones ficticias para probar nuestra aplicación. No se propone otra cámara ni un reconocimiento facial alternativo. Los datos sintéticos no se presentarán como resultados de Protect.

Escenarios iniciales: primer ingreso; diez detecciones del mismo alumno; dos cámaras simultáneas; desconocido; identidad sin asociación; evento repetido; mensaje inválido; reloj incorrecto; evento atrasado; API escolar caída; reinicio del worker; identificación equivocada descubierta y corregida por un operador.

La simulación comprueba decisiones, integridad y recuperación del software. No mide exactitud facial, ni demuestra que el sistema detectará por sí mismo una identidad equivocada. Simular el descubrimiento de un error prueba el procedimiento de corrección.

### 15.2 Qué hacemos ahora con la G6 Turret

- Documentar la reproducción efectiva en VLC sin copiar la URL con token.
- Revisar estabilidad, encuadre, luz frontal, contraluz, movimiento, distancia y oclusiones.
- Usar adultos voluntarios autorizados para ensayos de condiciones ópticas.
- Evaluar una grabación corta con FFmpeg si resulta necesaria y autorizada; su ejecución aún está pendiente.
- Medir video por separado de los eventos. No inferir reconocimiento porque se vea un rostro.
- Si se explora OpenCV, etiquetarlo como investigación independiente; no será un sustituto de la homologación de Protect.

Puede mostrarse video real junto al panel de ensayo, pero los eventos simulados tendrán señalización explícita y datos separados. La previsualización web del stream es opcional: necesitaría una solución compatible con el navegador y no es condición del primer hito.

### 15.3 Después de instalar almacenamiento

1. Confirmar pieza, SSD y montaje conforme al fabricante; respaldo y ventana de mantenimiento.
2. Verificar disco reconocido, estado utilizable y necesidad de inicialización antes de cualquier formato destructivo.
3. Registrar versiones finales, hora y configuración.
4. Confirmar que Protect permita configurar grabación y eventos. Detection Only es una opción documentada, a elegir según el ensayo. [Modos de grabación](https://help.ui.com/hc/en-us/articles/27723320017815-UniFi-Protect-Recording-Modes-Schedules).
5. Comprobar una primera detección facial con un adulto autorizado.
6. Confirmar que una identidad de prueba queda guardada y asociada en una aparición posterior.
7. Crear una alarma y capturar un POST real de forma local y protegida.
8. Homologar campos, autenticación, multiplicidad, tiempos, recuperación y limitaciones.
9. Implementar el adaptador y repetir las pruebas del motor con eventos reales.
10. Si no hay identidad estable o datos suficientes, limitar automatización y evaluar otras interfaces documentadas o un mecanismo alternativo de marcación.

## 16. Seguridad, privacidad y gobernanza

Durante desarrollo se utilizarán alumnos ficticios. Las pruebas biométricas se limitarán inicialmente a adultos informados y autorizados. El uso institucional de estudiantes requiere revisión de finalidad, base habilitante, proporcionalidad, información, retención, derechos y alternativa no biométrica por los responsables de Trener.

Los documentos de referencia citan la Ley peruana 29733 y el D.S. 016-2024-JUS. Este plan no determina su cumplimiento ni sustituye la evaluación legal aplicable al despliegue. La consulta normativa y las decisiones institucionales se deberán registrar antes del piloto con alumnos.

Controles previstos:

- Autenticación y autorización en backend, mínimo privilegio y separación de funciones.
- Verificar qué autenticación soporta el webhook real; usar controles de red complementarios. No suponer que Protect firma mensajes.
- TLS correctamente validado y acceso administrativo por canales autorizados.
- No publicar directamente cámara, base de datos ni puertos de video en Internet.
- Secretos fuera del código, logs, CSV y repositorio; archivos de ejemplo sin valores reales.
- Revisar y rotar tokens de video o invitaciones expuestos según el antecedente documental, sin asumir que ya se hizo.
- No crear un repositorio de fotos, embeddings o video en la aplicación sin necesidad aprobada.
- Identificadores asociados a alumnos siguen siendo datos personales aunque no incluyan fotografías.
- Retención separada para observaciones, metadatos originales, revisiones, asistencias y respaldos.
- Evidencia con acceso controlado; referencias y hash cuando proceda según el uso, sin atribuir validez forense automática.
- Respaldos protegidos, prueba de restauración y procedimiento ante incidentes.
- Alternativa manual equivalente. Una falla biométrica no debe impedir el ingreso físico.
- Evaluar acceso local cuando no haya Internet: una dependencia exclusiva de autenticación en nube podría impedir la operación. No resolverlo desactivando permisos.

## 17. Hoja de ruta de implementación

Las fases indican dependencias y criterios de salida. No representan fechas comprometidas. Las duraciones y responsables nominales se definirán al conocer disponibilidad, equipo y acceso a Trener.

### Prioridad del entregable mínimo y del piloto facial

La Fase 5 está parcialmente validada: Protect reconoce un rostro y Trener recibe y guarda el aviso. Quedan pendientes el enrolamiento a una escala manejable, la asociación fiable con el padrón y la prueba de ingreso. En paralelo, se pueden completar los componentes mínimos de las Fases 2 y 3 con datos ficticios.

1. **Entregable mínimo de ingreso:** conectar un padrón de prueba a PostgreSQL y preparar «Ingreso de hoy» para un portón y una jornada. Un operador autorizado puede registrar un ingreso faltante verificado. El sistema aplica matrícula vigente, hora de ingreso, tolerancia, una sola marca por jornada y trazabilidad del origen. «Sin marca» nunca equivale a ausencia automática. Validar el recorrido completo, incluyendo reinicio y dos intentos simultáneos para el mismo alumno.
2. **Prueba de viabilidad facial:** con adultos autorizados, ensayar el enrolamiento desde una captura de la G6 Turret y medir el tiempo por persona. Confirmar que una referencia de perfil verificable llega en cada reconocimiento por un canal soportado común, sin una alarma por alumno. Usar dos personas y reconocimientos repetidos para distinguir el ID de perfil del ID de evento o de la condición. Si no hay un canal común, mantener la cámara como evidencia complementaria y evaluar una credencial o un lector de acceso compatible para el registro rápido. Ver [alcance de la G6 Turret](docs/ALCANCE_G6_TURRET_ASISTENCIA.md).
3. **Prueba de portón y escala:** comprobar que el reconocimiento corresponde a un cruce de entrada con casos de salida, tránsito sin ingreso, dos personas juntas y observación por ambas cámaras. Operar primero en paralelo con un registro de referencia, sin crear marcas oficiales. Medir tiempo de enrolamiento, alumnos por minuto en el pico, espera/cola, falsas identificaciones, omisiones, duplicados y respuesta ante caída. Acordar los criterios de aceptación con el colegio a partir del flujo real de llegada y de una alternativa no biométrica disponible.

### Fase 0 Levantamiento y decisiones de base

Trabajo posible ahora.

- [ ] Confirmar contacto de TI, operaciones y responsable institucional.
- [ ] Identificar sistema escolar y proveedor; confirmar si existió huella y qué datos pueden recuperarse legítimamente.
- [ ] Levantar horarios, calendarios, matrícula, sedes, puertas y flujo máximo.
- [ ] Definir qué constituye ingreso y cómo se revisa sin marca.
- [ ] Confirmar responsables de desarrollo y mantenimiento; cerrar stack.
- [ ] Documentar decisiones, riesgos y criterios de aceptación.

Entregable: alcance y reglas iniciales, pendientes identificados y contrato interno versión 1. Puede iniciarse el prototipo con supuestos explícitos sin inventar respuestas institucionales.

### Fase 1 Base técnica y recorrido completo

Trabajo posible ahora.

- [x] Crear estructura del repositorio, configuración y documentación de arranque.
- [x] Implementar API, frontend, PostgreSQL y migraciones.
- [x] Preparar catálogo ficticio y primera sesión de asistencia.
- [x] Crear ingesta simulada, persistencia y worker mínimo.
- [x] Obtener una primera marca visible con explicación de su origen.
- [x] Separar secretos y datos de ensayo, con base independiente para pruebas automatizadas. La preparación de un entorno productivo continúa pendiente.

Criterio de salida: desde un entorno limpio se puede iniciar la aplicación, emitir un evento ficticio, consultar su decisión y conservarlo después de un reinicio.

### Fase 2 Reglas y concurrencia

Trabajo posible ahora; reglas institucionales definitivas pendientes.

- [ ] Aplicar matrícula, jornada, horario y contexto de ingreso.
- [ ] Implementar unicidad de asistencia y deduplicación técnica.
- [ ] Manejar simultaneidad, eventos atrasados y hora inválida.
- [ ] Conservar versiones de reglas y asociaciones de identidad.
- [ ] Implementar trabajos durables, reintentos y recuperación.
- [ ] Automatizar pruebas de los invariantes de negocio.

Criterio de salida: diez observaciones y dos cámaras concurrentes producen una sola asistencia; los eventos fuera de orden y reinicios mantienen resultados coherentes.

### Fase 3 Operación y correcciones

Trabajo posible ahora.

- [ ] Construir panel diario, eventos y revisión.
- [ ] Implementar roles y autorización por operación.
- [ ] Permitir registro manual y corrección con motivo.
- [ ] Separar sin marca, pendiente y ausencia institucional.
- [ ] Probar el descubrimiento y la rectificación de una falsa identificación.
- [ ] Probar exportación CSV de ensayo y auditoría.

Criterio de salida: un operador puede resolver un caso; usuarios sin permiso no pueden corregir ni exportar; se conserva el historial.

### Fase 4 Preparación del laboratorio y almacenamiento

Ensayos de video posibles ahora; eventos nativos dependientes del hardware y la configuración.

- [ ] Documentar VLC y realizar pruebas ópticas con adultos autorizados.
- [ ] Confirmar pieza de conexión, bandeja y SSD compatible.
- [ ] Coordinar instalación, respaldo y ventana de mantenimiento.
- [ ] Verificar hardware, configuración, detección e identificación por etapas.

Criterios sucesivos: A1 disco reconocido; A2 eventos configurables; A3 detección real; A4 identidad asociada. No avanzar una etapa como si la anterior estuviera aprobada.

### Fase 5 Homologación de UniFi

Dependencia: eventos reales disponibles.

- [ ] Capturar payloads saneados de identidades conocidas y desconocidas.
- [ ] Registrar versiones, campos opcionales y semántica temporal.
- [ ] Comprobar autenticación, reenvíos y efectos de supresión de alarmas.
- [ ] Evaluar identificador estable y asociaciones sin ambigüedad.
- [ ] Implementar adaptador versionado y detección de formato incompatible.
- [ ] Ejecutar reglas con datos reales y revisión humana.

Criterio A5: evento realmente integrable y asociación verificable. Si no se cumple, documentar la limitación y revisar la viabilidad del automatismo.

### Fase 6 Integración institucional

Dependencia: conocer el sistema escolar. Puede prepararse un destino simulado antes.

- [ ] Definir catálogo de intercambio, responsables y autoridad de cada sistema.
- [ ] Validar API o formato de importación admitido.
- [ ] Implementar outbox, confirmación e idempotencia o conciliación.
- [ ] Probar fallas antes y después de un commit remoto.
- [ ] Definir cómo se propagan correcciones y registros manuales.

Criterio de salida: cada marca de ensayo es rastreable hasta confirmación o pendiente explícito, sin duplicación por reintentos.

### Fase 7 Piloto observado y decisión

Dependencias: autorización institucional, operación preparada y alcance de participantes aprobado.

- [ ] Levantar condiciones del acceso real y configurar cámara.
- [ ] Ejecutar marcas de ensayo paralelas a una referencia humana.
- [ ] Medir falsas identidades, omisiones, demoras y revisión manual.
- [ ] Ensayar cortes de Internet, reinicios y alternativa manual.
- [ ] Revisar métricas y decidir continuidad, ajustes o rechazo del enfoque.

Criterio de salida: decisión documentada de dirección, TI y responsables aplicables. Las marcas de ensayo no pasarán automáticamente a oficiales.

### Fase 8 Puesta en operación

- [ ] Definir SLA, horario de soporte, RPO y RTO.
- [ ] Preparar equipo definitivo, protección eléctrica y restauración probada.
- [ ] Configurar acceso, retención, monitoreo y alertas.
- [ ] Capacitar operadores y documentar contingencia y correcciones.
- [ ] Ejecutar despliegue gradual con posibilidad de volver al registro manual.
- [ ] Establecer revisión periódica de errores, identidades y permisos.

## 18. Organización propuesta del repositorio

La siguiente estructura representa la organización objetivo. En la primera entrega ya existen backend, frontend, scripts y docs. El backend usa archivos pequeños para dominio, servicios y modelos; los submódulos y adaptadores del árbol se crearán cuando se implementen esas responsabilidades.

```text
trener-asistencia-ia/
  PLAN_IMPLEMENTACION.md
  README.md
  compose.yaml
  .env.example
  backend/
    app/
      api/
      domain/
        students/
        identities/
        attendance/
        reviews/
      adapters/
        unifi/
        simulator/
        school/
      persistence/
      workers/
      security/
    migrations/
    tests/
  frontend/
    src/
      features/
      components/
      api/
  infra/
  docs/
    decisions/
    contracts/
    operations/
```

La ubicación exacta podrá ajustarse. Lo esencial será separar el dominio de asistencia de los formatos y clientes externos, y compartir las reglas entre API y worker.

## 19. Verificación y criterios de aceptación

### 19.1 Pruebas de software

- Pruebas unitarias de reglas, tiempos, vigencia y prioridad de correcciones.
- Pruebas de integración sobre PostgreSQL real para unicidad y transacciones.
- Pruebas concurrentes con varias cámaras y reenvíos.
- Fallos controlados al confirmar, procesar y entregar registros.
- Pruebas de autorización, aislamiento del entorno de ensayo y auditoría.
- Recorrido completo de simulación, revisión, corrección y exportación.
- Arranque desde cero, migraciones, respaldo y restauración.

### 19.2 Matriz mínima de demostración

| Caso | Resultado requerido |
|---|---|
| Primera observación elegible | Marca de ensayo vinculada a alumno, jornada y regla. |
| Diez repeticiones | Una asistencia con observaciones relacionadas. |
| Dos entradas simultáneas del mismo alumno | Una asistencia, sin carreras de escritura. |
| Desconocido o ambigüedad | Caso pendiente sin asignación inventada. |
| Evento anterior recibido después | Reconciliación trazable de hora y resultado. |
| Reinicio del worker | Recuperación del trabajo persistido. |
| API confirma pero la respuesta se pierde | Conciliación o idempotencia que evite efectos duplicados. |
| Identidad equivocada descubierta | Corrección autorizada conservando el historial. |
| Corte de Internet con servicios locales disponibles | Registro y panel local operativos; entrega remota pendiente. |
| Caída de captura sin recuperación demostrada | Incidencia y contingencia, sin inventar observaciones. |
| Evento simulado | Sin acceso a integración oficial. |
| Usuario sin permiso | Operación protegida rechazada y trazable según política. |

### 19.3 Métricas del piloto

- Proporción de ingresos elegibles identificados respecto de la referencia humana.
- Número y tasa de atribuciones a una identidad incorrecta.
- Tasa de omisiones, desconocidos y revisión manual.
- Duplicados de eventos y duplicados de asistencia, medidos por separado.
- Latencia entre ocurrencia, recepción, decisión y confirmación externa, con P50/P95.
- Disponibilidad, períodos sin cobertura y retraso del trabajo pendiente.
- Tiempo y resultado de corrección y recuperación.

El informe Trener planteó como metas tentativas cero atribuciones incorrectas en la muestra, al menos 95% de ingresos elegibles identificados y P95 de evento a registro de hasta cinco segundos. Son antecedentes para discutir, no requisitos aprobados ni garantías del fabricante. La ausencia de errores en una muestra tampoco demuestra riesgo nulo.

La carga sintética medirá nuestra aplicación; no certificará la capacidad de reconocimiento de Protect ni el flujo físico de estudiantes. El tamaño de muestra, la ráfaga de ensayo y los umbrales se acordarán tras conocer el volumen real.

## 20. Riesgos, dependencias y costos

| Riesgo o dependencia | Efecto | Tratamiento |
|---|---|---|
| Pieza o SSD incompatible | Persiste el bloqueo del laboratorio. | Confirmar referencia y montaje antes de instalar. |
| Evento sin identidad integrable | No puede automatizarse una marca inequívoca. | Homologación temprana y alternativa manual o de credencial. |
| Falsa identificación confiada | Asistencia asignada a otro alumno. | Modo observado, medición, revisión y corrección. |
| Pérdida de eventos | Marcas incompletas. | Persistencia local, monitoreo y validación de recuperación del origen. |
| Sistema escolar desconocido | Cambios en contrato y entrega. | Conector independiente y CSV de ensayo. |
| Tránsito e iluminación desconocidos | Exactitud insuficiente. | Levantamiento y prueba óptica presencial. |
| Diferencia G6 Turret y G6 Pro Bullet | Resultados del laboratorio no transferibles. | Repetir validación con equipo y entorno finales. |
| Un solo equipo local | Interrupción ante falla del host. | Respaldo, restauración, contingencia y disponibilidad según el riesgo acordado. |
| Cambios de versión en Protect | Formato o comportamiento incompatible. | Registrar versiones, probar actualizaciones y alertar por contrato desconocido. |
| Complejidad prematura | Retraso y mayor carga de operación. | Aplicación modular y ampliación sustentada por mediciones. |
| Falta de gobernanza de datos | Tratamiento no aprobado o exposición. | Revisión institucional, minimización, permisos y retención. |

El informe del 23/10/2026 consigna US$ 2,636 como subtotal histórico de UDM-Pro, switch Pro Max 48 PoE y dos G6 Pro Bullet. No es una cotización vigente ni el costo total de este proyecto. Excluye, entre otros, almacenamiento, servidor, UPS, cableado, importación, impuestos, integración y mantenimiento. No se ha recotizado durante esta planificación.

El dimensionamiento y presupuesto deberán separar laboratorio, hardware de producción, desarrollo, operación local, eventual AWS, soporte y reposición. El switch de 48 puertos solo se justificará dentro del alcance de red confirmado. También deberá decidirse si conviene gateway o NVR dedicado sin alterar innecesariamente la red existente.

## 21. Preguntas pendientes y responsables sugeridos

| Tema por resolver | Responsable sugerido |
|---|---|
| Alumnos, sedes, puertas y ráfaga de ingreso | Operaciones de Trener. |
| Horarios, tolerancias, excepciones y ausencia oficial | Administración escolar. |
| Sistema actual, antecedente de huella y API/importación | TI de Trener y proveedor escolar. |
| Código único y catálogo vigente | Administración escolar y TI. |
| Criterio observable de ingreso y futura dirección | Operaciones y equipo técnico. |
| Pieza de conexión M.2, SSD y montaje | Responsable del laboratorio. |
| Payload, identidad y reenvíos de Protect | Equipo de integración. |
| Revisión de datos personales y participantes del piloto | Dirección y responsables de privacidad/asesoría. |
| Responsabilidad de mantener la aplicación | Trener y equipo proveedor. |
| Fuente oficial de asistencia y política de correcciones | Dirección, administración y TI. |
| Disponibilidad, recuperación y presupuesto | TI, dirección y proveedor. |

## 22. Punto de inicio y entregable inmediato

El primer hito se completó: alumno ficticio, jornada de ensayo y evento simulado que produce una marca persistida y visible. Se verificaron repeticiones, concurrencia y excepciones básicas. El siguiente trabajo debe ampliar el modelo institucional y los permisos/correcciones; la conexión de eventos reales depende de homologar Protect.

Lista de arranque:

- [x] Adoptar el stack recomendado para el prototipo. La confirmación del equipo mantenedor sigue pendiente.
- [x] Especificar el recorte inicial de entidades, restricciones y contrato de ensayo.
- [x] Crear el entorno local y la primera migración.
- [x] Construir la recepción simulada y la vista de resultado.
- [x] Demostrar una sola asistencia ante repeticiones y simultaneidad.
- [ ] Continuar ensayos de video con la G6 Turret y documentar el avance de almacenamiento.

La aplicación actual implementa el recorte descrito, pero no declara aprobado el reconocimiento facial. La automatización oficial dependerá de evidencia de identidad, reglas institucionales, integración, calidad y operación aceptadas.

## 23. Registro de decisiones de planificación

| Decisión | Estado |
|---|---|
| Cubrir solo ingresos inicialmente | Confirmada por el usuario. |
| Preparar salidas y reingresos | Confirmada por el usuario. |
| Seguir utilizando la G6 Turret real | Parte del enfoque de laboratorio acordado en la conversación. |
| Simular eventos para desarrollar reglas mientras falta almacenamiento | Propuesta de implementación explicada; no sustituye validación facial. |
| FastAPI, React, TypeScript y PostgreSQL | Adoptado para la primera entrega. Revisar mantenimiento institucional antes de producción. |
| Aplicación modular con API y worker | Implementada en el prototipo local. |
| Operación local y evolución híbrida | Arquitectura recomendada; AWS aún no se provisiona. |
| Integración escolar desacoplada y CSV inicial | Propuesta ante el desconocimiento del sistema actual. |
| Sin compromiso de volumen, exactitud, fecha ni SLA | Pendiente de levantamiento y piloto. |

Actualizar este archivo al confirmar datos, cambiar decisiones o completar hitos. Registrar qué evidencia motivó cada actualización, especialmente ante cambios de firmware, hardware, contrato de eventos o alcance institucional.

## 24. Avance de la primera entrega

Actualización del 30/10/2026. El laboratorio de software puede iniciarse con scripts/setup.ps1 y scripts/start.ps1. El panel se publica en http://127.0.0.1:5173/ y la API documentada en http://127.0.0.1:8000/api/docs.

Implementado:

- React con TypeScript y vistas de asistencia, alumnos, eventos y aprendizaje.
- FastAPI con entrada estricta de mensajes simulados y rechazo de campos no admitidos.
- PostgreSQL 17 en Docker, volumen persistente y primera migración Alembic.
- Diez alumnos ficticios, nueve activos y uno inactivo, con identidades de ensayo.
- Jornadas configurables al crearlas; horario fijo después de su creación en esta fase.
- Persistencia antes de confirmar recepción y worker separado con transacciones cortas.
- Restricción única alumno/jornada, deduplicación por ID de mensaje y contador de reenvíos.
- Revisión pendiente para desconocido, inactivo, jornada ausente y horario no elegible.
- Conciliación de la primera hora válida ante eventos fuera de orden.
- Explicación por observación y guía que relaciona cada comportamiento con sus funciones.
- Scripts de preparación, arranque en segundo plano, parada y verificación.

Verificación: 13 pruebas automatizadas sobre reglas, API y PostgreSQL; compilación TypeScript/Vite; esquema sin diferencias pendientes; conservación de datos tras reiniciar PostgreSQL y servicios; recuperación de una observación guardada mientras el worker estaba detenido. Los detalles se registran en [VERIFICACION_FASE_1.md](docs/VERIFICACION_FASE_1.md).

Límites: no hay login ni roles productivos, resolución de revisión, correcciones autorizadas, historial completo de asociaciones, matrícula/calendario institucional, adaptador UniFi ni entrega al sistema escolar. Los servicios se publican solo en loopback y el entorno usa datos ficticios. La fuente de video y los eventos faciales de UniFi siguen en el estado de validación descrito por las capturas del usuario.

Evidencia adicional recibida durante el diagnóstico: la identidad Diegx aparece creada con foto; Recording & Storage muestra No Drives Found; Spatial Intelligence y Recording Settings de la G6 Turret solicitan un disco compatible para configurar los ajustes completos; la salida RTSPS está habilitada con el perfil de 1280 × 720 seleccionado. Estas capturas confirman la restricción de configuración en esta instalación, no que toda inferencia interna esté apagada.

La preferencia actual del usuario es continuar las verificaciones por comandos y pruebas, sin control de navegador ni de otras aplicaciones.

### Reorganización del frontend

Se reemplazó la composición inicial concentrada en App.tsx por una estructura de app, features y shared. App.tsx arranca el enrutador; app/routes.tsx declara las páginas; el layout conserva la estructura común; los hooks manejan consulta y simulación; shared/api concentra el transporte HTTP. Hay rutas reales para asistencia, alumnos, eventos y aprendizaje.

El diseño utiliza CSS propio, no Tailwind. Las siete pruebas de frontend y la compilación pasaron sin controlar el navegador. Los detalles se explican en [ARQUITECTURA_FRONTEND.md](docs/ARQUITECTURA_FRONTEND.md).

## 25. Decisiones posteriores y frontend por módulos

El usuario corrigió el orden de trabajo: antes de ampliar el backend, analizar el dominio, documentar casos y desarrollar el frontend. El laboratorio de la sección 24 se conserva como evidencia técnica, no como modelo definitivo del producto.

Decisiones actuales:

- Una institución (Trener), una sede. No implementar multitenencia ahora.
- Inicial, primaria y secundaria. Años, grados por nivel y secciones anuales diferenciados.
- Estudiante estable, matrícula anual y asignaciones a sección con fechas/historial.
- Horarios y calendario por grupo, sin presumir una única hora para todo el colegio.
- Ingreso regular automático con revisión de excepciones. Usuarios/responsables y políticas institucionales aún por confirmar.
- Separar «ingresó al colegio» de «asistió a una actividad». Talleres, salidas y reingresos requieren análisis posterior.
- «Sin marca» no equivale a ausente. Marca local y futura confirmación escolar son hechos separados.

La especificación y matriz de identificación, ingreso físico, situaciones académicas y fallos se mantienen en [REQUISITOS_Y_ESCENARIOS.md](docs/REQUISITOS_Y_ESCENARIOS.md). Incluye decisiones propuestas, alcance verificable y pendientes; no declara que se hayan cubierto todos los casos posibles ni que Trener haya aprobado esos procedimientos.

### Implementación de esta etapa

Ocho módulos navegables: organización escolar; estudiantes y matrículas; horarios y calendario; asistencia; revisión; cámaras y eventos; usuarios y permisos; reportes e integración. Una guía adicional explica la arquitectura y un laboratorio separado mantiene las pruebas técnicas anteriores.

El frontend permite crear año/grado/sección, matricular alumnos ficticios nuevos/existentes, trasladar sección con historial, crear plantillas/asignaciones de horario y excepciones del calendario, procesar observaciones simuladas, registrar ingreso manual, anular con motivo, resolver revisión y descargar CSV de ensayo. El detalle conserva referencias de observaciones y auditoría local.

Las reglas locales comprueban vigencia académica, asociación única y calendario, deduplican mensajes y marcas, y concilian llegada anterior. Este borrador usa una marca regular por matrícula/fecha. Los formularios rechazan cambios de contexto que afectarían marcas existentes; el procedimiento histórico completo se definirá antes del backend.

Los datos nuevos se guardan en localStorage con versión de esquema y datos ficticios. No se modificó el backend ni su esquema. `/laboratorio` conserva la API/worker/PostgreSQL anteriores, con otro padrón y otras marcas. El nuevo frontend no envía datos a esos endpoints ni a UniFi.

Usuarios/permisos es una configuración propuesta sin autenticación; integración escolar muestra estado sin conectar. Cámaras distingue habilitación de ensayo de conectividad real sin comprobar. No se guardan fotos ni plantillas biométricas ni se afirma haber validado reconocimiento.

Verificación: 48 pruebas de frontend aprobadas, compilación TypeScript/Vite aprobada y servidor local con respuesta HTTP 200. Las comprobaciones se realizaron por comandos/DOM de ensayo, sin controlar navegador ni aplicaciones. No se hizo revisión visual automatizada ni piloto real. Detalle en [VERIFICACION_FRONTEND_MODULOS.md](docs/VERIFICACION_FRONTEND_MODULOS.md).

La guía para aprender siguiendo archivos y acciones está en [GUIA_FRONTEND_MODULOS.md](docs/GUIA_FRONTEND_MODULOS.md). Próximo trabajo: revisar estos flujos con el usuario y confirmar políticas/catálogos con Trener; después definir contratos y migraciones, autorización de servidor, eventos reales UniFi y recepción/entrega durables. No trasladar decisiones del prototipo a producción sin ese trabajo.

## 26. Rediseño UI/UX del portal

A solicitud del usuario se revisó la experiencia de los ocho módulos. Se aplicaron las instrucciones públicas de Frontend Design (Anthropic), Web Design Guidelines y React Best Practices (Vercel), además del flujo local de Sites. No se instalaron paquetes globales ni se añadieron dependencias al proyecto. Las fuentes y decisiones se registran en [REDISENO_UI_UX.md](docs/REDISENO_UI_UX.md).

Cambios implementados:

- Identidad institucional verde, navegación clara sobre fondo blanco, escala tipográfica y superficies coherentes.
- Menú plegable en escritorio y menú móvil con foco contenido, Escape y retorno al activador.
- Búsqueda global mediante Ctrl/Cmd+K para módulos y estudiantes; padrón filtrado mediante URL.
- Exploración de nivel/grado/sección con cifras calculadas de las matrículas vigentes.
- Resumen de asistencia con distribución de resultados, acceso a revisión y cifras del contexto seleccionado.
- Ventanas visuales de horario y fichas de equipos/usuarios con estados de ensayo explícitos.
- Tablas con búsqueda de todas las filas, orden natural, paginación, densidad y estados vacíos recuperables.
- Reporte CSV coherente con la búsqueda visible; formularios/diálogos con controles accesibles y mensajes de error.

Se mantienen React/TypeScript y CSS propio. App.tsx continúa iniciando el enrutador; las vistas y componentes se organizan por funcionalidad. No se modificó el backend, el esquema ni el almacenamiento del padrón de ensayo.

Verificación actual: 57 pruebas aprobadas en cinco archivos y compilación TypeScript/Vite aprobada. Se respetó la preferencia de no controlar el navegador. No se afirma validación visual en dispositivos reales; las consultas HTTP locales estuvieron restringidas desde esta sesión. La revisión visual con el usuario es el siguiente paso.

## 27. Operación diaria, salones y gestión administrativa

El usuario prefirió la paleta verde oscura/dorada del primer frontend, solicitó mayor color/profundidad y corrigió la jerarquía de módulos. Se reemplazó la dirección visual blanca por un menú verde oscuro, tarjetas de niveles diferenciadas y superficies con profundidad, presión y transiciones que respetan reducción de movimiento.

La navegación diaria queda en Asistencia, Salones, Revisión y Reportes. Gestión del colegio concentra Estudiantes, Matrículas, Estructura académica, Horarios, Calendario, Usuarios/permisos y Cámaras/identidades. Los mantenimientos no aparecen como acciones dentro de la consulta de salones.

Salones permite recorrer nivel → edad/grado → salón → estudiantes/asistencia. Estudiantes y Matrículas son registros separados, con traslado histórico y retiro fechado. Horarios separa plantillas/asignaciones y permite aplicar a varios salones; Calendario tiene vista mensual y cambios por fecha/salón. Usuarios permite crear/editar/activar/desactivar, configurar capacidades por rol y protege al último administrador activo.

Se eliminaron las pantallas de aprendizaje y laboratorio y sus componentes de UI obsoletos, junto con los generadores de eventos visibles. Las explicaciones de construcción permanecen en documentación. Se conserva únicamente una indicación discreta de prototipo. Los datos continúan locales: no se implementó autenticación/autorización de servidor ni integración real de cámaras/colegio.

La corrección del menú compacto usa renderizado condicional: conserva iconos y nombres accesibles, retira las etiquetas y recuerda la preferencia. Se mantienen los identificadores, marcas e historial existentes; solo se actualizan etiquetas exactas de los datos iniciales para su presentación. El backend y PostgreSQL no se modificaron.

Resultado: 70 pruebas aprobadas en siete archivos y compilación TypeScript/Vite aprobada. No se controló el navegador ni se acredita inspección visual en dispositivos reales. El detalle del alcance, rutas, archivos y limitaciones se encuentra en [ORGANIZACION_PORTAL.md](docs/ORGANIZACION_PORTAL.md).

## 28. Revisión funcional del frontend: 31/10/2026

Se corrigió la selección inicial del año: se prioriza el periodo que contiene la fecha actual, en lugar del último año creado. Al seleccionar otro año, la fecha de consulta se ajusta de manera válida, incluyendo límites del periodo y años bisiestos.

Se añadió «Duplicar y ajustar» en las plantillas de horarios. Precarga datos y días, propone un nombre disponible y guarda una nueva plantilla sin modificar la original, sus asignaciones ni marcas anteriores.

La configuración de roles ahora mantiene dependencias entre acciones y consulta: registro/corrección de ingresos, resolución de revisión y exportación de reportes. La interfaz ajusta casillas relacionadas y las funciones de guardado rechazan configuraciones incompatibles. Esto es consistencia de configuración del frontend; no reemplaza autenticación ni autorización de servidor.

Verificación: 80 pruebas aprobadas en nueve archivos y compilación TypeScript/Vite aprobada. No se modificó el backend ni se controló el navegador. La organización visual solicitada (menú verde oscuro/dorado, niveles coloreados, salones separados de mantenimientos y eliminación de páginas técnicas) se conserva.

## 29. Ficha de estudiante y matrícula contextual: 31/10/2026

El formulario mínimo de código y nombre se amplió con tipo/número de documento y fecha de nacimiento opcionales. El código institucional sigue siendo obligatorio e independiente del documento. Se validan pares tipo/número, formato básico, duplicados y fecha no futura; no se afirma validación externa de identidad. Los datos anteriores se conservan sin inventar documentos ni fechas.

Nueva matrícula sustituye el desplegable completo de alumnos por cinco recientes disponibles y búsqueda de hasta diez coincidencias por prefijos de nombre, código o documento. La consulta espera 250 ms desde el último cambio, cancela consultas anteriores y descarta respuestas atrasadas. Identifica y deshabilita matrículas del mismo año, incluso retiradas. Se separó el contrato de búsqueda del adaptador local para conectar después una API con límites y búsqueda en el servidor; todavía no se realizan consultas a una base de datos desde este flujo.

El salón se elige mediante tarjetas por nivel → edad/grado → salón del año seleccionado. Cambiar nivel/grado limpia la elección anterior. El mismo diálogo permite registrar al estudiante, volver conservando salón/fecha y continuar con el nuevo registro seleccionado. Se reutilizan el formulario y las validaciones del padrón, manteniendo persona y matrícula como operaciones distintas.

Verificación: 93 pruebas aprobadas en trece archivos y compilación TypeScript/Vite aprobada. La prueba con mil estudiantes acredita límites de resultados, no capacidad de producción. No se modificó el backend ni se controló el navegador. El fundamento, comportamiento y archivos están en [REGISTRO_Y_MATRICULA.md](docs/REGISTRO_Y_MATRICULA.md).

## 30. Conectividad real, diagnóstico y arranque: 02/11/2026

El usuario confirmó las dos consultas reales del script: versión de Protect 7.3.70 e inventario con G6 Turret TXDX `CONNECTED`. La conexión funcionó con WiFiman Teleport activo; sin él, `192.168.1.1` abrió Movistar y produjo 404. Los tipos soportados/configurados incluían `face`, sin que eso acredite un reconocimiento facial real.

Se creó [GUIA_CONECTIVIDAD_UNIFI.md](docs/GUIA_CONECTIVIDAD_UNIFI.md) con preparación, claves, comandos, diagnóstico ordenado, alternativas LAN/VPN, resultados esperados y registro de evidencia. Se actualizó la investigación del piloto para distinguir el fallo anterior del éxito confirmado por el usuario. [AGENTS.md](AGENTS.md) establece cuándo validar y qué no puede inferirse de cada etapa.

El diagnóstico incorpora comprobación de cámara conectada y de identificador esperado. `start.ps1 -ValidateUniFi` ejecuta la comprobación antes de iniciar servicios o aplicar migraciones; el arranque habitual conserva independencia respecto al hardware. `check.ps1` incluye pruebas offline reproducibles del diagnóstico, sin red ni claves reales. La comprobación del arranque es puntual y no equivale a un monitor o conector de eventos.

Verificación de esta entrega: 14 pruebas offline UniFi aprobadas, sintaxis válida en cuatro scripts y 28 enlaces locales verificados. La prueba de hardware es la reportada por el usuario; no se ejecutó otra consulta autenticada desde el agente ni se modificaron frontend/backend para esta entrega.

La fase siguiente sigue siendo recepción autenticada y persistente de avisos desde Protect, validación del contrato facial y posterior integración con el modelo académico. Debe comprobarse el recorrido consola → receptor independientemente del GET laptop → consola. No se expuso el backend ni se modificaron reglas de asistencia para convertir consultas de inventario en marcas.

## 31. Receptor autenticado y persistencia de entregas: 02/11/2026

Se implementó una app FastAPI de entrada acotada, independiente del laboratorio: POST de captura y GET de salud mínima. Usa secreto propio mediante Bearer o Basic usuario `trener`; rechaza formato/tamaño/autenticación inválidos, limita el cuerpo a 64 KiB y tiempo de recepción a 10 segundos. El lanzador mantiene loopback por defecto y permite una IPv4 concreta de una interfaz activa para pruebas LAN, sin cambiar firewall/VPN ni exponer el backend anterior.

Cada entrega autorizada se conserva en `unifi_webhook_receipts` con cuerpo original, UUID de recepción, hora UTC, par HTTP, tamaño y hash. No se guardan cabeceras de autorización ni se inventan identidades o claves de deduplicación. Dos entregas iguales conservan dos recepciones. La respuesta 202 llega después del commit; la caída de PostgreSQL produce 503, sin prometer reintentos del fabricante.

Se añadieron lanzadores para iniciar, enviar un POST ficticio y consultar recepciones localmente. La migración aditiva se aplicó y se verificó que conservara los conteos anteriores de alumnos, observaciones y asistencias. Las pruebas usan una base separada. Se saneó el diagnóstico de conexión de pruebas/migración para evitar exponer credenciales de PostgreSQL en tracebacks.

El usuario puede conectar la laptop a LAN; se recomienda ese recorrido para el primer envío de Protect y luego contrastar Teleport. Esa prueba de origen real no fue ejecutada por el agente. El procedimiento completo está en [WEBHOOKS_UNIFI.md](docs/WEBHOOKS_UNIFI.md). La captura no asigna alumnos ni genera marcas, y no sustituye el backend académico pendiente.

Verificación: 39 pruebas de backend (13 previas y 26 del receptor), 14 pruebas de conectividad offline y 8 de scripts webhook aprobadas; sintaxis en seis scripts, compilación de módulos Python y 33 enlaces locales correctos. La configuración de Alarm Manager y el primer envío real quedan como siguiente comprobación con el usuario.

Evidencia posterior del usuario: POST ficticio guardado y consultado en PostgreSQL, recepción `6832e59e-3922-4c5d-92ec-6527f09d1db7`, 02/11/2026 16:49:56.760171 UTC, par localhost y 149 bytes. Se registró como prueba local completada; en ese momento el envío desde Protect seguía pendiente. La sección siguiente recoge la comprobación posterior del recorrido de vuelta.

## 32. Envío de prueba desde Protect confirmado: 02/11/2026

Tras configurar disparador Webhook y acción Webhook, guardar y confirmar Test Alarm, el usuario compartió las recepciones `ed90c81c-ae01-4fb0-b0f7-7046c3c593e2` (17:20:44.035108 UTC, 326 bytes) y `43ce90fa-f917-4b08-9a9c-4808e00cfff0` (17:23:46.239822 UTC, 327 bytes). Ambas tienen par HTTP `172.31.252.115`, coincidente con la WAN conocida. El destino fue el receptor en la dirección de túnel `192.168.2.1:8010`. El agente verificó las filas y estructura por lectura saneada, sin activar la consola ni mostrar secretos.

El UUID asignado/aportado por el usuario `47cbc6ee-1f4d-47dd-bce6-b32a93ce7319` coincide con `alarm.conditions[0].condition.value` y `alarm.triggers[0].value` de la segunda recepción. Se conserva como referencia de disparador. No es el UUID de recepción, una identidad facial ni una clave única de cada aparición; no se requiere que coincida con un nombre textual de ejemplo.

Queda acreditada la comunicación de prueba Protect → receptor autenticado → PostgreSQL. Los campos observados corresponden a Test Alarm: no se deduce que sus IDs/tiempos sean el contrato estable de detección facial ni se automatiza asistencia a partir de ellos. La siguiente etapa es homologar eventos del origen y luego integrar reglas académicas. La evidencia detallada se conserva en [WEBHOOKS_UNIFI.md](docs/WEBHOOKS_UNIFI.md).

## 33. Panel de conectividad e inventario real: 02/11/2026

Gestión del colegio → Cámaras e identidades abre ahora Conectividad real. Consulta la API local para mostrar estado de la consola, versión, fechas de comprobación, duración y TLS; equipos con modelo/ID/MAC, estado reportado, detecciones y opciones multimedia disponibles; y últimas diez recepciones con total guardado. Configuración escolar conserva por separado los registros y asociaciones del prototipo, sin reemplazarlos con el inventario real.

Comprobar Protect realiza en el backend los dos GET de versión/cámaras ya validados. Guarda solamente campos permitidos en `unifi_connection_checks`, con fecha y resultado. El intervalo mínimo es 10 segundos y el estado caduca visualmente a los 90 segundos. Las consultas de lectura cada 30 segundos actualizan PostgreSQL/historial, sin sondear el equipo. Los fallos conservan el último inventario como historial. La ausencia de un campo no se convierte en una opción desactivada.

Un configurador PowerShell con prompt oculto guarda la credencial de Protect en un archivo privado ignorado por Git, dentro de `.local`. El navegador no recibe ni guarda claves ni propone URLs de destino. Es una implementación de desarrollo local, sin autorización de usuarios de producción; API administrativa en loopback y receptor 8010 separado. No cambia configuración de cámaras, alarmas ni grabación, y no genera asistencias a partir del inventario o Test Alarm.

Verificación: 65 pruebas de backend, 101 de frontend, 37 de scripts offline y compilación TypeScript/Vite aprobadas. Migración aditiva aplicada conservando datos anteriores. El endpoint local mostró las cuatro recepciones persistidas y la última `43ce90fa-f917-4b08-9a9c-4808e00cfff0`. La clave del monitor aún no estaba configurada: no se realizó otra consulta autenticada a Protect ni inspección visual automatizada. Activación, errores, límites y archivos se describen en [MONITORIZACION_UNIFI.md](docs/MONITORIZACION_UNIFI.md).

La ficha de cada equipo se amplió con los campos que el GET de Protect 7.3.70 sí devuelve: ID de modelo, modos de video soportados, HDR soportado, cámara de paquete, volumen del micrófono, indicador LED, superposición OSD y configuración LED. Se mantiene la lista permitida y el saneado por campo; los valores ausentes siguen mostrándose como «No informado». La tabla JSON no requirió migración. IP de cámara, firmware, temperatura, discos y almacenamiento no forman parte de la respuesta de la integración y no se muestran. Verificación repetida: 65 pruebas de backend, 101 de frontend y compilación aprobadas.

## 34. Credenciales reutilizables durante el desarrollo: 03/11/2026

Se conservan los dos accesos: API key para consultar Protect y secreto propio para autenticar mensajes hacia nuestra plataforma. Se eliminó la introducción repetida del segundo: receptor y POST ficticio comparten `.local/unifi-webhook.json`, ignorado por Git. Un configurador permite guardar una vez el mismo secreto que usa la alarma y copiarlo al portapapeles solo cuando el usuario lo solicita. El primer uso sin archivo ni variable de entorno solicita y guarda el valor; no se generan ni rotan secretos automáticamente. El entorno de proceso explícito prevalece sin sobrescribir el archivo.

Verificación: 19 pruebas offline webhook, 14 de conectividad y 13 de configuración/diagnóstico aprobadas. No se leyeron/escribieron credenciales reales, no se cambió la alarma ni se ejecutó conectividad de hardware. Solo cambiaron scripts y documentación; autenticación backend, migraciones y frontend permanecen como en la entrega anterior. Procedimiento actualizado en [WEBHOOKS_UNIFI.md](docs/WEBHOOKS_UNIFI.md).

## 35. Conexión fija con Protect y preparación del M.2

La G6 Turret permanece adoptada por Protect en el Cloud Gateway Fiber. Para operar de forma continua, Trener necesita un equipo encendido en la LAN de UniFi o en una VLAN interna con acceso autorizado. Usar Ethernet y una reserva DHCP para ese equipo; configurar un nombre DNS interno si está disponible. Protect tendrá un destino estable para enviar eventos, y el equipo usará la dirección LAN verificada de la consola para las consultas. WiFiman Teleport queda como acceso de soporte y laboratorio. El destino de túnel `192.168.2.1` de la prueba anterior no se debe reutilizar como dirección fija.

Mantener el receptor como servicio con arranque automático y reinicio ante fallos en el equipo definitivo. Restringir el acceso al receptor desde la red autorizada y usar HTTPS con un certificado confiable para el emisor antes de operar con datos reales. El frontend consulta a Trener, sin acceso directo a Protect ni a las credenciales. No se requiere acceso público al gateway ni al receptor. El código actual ofrece captura en primer plano y comprobaciones manuales; aún no configura ese despliegue continuo ni supervisa la ruta automáticamente.

### Credenciales por función

- **API key local de Protect:** Trener la envía al consultar la versión y el inventario. Se configura una vez para el monitor y se reutiliza para ambos GET; el [diagnóstico del monitor](docs/MONITORIZACION_UNIFI.md) usa la misma configuración. Es opcional para recibir un webhook, aunque puede ser necesaria para diagnosticar o completar datos si un contrato oficial lo permite.
- **Secreto del webhook:** Protect lo envía al receptor de Trener para autenticar sus POST. Se configura una vez en ambos extremos y se reutiliza. Si el webhook basta para recibir todos los datos de asistencia, este será el único secreto necesario para ese flujo. No se comparte con la API de Protect.

### Orden de validación

1. **Antes del M.2:** elegir el equipo permanente, definir las direcciones LAN y confirmar los dos recorridos en esa red. Verificar consola e inventario desde el equipo. Usar Test Alarm desde Protect y comprobar que llega una recepción nueva a PostgreSQL. Repetir después de reiniciar el receptor y con Teleport desconectado. Seguir la [guía de conectividad](docs/GUIA_CONECTIVIDAD_UNIFI.md) y la [guía del receptor](docs/WEBHOOKS_UNIFI.md).
2. **Al instalar el M.2:** confirmar la compatibilidad del SSD y la bandeja/adaptador, y verificar que Protect reconoce el almacenamiento. Generar un evento facial controlado con un adulto autorizado. Comprobar referencia estable de identidad, cámara, hora de origen e identificador de evento. Si el webhook carece de datos, evaluar el WebSocket o la API oficial de la versión instalada antes de decidir el canal. Verificar también qué ocurre durante un corte; una reconexión no implica recuperar avisos perdidos.
3. **Antes de activar asistencia:** vincular la identidad a un padrón persistente y validar las reglas de ingreso y asistencia a actividades por separado. Probar duplicados, identidades desconocidas y revisión manual antes de crear marcas reales. Actualmente el receptor solo conserva mensajes, y el padrón nuevo no está conectado al backend anterior.

Revisión del 24/11/2026: el equipo de trabajo no mostró la interfaz Teleport del piloto ni una ruta específica al segmento de la consola. No se envió ninguna credencial a Protect ni se comprobó el hardware en vivo. Se aprobaron 46 pruebas offline de conectividad y scripts. La última evidencia real sigue siendo el inventario y los dos Test Alarm confirmados por el usuario en la sesión anterior.
