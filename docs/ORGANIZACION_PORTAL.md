# Organización del portal de Trener

Actualizado: 31/10/2026. Esta revisión sustituye la navegación y dirección visual anteriores según las correcciones del usuario.

## Operación y administración

La navegación principal contiene las tareas habituales:

| Módulo | Uso |
|---|---|
| Ingreso de hoy | Consultar el padrón ficticio persistente y registrar ingresos manuales en PostgreSQL. Ver [piloto](INGRESO_HOY_PILOTO.md). |
| Asistencia | Consultar, filtrar y registrar/corregir marcas del prototipo local del navegador. |
| Salones | Recorrer nivel, grado/edad y salón para consultar alumnos y asistencia. |
| Revisión | Resolver observaciones pendientes y conservar la decisión. |
| Reportes | Filtrar resultados, exportar CSV y consultar el historial de cambios. |

**Gestión del colegio** reúne registros y configuración que se usan con menor frecuencia:

| Apartado | Operaciones actuales del frontend |
|---|---|
| Jornada del piloto | Configura el horario semanal y las excepciones que usa «Ingreso de hoy». Datos en PostgreSQL. |
| Padrón del piloto | Importar un CSV de ensayo con vista previa y validación en PostgreSQL para «Ingreso de hoy». |
| Estudiantes | Crear/editar código, nombre, documento y fecha de nacimiento opcionales; eliminar únicamente registros sin matrícula ni identidad asociada. |
| Matrículas | Buscar estudiante o registrarlo en el mismo diálogo; elegir nivel, grado/edad y salón; trasladar con historial y registrar retiro con fecha/motivo. |
| Estructura académica | Años, grados/edades por nivel, salones anuales y datos del colegio. Crear/renombrar; eliminar grados/salones solo sin asociaciones. |
| Horarios de ingreso | Crear plantillas, duplicar/ajustar variantes y asignarlas con vigencia a uno o varios salones. |
| Calendario escolar | Vista mensual, selección de día, cierre u horario especial por salones y retirada controlada de una excepción. |
| Usuarios y permisos | Crear/editar usuarios, activar/desactivar, configurar capacidades por rol y conservar al menos un administrador activo. |
| Cámaras e identidades | Conectividad real: inventario de Protect y recepciones persistidas. Configuración escolar: equipos, asociaciones y observaciones del prototipo, separados de los datos reales. Sin generadores de eventos en la interfaz. |

El registro de una persona no la matricula automáticamente. Una matrícula pertenece a un año y su asignación a un salón conserva intervalos históricos. La vista Salones consulta estos datos: no contiene botones para crear grados o registros administrativos.

Nueva matrícula muestra cinco estudiantes recientes disponibles o hasta diez coincidencias por prefijo, con espera de 250 ms, cancelación y descarte de respuestas antiguas. Los ya matriculados en el año se identifican y deshabilitan al buscarlos. El alta dentro del mismo diálogo conserva salón y fecha y selecciona al nuevo alumno al guardar. Los salones aparecen como tarjetas del nivel/grado/año elegido. La búsqueda usa un adaptador local; todavía no consulta al backend. Los criterios y archivos están en [REGISTRO_Y_MATRICULA.md](REGISTRO_Y_MATRICULA.md).

Al abrir el portal se prioriza el año que contiene la fecha actual, aunque ya exista un año futuro. Al seleccionar otro año, la fecha de consulta mantiene mes y día cuando es posible y se ajusta a una fecha válida del periodo; por ejemplo, 29 de febrero se convierte en 28 si el nuevo año no es bisiesto.

Duplicar un horario precarga sus horas y días y propone un nombre disponible; al guardar crea otra plantilla. La original, sus asignaciones y sus marcas se conservan. En el editor de roles, habilitar una acción activa su consulta necesaria y quitar una consulta retira las acciones dependientes. La validación rechaza configuraciones incompatibles aunque no provengan de las casillas de la interfaz.

## Recorrido de consulta

`/salones` abre tres accesos diferenciados: Inicial (violeta), Primaria (dorado) y Secundaria (azul). Luego muestra las edades/grados, los salones del grado y finalmente su lista de estudiantes y asistencia. Los niveles/grados disponibles provienen del catálogo; no se inventan edades, secciones o matrículas para llenar la pantalla.

La selección se conserva en los parámetros `nivel`, `grado` y `salon` de la URL. La fecha y el año siguen siendo el contexto de consulta. Desde el salón se puede registrar un ingreso manual verificado y consultar el detalle de una marca.

## Diseño y navegación

Se recuperó el menú verde oscuro con acentos dorados. El fondo es suave y las tarjetas de niveles/gestión tienen colores, sombras de profundidad, estados de presión y transiciones. Las animaciones no son continuas y respetan `prefers-reduced-motion`.

El menú compacto se implementa retirando sus etiquetas del DOM, conservando iconos, nombres accesibles y enlaces. Ya no depende exclusivamente de ocultar texto por CSS: esto corrige las etiquetas recortadas mostradas por el usuario. La preferencia se conserva en sessionStorage. En móvil se mantiene un menú completo, con foco contenido y cierre mediante Escape.

El aviso de prototipo se limita a una indicación discreta en el encabezado. Se retiraron las tarjetas de explicación/simulación y las páginas de «Cómo funciona» y «Laboratorio técnico». Las rutas antiguas de esas páginas vuelven al inicio y sus fuentes de UI se eliminaron. Las explicaciones de construcción permanecen en documentación, fuera de las tareas del usuario.

## Archivos principales

| Archivo dentro de `frontend/src` | Responsabilidad |
|---|---|
| `app/navigation.ts` | Catálogo único de tareas diarias y apartados administrativos. |
| `app/routes.tsx` | Rutas actuales y redirecciones compatibles. |
| `app/layout/SchoolSidebar.tsx` | Menú, grupos administrativos y modo compacto/móvil. |
| `features/classrooms/pages/ClassroomsPage.tsx` | Recorrido nivel → grado → salón → asistencia. |
| `features/management/pages/ManagementPage.tsx` | Accesos administrativos organizados por tarjetas. |
| `features/management/domain/registry.ts` | Consistencia de estudiantes y retiro de matrículas. |
| `features/organization/components/AcademicMaintenance.tsx` | Catálogo académico separado de la consulta diaria. |
| `features/schedules/pages/CalendarPage.tsx` | Calendario mensual y excepciones. |
| `features/schedules/components/SectionPicker.tsx` | Selección múltiple de salones para asignaciones/calendario. |
| `features/users/domain/access.ts` | Catálogo de capacidades, configuración de roles y validaciones de usuarios. |
| `shared/school/upgrade.ts` | Compatibilidad de etiquetas iniciales, sin borrar identificadores ni historial. |
| `campus.css` | Dirección visual actual y adaptación a pantallas pequeñas. |

## Alcance técnico

Los cambios siguen siendo de frontend. Se mantiene el almacenamiento local versionado; no se borraron marcas, matrículas ni el almacenamiento de PostgreSQL. El adaptador de compatibilidad actualiza únicamente etiquetas exactas del catálogo inicial y conserva los nombres personalizados.

La gestión de usuarios/permisos guarda y valida la configuración; no incorpora autenticación ni autorización de servidor. Eso sigue pendiente del backend. Una matriz editable en el navegador no constituye seguridad productiva. El panel de cámaras incorporado el 02/11/2026 presenta estados declarados por Protect y fechas de consulta, sin acreditar identificación facial. Su alcance, vigencia y activación están en [MONITORIZACION_UNIFI.md](MONITORIZACION_UNIFI.md).

En la reorganización inicial se retiraron 28 fuentes de pantallas/componentes antiguos de UI, sin modificar entonces el backend. Existe un respaldo de las fuentes previas en `.local/frontend-before-module-restructure.zip`. La integración posterior de conectividad añade endpoints locales de lectura/comprobación, sin conectar todavía los módulos académicos al servidor.

## Verificación

Resultado de esta revisión: 93 pruebas aprobadas en trece archivos y compilación TypeScript/Vite aprobada. Se verifican navegación, eliminación de rutas antiguas, plegado real del contenido del menú, teclado móvil, CRUD de estudiantes, matrícula/traslado/retiro, recorrido por salón, ingreso manual, revisión, calendario múltiple, usuarios/roles y persistencia, además de las reglas de eventos existentes. La revisión del 31/10 añade cobertura del contexto académico, fechas bisiestas, permisos dependientes y duplicación de horarios sin alterar registros previos. El nuevo registro/matrícula añade documento opcional, duplicados, búsqueda acotada con mil registros, espera/cancelación/respuestas atrasadas, alta dentro del diálogo y selección académica contextual.

No se controló el navegador ni otra aplicación, según la preferencia del usuario. Las pruebas de UI usan jsdom; la inspección visual en navegadores/dispositivos reales queda pendiente. Las verificaciones no acreditan autorización de servidor, reconocimiento facial real, integración escolar ni carga de producción.
