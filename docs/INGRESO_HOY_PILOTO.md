# Ingreso de hoy: piloto persistente

Abrir [Ingreso de hoy](http://127.0.0.1:5173/ingreso-hoy) después de iniciar `scripts/start.ps1`. El script aplica la migración y carga de forma idempotente el padrón ficticio si todavía no hay participantes importados. Para una prueba manual, usar una fecha que ya haya pasado y seleccionar **Registrar ingreso** en la fila de un alumno sin marca. Ingresar la hora real de ensayo en Lima y anotar cómo se verificó. Volver a la jornada y abrir **Detalle** para consultar ambas horas, el origen y la comprobación.

## Reglas de esta entrega

- Un portón y un turno de ensayo. La configuración inicial es lunes a viernes, `08:00` y cinco minutos de tolerancia. `08:05:00` es puntual; `08:05:01` es tardanza.
- Se muestra el padrón de PostgreSQL vigente en la fecha consultada. La fecha inicial de una matrícula se incluye; su fecha efectiva de retiro se excluye. Un alumno vigente sin ingreso figura como «Sin marca», sin ausencia automática.
- La API recibe el código institucional, la fecha, la hora de ingreso en Lima y la comprobación. Rechaza ingresos futuros, matrículas no vigentes y comprobaciones vacías. PostgreSQL conserva una marca por alumno y fecha; si llega un duplicado devuelve la marca original sin sobrescribirla.
- PostgreSQL asigna la hora de registro. El servidor asigna el actor fijo **Operador local del piloto**. El actor identifica el origen local del ensayo, no autentica al operador individual. Los endpoints se limitan a desarrollo y loopback.
- Los demás módulos académicos conservan sus datos de demostración del navegador. Las marcas de este piloto se consultan en **Ingreso de hoy**, sin sincronización con esos módulos. La captura UniFi no genera marcas.

## Importar el padrón del piloto

En [Gestión del colegio > Padrón del piloto](http://127.0.0.1:5173/gestion/padron-piloto), arrastra un CSV a la zona de carga o pulsa **Seleccionar archivo**. Comprueba el nombre del archivo, abre la vista previa y confirma si los datos son correctos. El archivo debe estar en UTF-8 y admite coma o punto y coma como separador, hasta 1000 filas y 512 KiB. Ejemplo:

```csv
codigo,nombre,grupo,vigente_desde,vigente_hasta
PILOTO-099,Persona de prueba,Piloto empresa,2026-12-04,2027-01-01
```

`vigente_hasta` es la primera fecha en que la matrícula ya no está vigente. Se pueden añadir períodos nuevos sin superposición. Un registro idéntico queda sin cambios; si un código se usa con otro nombre, grupo o período superpuesto, la importación completa se rechaza. La importación no reemplaza matrículas previas ni trata la omisión de una fila como retiro. Conserva las marcas y los datos de ensayo existentes.

El listado provisional facilitado por el usuario se preparó en `.local/padron-piloto.csv` para revisión. Usa códigos de prueba, sin fotos ni vínculos de Protect. Se incluye al grupo en «Ingreso de hoy» una vez confirmado el CSV.

Tras confirmar el padrón, el 04/12/2026 se cerraron las cuatro matrículas de demostración vigentes con esa fecha efectiva. La jornada mostró siete participantes importados y ninguna matrícula de demostración. Las dos marcas de ensayo del 02/12 se conservaron. Se comprobó que volver a ejecutar la carga inicial no reactivaba las matrículas cerradas.

Verificación de la importación: 87 pruebas de backend, 107 de frontend y 52 de scripts aprobaron, junto con la compilación. Las pruebas usaron datos ficticios e incluyeron un archivo de 1000 filas, conflictos de códigos, vigencia e importación repetida sin duplicar ni sobrescribir marcas. La vista previa del archivo local devolvió siete filas sin errores; el padrón no se guardó durante la comprobación.

## Horario y calendario

En [Gestión del colegio > Jornada del piloto](http://127.0.0.1:5173/gestion/jornada-piloto), selecciona los días de la semana, la hora de ingreso y la tolerancia. Indica desde qué fecha aplican. La tolerancia admite de 0 a 180 minutos y el límite puntual queda dentro de la misma jornada. En el calendario, los feriados y suspensiones se registran como **Sin jornada**. Una excepción de **Horario especial** también puede habilitar una recuperación en sábado o domingo. Las excepciones tienen prioridad sobre el horario semanal.

PostgreSQL guarda horarios y excepciones. Las jornadas cerradas muestran «Sin jornada» y rechazan registros manuales. Los cambios se aplican desde hoy o una fecha futura y se rechazan si afectarían marcas existentes. La migración `261a62543985` activa la configuración inicial desde el día de instalación; las fechas anteriores conservan la regla original del ensayo. El colegio debe confirmar el horario definitivo y su calendario.

Al pulsar **Quitar excepción**, el portal pide confirmación con la fecha y el motivo. Solo al confirmar se retira la excepción y vuelve a aplicarse el horario semanal de esa fecha.

Verificación: 94 pruebas de backend y 111 de frontend aprobadas, junto con la compilación. Tras aplicar la migración y reiniciar la API, el portal devolvió el horario inicial de lunes a viernes, los siete participantes vigentes y las dos marcas históricas del 02/12/2026.

## Verificación

Ejecutar `pwsh -NoProfile -File .\scripts\check.ps1` con PostgreSQL disponible. Las pruebas de API verifican vigencia, límite exacto, trazabilidad, rechazos, persistencia al abrir una nueva sesión, recarga idempotente y concurrencia. Las pruebas de navegador simulado verifican el registro, el detalle y la respuesta a un duplicado o a un fallo de guardado.

Resultado: 81 pruebas de backend, 104 de frontend, 52 de scripts y compilación TypeScript/Vite aprobadas. Tras aplicar la migración `c521c8deb013`, se registraron dos ingresos de ensayo en la jornada del 02/12/2026, se verificó que un duplicado conservó la marca original y que ambas marcas persistieron tras reiniciar la API. La jornada del 03/12/2026 quedó disponible con cuatro alumnos vigentes sin marca.

## Presentación con Protect · 17/12/2026

Abrir [Ingreso de hoy](http://127.0.0.1:5173/ingreso-hoy) con jornada abierta y receptor activo. La jornada actual se actualiza cada cinco segundos mientras no se esté revisando una ficha. Tras una pérdida de conexión usar **Actualizar jornada**.

- **Identificar participante** permite elegir una ficha vigente por nombre, código y grupo. El nombre del aviso solo orienta. Verificar el cruce con el adulto, revisar la hora de Lima, describir la comprobación, confirmar y guardar. Esta decisión se limita a esa detección.
- **Vincular perfil** aparece para un grupo nativo cotejado sin vínculo. Comprobar la identidad antes de guardar. El vínculo persistente combina consola y grupo con el código interno. Registrar el ingreso es una decisión separada.
- **Varios grupos faciales** requiere revisión. Evitar atribuir el aviso a una sola persona. Las marcas se conservan por participante y fecha. Comprobar el detalle tras recargar.

Ver [prueba del conector y limitaciones](ALCANCE_G6_TURRET_ASISTENCIA.md#prueba-reproducible-con-cuenta-propia).

## Vista escolar de demostración · 17/12/2026

La pantalla distingue la última detección de la hora registrada para calcular puntualidad. El filtro por salón afecta al padrón y sus totales. Las detecciones corresponden a todos los salones. La presentación de las siete fichas de Piloto empresa simula 3.º A, 4.º B y 5.º C de secundaria exclusivamente en esta pantalla. La matrícula, los códigos internos, los vínculos y las marcas permanecen sin cambios. El aviso «Verificando identidad» indica que el conector está esperando datos de Protect. Para probar la recuperación, esperar el resultado sin volver a comprobar manualmente.

## Si la pantalla muestra HTTP 500

El 04/12/2026 el frontend respondía en `5173` y PostgreSQL estaba activo, pero la API no escuchaba en `8000`. Vite devolvía HTTP 500 al intentar reenviar `/api/pilot/ingress`. Se inició la API y se verificó desde `5173` la jornada con cuatro alumnos vigentes sin marca. Si ocurre de nuevo, comprobar primero `http://127.0.0.1:8000/api/health`. Para iniciar los servicios juntos, seguir el [procedimiento de arranque](../README.md#iniciar-y-detener).
