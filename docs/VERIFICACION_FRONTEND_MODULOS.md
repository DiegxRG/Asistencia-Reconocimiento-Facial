# Verificación del frontend por módulos

## Resultado vigente: revisión del 31/10/2026

**93 pruebas aprobadas en trece archivos y compilación TypeScript/Vite aprobada.** Se mantienen los casos de la reorganización del portal y la revisión de contexto académico, cambios de año/fechas válidas, permisos relacionados y duplicación de horarios con conservación de plantillas/asignaciones/marcas.

El ajuste de estudiantes/matrícula añade trece pruebas: identificación opcional, DNI con cero inicial, documentos duplicados y fechas futuras; cinco recientes/diez resultados con mil estudiantes; prefijos de nombres sin tildes, código y documento; matrículas del mismo año y orden por alta; espera de 250 ms, cancelación, respuestas fuera de orden y reintento; registro de estudiante dentro de matrícula conservando salón/fecha; navegación nivel → edad/grado → salón sin arrastrar una selección incompatible. Se actualizó el recorrido existente de matrícula/traslado para usar las tarjetas. El límite con mil registros verifica resultados renderizados/acotados; no es una prueba de carga de servidor.

Los cambios afectan solo al frontend. Se verificaron por comandos y jsdom, sin controlar el navegador. La inspección visual y la validación con equipos reales siguen pendientes. Los resultados que aparecen a continuación son el registro de entregas anteriores.

## Reorganización del portal: 30/10/2026

70 pruebas aprobadas en siete archivos y compilación TypeScript/Vite aprobada. El portal actual separa tareas diarias de Gestión del colegio y ya no contiene páginas de laboratorio/aprendizaje ni generadores visibles de eventos. Se conservan las pruebas de dominio de eventos. Las pruebas de UI cubren registros, matrícula/traslado, consulta del salón, ingreso manual, revisión, calendario múltiple, usuarios/permisos, plegado y navegación móvil.

No se controló el navegador; la inspección visual real queda pendiente. El backend no se modificó. La organización vigente y sus límites se explican en [ORGANIZACION_PORTAL.md](ORGANIZACION_PORTAL.md). Los resultados de 48/57 pruebas que aparecen más abajo corresponden a entregas anteriores.

Fecha: 30/10/2026. Alcance: frontend del nuevo modelo académico/operativo, antes de adaptar backend. Se conservaron las siete pruebas de las rutas del laboratorio técnico anterior y se actualizaron sus URLs.

## Actualización tras el rediseño UI/UX

Las comprobaciones más recientes aprobaron **57 pruebas en cinco archivos** y la compilación TypeScript/Vite. Se añadieron nueve casos de búsqueda global, navegación por nivel, menú plegable/móvil, retorno y contención del foco, herramientas de tabla y CSV coherente con la búsqueda. No se modificó el backend.

Se usó `.local/test-tmp` como directorio temporal del proceso de pruebas para evitar el rechazo de escrituras atómicas en el temporal aislado de Windows. La conexión HTTP a localhost estuvo restringida en esta sesión; el 200 de la tabla siguiente corresponde a la entrega anterior. No se realizó control de navegador ni inspección visual real. Los detalles están en [REDISENO_UI_UX.md](REDISENO_UI_UX.md).

## Comandos y resultado de la entrega anterior

| Comprobación | Resultado |
|---|---|
| `npm test` desde `frontend` | 3 archivos, 48 pruebas aprobadas |
| `npm run build` desde `frontend` | TypeScript y Vite aprobados |
| HTTP local `http://127.0.0.1:5173/` | 200 |

No se controló el navegador ni otra aplicación. Las pruebas de UI usan jsdom; no se realizó inspección visual ni se afirmó compatibilidad visual en dispositivos reales. No se repitieron las pruebas del backend porque no se modificaron sus archivos, migraciones ni dependencias.

## Qué se probó

- Acceso directo a los ocho módulos y la guía, sin llamadas a la API anterior.
- Flujo de diez apariciones, reenvío, una marca, revisión de visitante, guardado y recarga.
- Alta de matrícula, traslado e historial de dos secciones.
- Rechazo de matrícula duplicada, traslado superpuesto y horario inconsistente.
- Misma identidad en dos cámaras, idempotencia y conflicto de contenido bajo el mismo identificador.
- Identidad desconocida, ambigua, matrícula fuera de vigencia y aparición sin cruce.
- Horarios por grupo, días no lectivos y excepción de calendario.
- Instantes en apertura, límite de puntualidad y cierre; precisión de segundos/milisegundos.
- Zona de Lima para eventos en UTC; rechazo de fechas imposibles o sin zona.
- Reconciliación de una llegada anterior recibida después y auditoría correspondiente.
- Contexto de sección anterior para mensajes demorados tras un traslado.
- Ingreso manual, rechazo de duplicado, anulación, reapertura y cierre de revisión.
- Protección de una marca manual ante conciliación automática posterior.
- «Sin marca» sin conversión a ausencia.
- CSV con fórmulas, comillas, separadores y saltos.
- Error de escritura, versión de datos incompatible y cambio detectado desde otra pestaña, conservando datos previos.

## Límites de la evidencia

Las reglas verificadas son propuestas del prototipo, no políticas aprobadas por el colegio. Los datos son ficticios y la persistencia es local a un navegador/origen. Las pruebas no demuestran concurrencia entre equipos, seguridad de permisos, recepción durable, envío escolar, detección de cruce real, reconocimiento facial ni carga soportada por cámaras/servidor.

La conectividad real de UniFi, el contrato del webhook y las condiciones de funcionamiento con almacenamiento siguen pendientes de pruebas de campo. El backend anterior conserva su modelo simplificado bajo `/laboratorio`; los módulos nuevos no lo consumen.
