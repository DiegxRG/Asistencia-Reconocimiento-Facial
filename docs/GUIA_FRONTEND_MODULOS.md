# Guía del frontend: qué construimos y por qué

> Actualización: la navegación y las pantallas descritas en versiones anteriores se reorganizaron. La referencia vigente es [ORGANIZACION_PORTAL.md](ORGANIZACION_PORTAL.md). Las páginas de aprendizaje y laboratorio ya no forman parte del producto; el backend anterior se conserva sin cambios.

Esta etapa permite revisar los módulos y sus relaciones con datos ficticios antes de rehacer el backend. Es una aplicación de asistencia para Trener, un colegio y una sede. No es un ERP completo ni un SaaS multitenant.

## 1. Dos recorridos separados

La ruta `/` muestra el nuevo frontend y usa datos del navegador. `/laboratorio` conserva las pruebas HTTP/worker/PostgreSQL anteriores. No hay sincronización entre ambos: sus modelos y sus objetivos son diferentes.

El nuevo modelo corrige dos simplificaciones del laboratorio: «sección» deja de ser un texto del alumno y el horario deja de ser una jornada global. Ahora existen año, grado/nivel, sección anual, matrícula y asignaciones con fechas. Los talleres no generan una segunda obligación de ingreso automáticamente.

## 2. Qué hace cada parte del código

| Archivo / carpeta dentro de `frontend/src` | Responsabilidad y motivo |
|---|---|
| `App.tsx` | Inicia el enrutador. No contiene vistas de módulos. |
| `app/routes.tsx` | Relaciona URL con página y metadatos. Puedes abrir cada módulo por su URL. |
| `app/layout/AppLayout.tsx` | Menú, encabezado, año, fecha y aviso de ensayo. Permanece al navegar. |
| `app/providers/SchoolProvider.tsx` | Comparte datos/selección y aplica una operación completa. Evita padrones distintos en cada pantalla. |
| `shared/school/types.ts` | Describe las relaciones: alumno, matrícula, asignación, horario, observación, marca. TypeScript detecta errores de uso durante el desarrollo. |
| `shared/school/repository.ts` | Lee/escribe datos locales con versión. Aísla el mecanismo de almacenamiento; no hace llamadas a UniFi. |
| `shared/school/seed.ts` | Crea ejemplos ficticios, incluyendo un caso de identidad ambigua para probar revisión. |
| `features/*/pages` | Presenta cada módulo, recoge datos y llama operaciones. |
| `features/*/domain` | Reglas probables sin UI. Separarlas permite probar mensajes demorados y conflictos sin pulsar controles. |
| `shared/ui/SchoolUI.tsx` | Controles comunes; formularios con validación, diálogos, tablas y estados vacíos coherentes. |
| `styles.css` + `school.css` | Diseño y adaptación al ancho de pantalla con CSS propio. No usamos Tailwind. |

No existe una regla de React que prohíba código visual en App. La decisión aquí es mantener responsabilidades claras para poder estudiar y ampliar módulos sin concentrarlos en un componente.

## 3. Ejemplo completo: diez apariciones, una marca

1. Abre Cámaras y eventos y elige un día lectivo del año de ejemplo.
2. `ObservationSimulator.tsx` genera diez mensajes ficticios con identificadores distintos, hora de ocurrencia en Lima y referencia externa `demo-1`.
3. `SchoolProvider.run()` crea una copia del estado. La operación no modifica directamente lo que ya se muestra.
4. `receive()` de `features/attendance/domain/ingress.ts` comprueba si es un reenvío. Mismo ID y mismo contenido incrementan recepciones; mismo ID con distinto contenido se rechaza.
5. Resuelve una asociación única, matrícula vigente y sección vigente a la fecha del hecho. Evalúa calendario, horario e ingreso físico declarado en la simulación.
6. Crea una marca o añade evidencia a la que ya existe para matrícula/fecha de ingreso regular.
7. El repositorio guarda la copia completa. Solo después se actualiza el estado que leen Asistencia, Revisión y Reportes.
8. En el detalle puedes ver las observaciones y la auditoría. Un mensaje anterior recibido después puede corregir la primera hora sin crear otra marca.

No se usa otra cámara ni se analiza video. Esto prueba la aplicación que interpreta eventos; el reconocimiento real y su contrato de webhook siguen pendientes.

## 4. Ejemplo académico: cambio de sección

En Estudiantes puedes matricular una persona nueva o reutilizar una existente en otro año. El código no se duplica para abrir una nueva matrícula. Cada persona solo tiene una matrícula por año en este prototipo.

Para un traslado se exige otra sección del mismo grado/año y una fecha posterior a la última asignación. El intervalo anterior termina justo donde empieza el nuevo: la fecha final es **excluida**. Si cambia el 1 de junio, hasta el 31 de mayo corresponde la sección anterior.

Las marcas conservan el contexto con que fueron creadas. Si hay marcas a partir del cambio propuesto, el prototipo bloquea el cambio y pide revisar esas marcas; no realiza una corrección histórica silenciosa. Una modificación de grado o baja de matrícula necesita su propio procedimiento en la siguiente iteración.

## 5. Horarios y calendario

Una plantilla tiene apertura, límite puntual, cierre y días de semana. Puede reutilizarse en varios grupos. Las asignaciones tienen fechas; se conserva el historial. Un día especial puede cerrar el ingreso regular o usar una plantilla distinta para una sección.

El borrador usa ambos extremos de la ventana incluidos: a las 08:00:00 se considera puntual si ese es el límite; a las 08:00:01 ya es tardanza. No hay tolerancia institucional confirmada. Las pruebas comprueban los instantes sin redondear segundos a minutos.

Los horarios existentes no se editan destructivamente: se crea otra plantilla y se asigna con fecha. Cambiar una regla o calendario con marcas afectadas exige revisión previa. Falta definir con el colegio cómo versionar y aprobar cambios retroactivos en producción.

## 6. Excepciones y correcciones

La bandeja conserva el motivo original de la observación. Un desconocido no tiene por qué ser alumno: puede cerrarse como visitante/no alumno con justificación. También puede registrarse un ingreso comprobado por una persona. Esa decisión no entrena el reconocimiento ni cambia una asociación facial.

El ingreso manual comprueba matrícula, sección y día lectivo. En este borrador permite una hora fuera de la ventana automática con motivo humano; esta facultad y quién puede ejercerla requieren aprobación del colegio. Si ya existe marca, se solicita revisar/anular la anterior. Ante una identificación falsa, revisar también la asociación antes de seguir generando marcas.

Anular no borra la marca ni sus observaciones: la marca queda anulada, sus observaciones se reabren y la auditoría conserva motivo/actor. El actor es ficticio en este ensayo. La autorización y trazabilidad real deberán imponerse en el servidor.

## 7. Reportes y usuarios

El reporte usa las mismas matrículas/marcas que Asistencia y los filtros actuales. Su CSV se etiqueta como ensayo y escapa fórmulas, comillas y separadores. «Sin marca» no se exporta como falta. La entrega escolar figura como no implementada; no se inventan confirmaciones.

Usuarios permite revisar una propuesta de roles y configurar un catálogo ficticio. No hay login ni restricciones reales. Ocultar controles en el frontend no impediría llamar una API: cada operación deberá autorizarse en el backend.

## 8. Persistencia y límites

`localStorage` conserva el ensayo al recargar el mismo navegador/origen. No almacena fotos ni plantillas biométricas. No es la base de datos elegida para producción, no ofrece recepción durable de webhooks ni sincronización multiusuario. Cambiar de navegador o borrar datos del sitio cambia/elimina el ensayo.

El proveedor detecta un cambio almacenado por otra pestaña antes de guardar y solicita recargar para reducir sobrescrituras. No ofrece garantías transaccionales entre pestañas. Si falla una escritura o un cambio no es válido, no lo presenta como guardado. Datos con versión/estructura raíz incompatible se conservan y se muestra un error.

El almacenamiento central futuro sigue previsto en PostgreSQL, con API/worker. Antes de conectarlo debemos acordar contratos, migrar el modelo académico, definir permisos y probar concurrencia/fallos. Si la BD cae, una cola en la misma BD tampoco puede recibir: la estrategia de recepción pendiente requiere decidir infraestructura y volumen reales.

## 9. Cómo verificar sin controlar el navegador

Desde `frontend`:

```powershell
npm test
npm run build
```

Las pruebas de flujos verifican duplicados, ventanas temporales, identidades, calendario, conciliación, historia y correcciones. Las de interfaz recorren rutas y operaciones con un DOM de ensayo: no abren ni controlan el navegador del usuario. La compilación comprueba TypeScript y empaqueta la aplicación; no sustituye revisión visual ni prueba con personas/cámaras reales.

Los casos de negocio y pendientes se mantienen en [REQUISITOS_Y_ESCENARIOS.md](REQUISITOS_Y_ESCENARIOS.md). El siguiente trabajo es revisar estos flujos contigo y confirmar políticas con el colegio antes de desarrollar el nuevo backend.
