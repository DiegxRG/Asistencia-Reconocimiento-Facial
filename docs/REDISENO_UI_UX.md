# Rediseño del frontend · 30/10/2026

> Actualización: la navegación y las pantallas descritas en versiones anteriores se reorganizaron. La referencia vigente es [ORGANIZACION_PORTAL.md](ORGANIZACION_PORTAL.md). Las páginas de aprendizaje y laboratorio ya no forman parte del producto; el backend anterior se conserva sin cambios.

## Objetivo y dirección

Convertir el prototipo en una herramienta institucional fácil de recorrer. El usuario necesita reconocer qué está ocurriendo, encontrar alumnos/grupos y resolver casos; la explicación técnica debe estar disponible sin ocupar el centro de cada pantalla.

Se conserva la identidad verde de Trener. La composición principal pasa a un espacio claro de trabajo, con navegación lateral blanca, acento verde profundo y una ficha institucional destacada. Las páginas no deben repetir una cuadrícula de tarjetas idénticas sin relación con su contenido.

## Sistema visual

| Token | Valor | Uso |
|---|---|---|
| Bosque | `#154c3c` | Identidad, selección y acción principal |
| Tinta | `#20332d` | Títulos y lectura |
| Pizarra | `#64756d` | Información secundaria legible |
| Papel | `#ffffff` | Superficies y navegación |
| Niebla | `#f3f6f4` | Fondo de trabajo |
| Ocre | `#b98532` | Acento institucional; no sustituye estados de error |

Tipografía: Segoe UI Variable/Segoe UI, disponibles en el equipo Windows, con títulos de 28–34 px, texto de 14 px, etiquetas de 12–13 px y cifras tabulares. No se introduce una dependencia de fuentes externas. Radios diferenciados: controles pequeños, paneles moderados, ficha institucional más amplia. Espaciado basado en 4/8 px.

## Composición revisada antes de implementar

```text
Navegación    Ruta actual                 Buscar módulo/alumno    Estado local
por tareas   ────────────────────────────────────────────────────────────────
             Título + explicación breve                   Año / fecha

             Identidad institucional + resumen académico
             ┌─────────────────┬─────────────────┬─────────────────┐
             │ Inicial         │ Primaria        │ Secundaria      │
             │ Grados / grupos │ Grados / grupos │ Grados / grupos │
             └─────────────────┴─────────────────┴─────────────────┘
             Filtros pertinentes              Crear sección
             Tabla con contexto, búsqueda, orden y páginas
```

Se descartó limitar el cambio a sombras, degradados y más tarjetas de cifras. La diferencia principal es la estructura: organización explorable por nivel/grado, asistencia con distribución de resultados, horarios con ventanas visuales, revisión con estados y equipo/usuarios con identidad legible. La navegación y las acciones usan los datos existentes.

## Interacciones

- Búsqueda global con Ctrl/Cmd+K, accesible con teclado y cierre con Escape.
- Menú lateral plegable en escritorio y menú completo accesible en móvil.
- Tablas con búsqueda, orden, paginación y densidad; sin borrar filas del origen.
- Estado vacío que explica cómo continuar, sin datos o tendencias inventadas.
- Diálogos con foco contenido, retorno al activador y errores visibles.
- Contraste, foco visible, etiquetas, reducción de movimiento y controles táctiles.
- Aviso de datos ficticios visible pero compacto; detalle de conexiones en un desplegable.
- Se conservan los flujos de dominio y el almacenamiento existentes. No se modifica el backend.

## Skills y fuentes consultadas

Se usó `find-skills` para localizar fuentes oficiales y el flujo local de Sites para trabajar sobre el proyecto existente. Se leyeron directamente las instrucciones públicas de estas skills, sin instalar ejecutables ni paquetes globales:

- [Frontend Design de Anthropic](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md): dirección visual deliberada, tipografía, estructura y revisión del diseño.
- [Web Design Guidelines de Vercel](https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md) y sus [reglas de interfaz](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md): navegación, accesibilidad, formularios y estados.
- [React Best Practices de Vercel](https://github.com/vercel-labs/agent-skills/blob/main/skills/react-best-practices/SKILL.md): estado derivado y composición. Las reglas específicas de Next.js no se trasladan a Vite.

## Verificación

Resultado: 5 archivos de pruebas, 57 casos aprobados. Se conservan los 48 casos anteriores y se añaden nueve de búsqueda global, exploración de niveles, navegación plegable, teclado/móvil, paginación/orden/búsqueda de tablas y consistencia entre búsqueda visible y CSV.

TypeScript y el empaquetado Vite se verificaron por comandos. No se controló el navegador ni otra aplicación, siguiendo la preferencia del usuario. La revisión visual en navegadores y dispositivos reales queda pendiente; jsdom no comprueba distribución de píxeles ni comportamiento real de CSS.

La consulta HTTP de localhost no estuvo disponible desde el entorno restringido de esta sesión. Esto no se presenta como un HTTP 200 nuevo. Las pruebas se ejecutaron usando una carpeta temporal dentro de `.local/test-tmp`, porque el directorio temporal aislado de Windows rechazaba las escrituras atómicas de Vitest.

Los componentes nuevos son `AcademicStructure`, `AttendanceOverview`, `ScheduleCards`, `CameraCards`, `UserCards`, `GlobalSearch` y las primitivas compartidas. La navegación se define en `app/navigation.ts`. El cambio no introduce dependencias adicionales ni modifica el backend.
