# Organización del frontend de Trener

> Actualización: la navegación y las pantallas descritas en versiones anteriores se reorganizaron. La referencia vigente es [ORGANIZACION_PORTAL.md](ORGANIZACION_PORTAL.md). Las páginas de aprendizaje y laboratorio ya no forman parte del producto; el backend anterior se conserva sin cambios.

## Rediseño de interfaz

El sistema visual actual y las skills consultadas se documentan en [REDISENO_UI_UX.md](REDISENO_UI_UX.md). `app/navigation.ts` comparte el catálogo entre menú, descripciones y búsqueda. `GlobalSearch` abre módulos y estudiantes; la búsqueda del padrón se conserva en la URL. El layout gestiona navegación plegable y móvil, contexto de fecha/año y aviso compacto del ensayo.

Las páginas componen vistas especializadas: `AcademicStructure`, `AttendanceOverview`, `ScheduleCards`, `CameraCards` y `UserCards`. `SchoolPrimitives` comparte identidad visual de personas, indicadores y accesos; `SchoolUI` mantiene paneles, formularios y tablas. Las tablas añaden orden, paginación, búsqueda y densidad sin modificar el origen. El reporte controla su búsqueda para que su CSV incluya los mismos resultados filtrados, antes de paginación.

La adaptación móvil usa `useMediaQuery`, foco contenido en el menú y retorno al activador. Los estilos siguen en CSS propio. No se añadieron dependencias visuales ni se trasladó código de vistas a App.tsx. Resultado de esta iteración: 57 pruebas; la verificación visual real queda pendiente porque el usuario solicitó evitar control del navegador.

## Actualización: frontend académico antes del backend

El trabajo actual amplía la interfaz a los ocho módulos acordados, para un colegio y una sede. El backend anterior mantiene un esquema simplificado y no sirve todavía esos módulos. Por eso las rutas principales usan `SchoolProvider` y un repositorio local versionado, mientras `/laboratorio` usa `LaboratoryProvider` y la API anterior. Los padrones, observaciones y marcas no se mezclan.

La estructura explicada más abajo documenta el primer laboratorio. La extensión nueva añade:

```text
app/providers/SchoolProvider.tsx     Estado compartido, copia de trabajo y guardado
app/layout/SchoolSidebar.tsx        Navegación por módulos
shared/school/types.ts              Relaciones y contratos del prototipo
shared/school/repository.ts         Almacenamiento local sustituible
shared/school/seed.ts               Catálogo ficticio
shared/ui/SchoolUI.tsx              Formularios, tablas y paneles accesibles
features/organization/domain/       Año, grado, sección, matrícula y traslado
features/schedules/domain/          Horarios vigentes y calendario
features/attendance/domain/         Evaluación, conciliación y correcciones
features/cameras/domain/            Equipos y referencias de identidad
features/review/pages/              Resolución de excepciones
features/users/pages/               Catálogo ficticio y matriz propuesta
features/reports/                   Consulta, CSV y auditoría local
school.css                         Estilos de los nuevos módulos
```

Las páginas componen formularios y listados; las reglas de consistencia están en funciones de dominio comprobables mediante pruebas, sin depender de React ni de HTTP. `run()` clona el estado, ejecuta una operación y persiste antes de actualizar la interfaz. Si la validación o la escritura fallan, conserva la vista anterior. No constituye una transacción entre equipos: es un mecanismo de ensayo de un navegador.

La siguiente etapa deberá convertir operaciones y consultas en contratos API, validar de nuevo todos los datos/permisos en el servidor, aplicar restricciones de BD y definir recepción/entrega durables. No basta con sustituir `localStorage` por una llamada HTTP ni compartir reglas de cliente para obtener seguridad.

La aplicación sigue usando React, TypeScript, React Router y CSS propio. No se añadieron librerías de estado ni Tailwind: un proveedor con operaciones explícitas resulta suficiente para este prototipo y permite estudiar el flujo. Se revisará al tener requisitos reales de caché, concurrencia y datos remotos. Más detalle en [GUIA_FRONTEND_MODULOS.md](GUIA_FRONTEND_MODULOS.md).

## Registro del primer laboratorio

La arquitectura general sigue siendo React/TypeScript, FastAPI, un worker y PostgreSQL. Este documento describe cómo organizamos el código del frontend después de separar la primera composición concentrada en App.tsx.

## App.tsx y la separación de responsabilidades

React no impone que App.tsx contenga exclusivamente rutas. Es el nombre que suele darse al componente raíz; puede componer proveedores, layout y rutas. El criterio útil es su responsabilidad y el grado de acoplamiento.

La primera entrega concentraba navegación, consultas HTTP, simulación, formularios, tablas y diálogos en ese archivo. Permitía demostrar el recorrido, pero dificultaba estudiar y mantener cada parte. Se corrigió antes de ampliar funcionalidades.

Ahora App.tsx crea el enrutador y monta RouterProvider. Las rutas están declaradas en app/routes.tsx. No tenemos una norma artificial de número máximo de líneas: una página compone componentes y una función tiene una responsabilidad identificable.

## Estructura actual

```text
frontend/src/
  main.tsx                         Punto de entrada y CSS global
  App.tsx                          Arranque del enrutador
  app/
    routes.tsx                     URL, página y metadatos
    routes.test.tsx                Pruebas de navegación e interacción
    layout/
      AppLayout.tsx                Estructura común y contenido de ruta
      Sidebar.tsx                  Enlaces de navegación
      Topbar.tsx                   Encabezado y conexión
    providers/
      LaboratoryProvider.tsx       Jornada, datos compartidos y avisos
  features/
    attendance/
      pages/AttendancePage.tsx     Composición de la vista general
      components/                 Estadísticas, jornada y recorrido
    students/
      pages/StudentsPage.tsx
      components/StudentTable.tsx  Tabla con búsqueda y filtros
    events/
      pages/EventsPage.tsx
      components/                 Listado y detalle
      decisionNames.ts            Etiquetas de decisiones del backend
    simulator/
      components/SimulatorPanel.tsx
      hooks/useSimulator.ts        Construcción y envío de eventos ficticios
    learning/
      pages/LearningPage.tsx
  shared/
    api/                           HTTP y operaciones de laboratorio
    types/                         Contratos de datos
    context/                       Contrato del contexto compartido
    hooks/                         Acceso al contexto y consulta periódica
    lib/format.ts                  Fecha, hora e iniciales
    ui/                            Diálogo y notificaciones reutilizables
  styles.css                       CSS propio y reglas responsive
```

Usamos una organización por funcionalidades con utilidades compartidas. No declaramos cumplimiento estricto de una metodología externa ni creamos capas vacías. Una página puede componer componentes de varias funcionalidades, como la tabla de alumnos dentro del resumen de asistencia.

## Qué pertenece a cada lugar

| Lugar | Responsabilidad | Qué evitar |
|---|---|---|
| app | Arranque, rutas, layout y proveedores. | Escribir todas las vistas y reglas en un componente raíz. |
| pages | Componer una pantalla y manejar su interacción local. | Repetir encabezados globales o construir solicitudes HTTP en cada JSX. |
| components | Mostrar una pieza con datos y callbacks explícitos. | Resolver reglas oficiales de asistencia o acoplarse al formato de UniFi. |
| hooks | Estado y efectos reutilizables de una interacción. | Usarlos como sustituto de validaciones del servidor. |
| shared/api | Transporte HTTP y operaciones del backend. | Repetir URLs, serialización y tratamiento de errores. |
| shared/types | Forma esperada de los datos. | Confundir tipos de compilación con validación de mensajes no confiables. |
| shared/ui | Comportamientos visuales comunes, como foco de un diálogo. | Incluir reglas de alumnos o jornadas. |

## Recorrido de una interacción

1. El usuario entra en una URL declarada en routes.tsx.
2. AppLayout monta Sidebar, Topbar y el contenido de la ruta mediante Outlet.
3. LaboratoryProvider conserva la fecha seleccionada y utiliza useSnapshot para consultar el backend.
4. AttendancePage compone estadísticas, tabla, eventos y SimulatorPanel.
5. SimulatorPanel utiliza useSimulator para construir un mensaje ficticio.
6. El hook llama a laboratoryApi; el cliente HTTP envía el POST.
7. FastAPI y el worker deciden el resultado. El siguiente snapshot lo presenta.

El Context se usa para información realmente compartida dentro del laboratorio. Los filtros de tabla, el formulario del simulador y el diálogo seleccionado mantienen estado local. Al salir de una página esos controles locales pueden reiniciarse; la jornada compartida y los registros de la base se conservan.

El snapshot actual reúne varias áreas en una respuesta porque el laboratorio es pequeño. Cuando haya paginación, más consultas o diferentes requisitos de caché, evaluaremos endpoints separados y una biblioteca de consultas. Agregarla ahora no sustituiría la definición de responsabilidades.

## Rutas reales

| URL | Página |
|---|---|
| / | Resumen e ingreso de ensayo. |
| /estudiantes | Catálogo y marcas. |
| /eventos | Observaciones y decisiones. |
| /como-funciona | Guía dentro de la aplicación. |

NavLink y Link actualizan URL e historial. El layout permanece montado al navegar, lo que conserva el contexto de jornada. Una ruta desconocida redirige al inicio. Al desplegar una SPA, el servidor debe admitir fallback a index.html para las rutas del cliente.

## CSS y Tailwind

Actualmente no usamos Tailwind: styles.css contiene CSS propio con clases semánticas. Es una opción válida para este panel. Se formateó el archivo para que sea legible, en lugar de mantener el CSS fuente comprimido en líneas extensas.

Tailwind permite componer estilos con clases utilitarias. Cambia la forma de escribir estilos, no la responsabilidad de páginas, hooks ni servicios. Un componente con demasiadas responsabilidades seguirá teniendo ese problema aunque use Tailwind.

Si se adopta Tailwind, deberá hacerse como una decisión de estilo coherente y con una migración delimitada. No se incorporó como efecto secundario de reorganizar las rutas. La separación futura de estilos por área o CSS Modules también es una opción; no es necesario aplicarlas todas a la vez.

## Código fuente y archivos generados

src contiene el código que desarrollamos. dist y sus assets con hash son resultados de compilar y no se editan manualmente. node_modules contiene dependencias; .venv contiene el entorno Python y __pycache__ archivos generados de Python. Esas carpetas están excluidas del control de versiones mediante .gitignore.

Prettier formatea el código. No es un verificador de reglas de negocio. TypeScript comprueba tipos; Vitest comprueba comportamientos del frontend; las pruebas del backend verifican reglas y PostgreSQL.

## Qué verificamos después del cambio

- Entrada directa a cada una de las cuatro rutas.
- Conservación de jornada al navegar y volver mediante historial.
- Diez mensajes diferentes y un reenvío conservando el ID original.
- Error de API visible y envíos deshabilitados cuando no hay datos disponibles.
- Compilación TypeScript/Vite y respuesta del servidor local para enlaces directos.

Las pruebas de frontend utilizan respuestas HTTP controladas y jsdom. Se ejecutan desde comandos sin manejar el navegador. No certifican el aspecto en todas las pantallas ni la precisión de reconocimiento facial.

## Lectura recomendada

Empieza por App.tsx y routes.tsx; después sigue AttendancePage, SimulatorPanel, useSimulator y laboratoryApi. Para la decisión final de asistencia, vuelve a backend/app/domain.py: esa responsabilidad permanece en el servidor.

Referencias: [Thinking in React](https://react.dev/learn/thinking-in-react), [rutas de React Router](https://reactrouter.com/start/data/routing) y [clases utilitarias de Tailwind](https://tailwindcss.com/docs/styling-with-utility-classes).

