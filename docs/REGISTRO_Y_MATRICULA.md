# Registro de estudiantes y nueva matrícula

Revisión: 31/10/2026. Alcance implementado: frontend con persistencia local. Se mantiene la separación entre la persona, su matrícula anual y las asignaciones históricas a salones.

## Datos de la persona

El sistema es especializado en asistencia: necesita identificar al estudiante y resolver su contexto académico, sin convertirse en un ERP escolar. El formulario anterior de código/nombre era una base mínima y se amplió con identificación opcional.

| Dato | Condición | Motivo |
|---|---|---|
| Código institucional | Obligatorio y único sin distinguir mayúsculas | Referencia del padrón del colegio, independiente del documento. |
| Nombre completo | Obligatorio | Búsqueda e identificación por el operador. |
| Tipo y número de documento | Opcionales como conjunto | DNI, carné de extranjería o pasaporte. Si se elige un tipo, se exige el número. |
| Fecha de nacimiento | Opcional; fecha válida y no futura | Ayuda a diferenciar personas. No determina automáticamente el grado. |

El documento se conserva como texto para no perder ceros iniciales. El DNI tiene una comprobación básica de ocho dígitos; no se consulta ni se acredita identidad ante una entidad externa. Los otros documentos admiten letras, números y guiones, hasta 24 caracteres: es una regla inicial del formulario que habrá que contrastar con el padrón real. Se rechazan duplicados del mismo tipo/número; los homónimos siguen siendo posibles.

Los registros anteriores siguen siendo válidos sin documento ni fecha de nacimiento; no se inventan estos datos. Una edición puede completar o retirar los campos opcionales. No se agregaron datos de facturación, salud, domicilio o apoderados sin un uso definido. La vinculación con una identidad externa de reconocimiento facial permanece separada del documento.

## Buscar al estudiante al matricular

Se reemplazó el desplegable con todo el padrón por un selector con búsqueda:

1. Sin texto, presenta hasta cinco registros recientes disponibles para matrícula en el año seleccionado.
2. Al escribir, espera 250 ms desde el último cambio y presenta hasta diez coincidencias. Hay indicación de búsqueda, resultados, vacío y error recuperable.
3. Busca prefijos de nombres/apellidos, código institucional o documento. «die» encuentra «Diego»; ignora tildes y mayúsculas. Permite combinar comienzos de palabras, por ejemplo «die alv».
4. Los alumnos ya matriculados en ese año aparecen identificados y deshabilitados cuando se buscan. No se omiten silenciosamente: así se distingue un registro existente de uno que falta.
5. Al seleccionar, se muestra una ficha con opción de cambiar. Se detienen las consultas del selector mientras esa selección está activa.

Se cancela la consulta anterior al cambiar el texto y se descartan sus respuestas si llegan después de una búsqueda nueva. Hay navegación por flechas y selección con Enter, además de controles nativos accesibles.

Una matrícula retirada también ocupa el registro anual existente. La readmisión requeriría otro procedimiento: este formulario no crea una segunda matrícula del mismo alumno y año.

Los nuevos registros tienen fecha de creación y actualización. Para los antiguos, que carecen de fecha de alta, el orden reciente usa su posición guardada; no se afirma conocer una fecha histórica que no existe. Editar un registro no lo convierte en un alta reciente.

## Elegir el salón

El recorrido es **nivel → edad o grado → salón**. Inicial, Primaria y Secundaria se distinguen por color e icono. Las opciones de salón son tarjetas con nombre y número de matriculados vigentes en la fecha elegida; no se inventan cupos ni capacidad máxima.

Solo aparecen salones del grado y año elegidos, ordenados por nombre. Cambiar nivel o grado limpia la elección anterior. Si no hay salones, se informa sin ofrecer opciones de otro contexto. La creación de grados y salones continúa en Estructura académica.

## Registrar sin abandonar la matrícula

«Registrar estudiante» cambia el contenido del mismo diálogo; no abre una ventana sobre otra. Usa el mismo formulario y validaciones del padrón. Al volver conserva estudiante seleccionado, salón y fecha ya elegidos. Si se guarda un nuevo estudiante, vuelve con él seleccionado para completar la matrícula.

Guardar el estudiante crea su ficha aunque después se cancele la matrícula. Son dos operaciones distintas: una persona registrada puede todavía no tener matrícula. Guardar la matrícula conserva las comprobaciones de año, vigencia y unicidad existentes.

## Flujo propuesto para registrar el ingreso

Gestión Académica entrega el padrón oficial de alumnos y matrículas. Trener importa o sincroniza esos datos usando el código institucional para identificar a cada alumno. La vigencia de la matrícula determina si aparece en la lista de ingreso para la fecha consultada. El padrón del prototipo todavía es local al navegador.

La identificación en el portón es un paso posterior. Se propone asignar desde Trener una credencial QR o NFC vinculada al alumno. La credencial puede sustituirse o revocarse sin modificar la matrícula ni su historial. Una lectura válida en el punto de ingreso se procesa con las reglas de jornada, matrícula y primera marca válida del día. El formato de credencial depende del equipo que use el colegio en el portón.

Si el colegio decide usar reconocimiento facial, el enrolamiento en Protect se trata como una operación aparte. Trener podría vincular una referencia externa verificada con el alumno existente si Protect entrega una referencia estable y reutilizable. La prueba [Specific Face](WEBHOOKS_UNIFI.md#prueba-de-identidad-con-specific-face) encontró un valor repetido en una condición de alarma; no ha demostrado que identifique a la persona de forma independiente ni que pueda recibirse para todo el padrón. No se usará el nombre visible como clave de asociación ni se dependerá de una alarma por estudiante. Se mantiene la opción no biométrica.

El primer paso por el portón no establece por sí mismo la identidad. Para reconocer a un alumno por rostro, primero se debe verificar su ficha del padrón y enrolar ese rostro en Protect. Después se necesita una asociación verificada entre la referencia de Protect y la ficha de Trener. Si el rostro aún no está enrolado o la asociación no se puede resolver, la detección no crea una marca automática. Una credencial ya vinculada permite registrar el primer ingreso sin enrolamiento facial.

### Enrolamiento facial asistido: diseño pendiente de validar

El flujo deseado comienza en la ficha del alumno en Trener. Un operador verifica quién está presente y abre una sesión de enrolamiento para esa ficha. Si Protect permite asignar una captura de la G6 Turret a un perfil facial desde la vista de detecciones, el operador puede usar esa captura en vez de preparar una foto por separado. Esa opción debe comprobarse en la G6 Turret; no está validada en el piloto. Una detección cercana a la hora de la sesión no basta para asociar un rostro automáticamente.

Al confirmar el enrolamiento, Trener guardaría el vínculo entre el ID interno del alumno y el ID estable del perfil facial, con referencia a su consola Protect. Por ejemplo, el perfil ficticio `rostro-12345` quedaría asociado al alumno con código ficticio `ALU-21321123`. La matrícula y el salón permanecen en el padrón oficial. Trener no necesita copiar la foto ni la plantilla biométrica para guardar ese vínculo. Si se revoca el vínculo o se vuelve a enrolar el rostro, el historial de ingresos conserva la referencia al alumno.

Para ofrecer el flujo completo desde Trener, se necesita una operación soportada por Protect para enrolar o vincular el perfil y obtener su ID. El [OpenAPI de Protect 7.3.74](https://developer.ui.com/protect/v7.3.74/openapi.json) consultado no documenta operaciones para crear, listar o vincular perfiles faciales de Protect. Tampoco está validado que el aviso general de Known Faces entregue ese ID. El `eventId` identifica una detección; no sirve como ID de perfil. El primer control debe demostrar que el ID sigue al perfil entre reconocimientos y que está disponible mediante un mecanismo común para todo el padrón. Solo después conviene implementar el botón de enrolamiento integrado. Un perfil reconocido se resuelve contra su ficha; para marcar ingreso, Trener necesita además evidencia válida de entrada, matrícula vigente, jornada habilitada y una sola marca por alumno y jornada.

## Organización del código y siguiente conexión

| Archivo en `frontend/src/features/students` | Responsabilidad |
|---|---|
| `components/StudentEditor.tsx` | Formulario único de alta/edición; envoltorio para abrirlo desde el padrón. |
| `components/NewEnrollmentDialog.tsx` | Coordinar selección, alta dentro del flujo y guardado de matrícula. |
| `components/StudentLookup.tsx` | Resultados acotados, selección y estados de búsqueda. |
| `components/EnrollmentRoomPicker.tsx` | Elección académica mediante controles agrupados y tarjetas. |
| `hooks/useStudentSearch.ts` | Espera entre consultas, cancelación, descarte de respuestas antiguas y reintento. |
| `data/studentSearch.ts` | Contrato de búsqueda y adaptador local. |

Las validaciones de estudiante permanecen en `features/management/domain/registry.ts`, fuera del diseño del formulario. La matrícula reutiliza las reglas de `features/organization/domain/academic.ts`.

Ahora las consultas son locales: el navegador ya conserva el padrón del prototipo. Se normalizan datos al preparar el adaptador y se limita el número de resultados renderizados. La prueba con mil registros verifica ese límite, **no demuestra capacidad de producción ni consultas de base de datos**.

Cuando se implemente el backend, el adaptador HTTP deberá solicitar resultados acotados al servidor, sin descargar todo el padrón para este selector. El servidor deberá aplicar búsqueda, límites, permisos y restricciones de unicidad en la base de datos. La interfaz de búsqueda permite hacer esa sustitución conservando el componente visual; todavía no existe dicha integración ni autenticación productiva.
