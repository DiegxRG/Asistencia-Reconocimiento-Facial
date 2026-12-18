# TRENER en el equipo de portería

En esta laptop Windows abre **Iniciar TRENER.cmd** con doble clic. El lanzador comprueba Docker, arranca los servicios locales cuando faltan y abre Ingreso de hoy. Selecciona la ruta efectiva de Windows a 10.51.1.1, verifica el certificado y comprueba el inventario de Protect y la G6 antes de iniciar o reutilizar el receptor.

| Ruta | Destino de la alarma | Origen permitido |
|---|---|---|
| Ethernet física directa | IPv4 de la laptop en el cable, puerto 8010 | 10.51.1.1, pendiente de validar por cable |
| Teleport | 192.168.2.1:8010 | 192.168.15.8 del ensayo |

Si hay dos rutas, manda la elegida por Windows. Para presentar por cable conecta la laptop antes de abrir el lanzador y espera a que reciba su IP. Si falta la ruta se abre WiFiman en modo interactivo. Pulsa Conectar si el túnel aún no está activo. Vuelve a abrir el lanzador tras cambiar de red. El filtro por IP solo sirve para este ensayo aislado. No expongas el receptor a Internet.

**Antes de viajar** sigue la [preparación única por cable](docs/DEMO_FUERA_DE_SEDE.md). El lanzador muestra la URL necesaria pero no modifica la alarma de Protect. La cuenta está cifrada para el usuario local de Windows. Revisa también el [guion de siete diapositivas](docs/PRESENTACION_CLIENTE_TRENER.md).

Elige el modo en la esquina superior derecha de [Ingreso de hoy](http://127.0.0.1:5173/ingreso-hoy). Activa Automático solo en un acceso exclusivo de entrada para el grupo autorizado. Se conserva entre jornadas y reinicios. Desactívalo antes de cambiar el uso del acceso. Quitar o reemplazar la cuenta, cambiar la cámara o cambiar el certificado requiere una nueva activación. Si se interrumpe el transporte HTTPS, el conector reintenta la verificación como máximo una vez por minuto. Los errores de autenticación requieren revisión.

## Si WiFiman muestra «Unable to reach the console»

Con el túnel inactivo, **Iniciar TRENER.cmd** revisa el servicio antes de abrir WiFiman. **Reparar WiFiman.cmd** ejecuta la misma verificación a petición y continúa con el inicio habitual. La verificación no se ejecuta en segundo plano. Si Windows pide elevación, comprueba que acabas de iniciar la recuperación.

Para el cliente Windows 1.3.3 de este equipo, la herramienta inicia el servicio si está detenido o corrige la combinación exacta de huellas observada el 18/12. Conserva el ejecutable anterior junto al servicio con extensión .bak. Requiere conservar la copia verificada en `.local/wifi-verify-133/wifiman-desktopd.exe`. Ante una versión desconocida no reemplaza archivos. No desconecta un túnel activo. Si el servicio falla tras el reemplazo intenta restaurar la copia anterior. No reinstala la aplicación ni modifica perfiles.

Tras recuperar el túnel, el inicio intenta una sola revalidación del conector si quedó pausado por transporte HTTPS. No reintenta rechazos de autenticación ni activa Teleport por cuenta propia.

El gateway puede figurar en línea aunque el túnel no se haya establecido. El lanzador exige que la IP del túnel permanezca disponible durante 15 segundos seguidos y verifica el certificado antes de iniciar el receptor. Si WiFiman desconecta durante ese intervalo, la cuenta vuelve a cero. Tras dos minutos se puede pedir otra espera sin reiniciar el portal. La espera no corrige un fallo del propio servicio de WiFiman.

Mientras Teleport esté desconectado, usa el portal para consultas y registros manuales. No cuentes con recibir automáticamente los pasos de ese intervalo. Si la desconexión se repite, registra la hora exacta y compara el inicio del adaptador en Windows con el fallo del eco UDP de WiFiman. No cambies la contraseña de Protect por este síntoma.

## Prueba de paso

1. Revisa en Cámaras e identidades → Configuración escolar que la ficha esté vinculada. La matrícula debe estar vigente.
2. Pasa una vez. Espera la consulta de Protect. Si aún no aparece el grupo, el backend realiza hasta cinco reintentos adicionales. Las capturas múltiples requieren revisión incluso cuando apuntan al mismo perfil. No se marca por nombre.
3. Comprueba el origen, la hora de ingreso y el estado. Los pasos posteriores conservan la primera marca. Las detecciones previas pueden seguir en el historial sin ser marcas. La API no convierte avisos anteriores a la activación en ingresos automáticos.
4. Contrasta los resultados en Asistencia, Salones y Reportes para la misma fecha de Lima.

## Alcance

La fuente operativa es PostgreSQL. El portal consulta la jornada y las matrículas mediante la API local. El padrón, el horario y los ingresos se gestionan mediante Padrón escolar, Jornada escolar e Ingreso de hoy. Los formularios antiguos que solo guardaban cambios en el navegador no escriben en esta base. Los datos locales anteriores del navegador están fuera del flujo operativo. El lanzador no despliega la aplicación en otra computadora. Para el piloto se mantiene el acceso local, sin autenticación multiusuario ni garantías de disponibilidad de producción.

Si hay un arranque interrumpido, usa scripts/stop.ps1 para detener la API y el frontend registrados y vuelve a abrir el lanzador. Ese script no detiene PostgreSQL, WiFiman ni el receptor independiente.
