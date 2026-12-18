# Guía operativa de conexión y diagnóstico de UniFi Protect

Actualizada: **02/11/2026**, zona America/Lima. Esta es la guía de uso diario; la [investigación de canales](CONECTIVIDAD_UNIFI_PILOTO.md) explica las opciones y límites de la arquitectura. Las instrucciones para agentes están en [AGENTS.md](../AGENTS.md).

## 1. Qué se consiguió y qué significa

El usuario ejecutó `scripts/test-unifi-connection.ps1` desde PowerShell 7 y confirmó una conexión real **después de conectar WiFiman Teleport**. Sin esa conexión VPN, la misma IP abrió Movistar y devolvió 404 para las rutas de Protect.

| Dato observado | Valor del piloto |
|---|---|
| Consola | Cloud Gateway Fiber txdx |
| Dirección LAN usada | `https://192.168.1.1` |
| WAN del Cloud Gateway en la captura | `172.31.252.115`; no es el destino usado en la prueba exitosa |
| Versión del dispositivo en la captura | `5.1.34` |
| UniFi Network | `10.6.109` |
| UniFi Protect, confirmado por la API | `7.3.70` |
| Transporte de la prueba exitosa | WiFiman Teleport activo hacia la red UniFi |
| Cámara | G6 Turret TXDX / UVC G6 Turret |
| Identificador de cámara devuelto | `6ae373a701f04003e40005ac` |
| Estado devuelto | `CONNECTED` |
| Tipos soportados y configurados | `person, vehicle, animal, face, licensePlate` |
| Certificado durante la prueba | Se utilizó `-AllowSelfSigned` |

Esta evidencia acredita las consultas a la API y el estado declarado por Protect en ese momento. No acredita recepción de webhooks, precisión facial, generación de eventos, dirección de paso ni registro de asistencia. `face` en la configuración no demuestra que ya se esté identificando a una persona.

No se conoce una hora exacta de ejecución: se registra la fecha del reporte, sin inventarla. Las IP, versiones e identificador se deben contrastar si cambia la instalación.

## 2. Entender el recorrido de red

El script consulta **Protect en la consola**, no la IP individual de la cámara. La cámara está adoptada por Protect y este responde el inventario.

En la conexión que produjo el error se leyó Wi-Fi de la laptop `172.31.251.114`, con puerta de enlace `172.31.251.5`. Al solicitar `192.168.1.1`, el navegador abrió Movistar. En la captura de UniFi, la LAN del Cloud Gateway también se llama `192.168.1.1`. La ruta de acceso determina a qué equipo se llega; no se debe deducir que dos sitios son el mismo por compartir una IP privada.

Abrir [Site Manager](https://unifi.ui.com) permite administrar la consola con acceso remoto, pero no prueba que un comando de la laptop pueda alcanzar su IP privada. Estar conectado al Wi-Fi de la infraestructura anterior al Cloud Gateway tampoco garantiza acceso a su LAN.

Hay dos caminos iniciales:

| Camino | Preparación | Qué comprobar |
|---|---|---|
| WiFiman Teleport, validado en este piloto | Conectar la VPN al sitio correcto; abrir la app solamente no basta. | Que aparezca conectado y que la dirección abra UniFi. |
| Conexión a la LAN de UniFi | Usar un puerto LAN del Cloud Gateway o un Wi-Fi perteneciente a esa LAN con acceso permitido. | Dirección/puerta de enlace y consola correcta; la prueba por esta vía aún no se documentó como exitosa. |

VLC no necesita permanecer abierto. Cambiar de Wi-Fi, suspender la laptop, reconectar una VPN o modificar rutas puede invalidar el acceso que funcionaba antes.

## 3. Procedimiento reproducible desde cero

### A. Preparar PowerShell

En tu terminal:

```powershell
pwsh --version
```

Debe mostrar versión 7 o superior. Windows PowerShell 5.1 es otro ejecutable (`powershell.exe`); instalar el 7 no cambia necesariamente la terminal que abres por defecto. Usar `pwsh -File` selecciona explícitamente el motor correcto.

Si no está instalado:

```powershell
winget install --id Microsoft.PowerShell --exact --source winget
```

Cierra y vuelve a abrir la terminal después de instalarlo. Referencia: [instalar PowerShell en Windows](https://learn.microsoft.com/en-us/powershell/scripting/install/install-powershell-on-windows).

### B. Entrar en la red correcta

1. Abre WiFiman Desktop si usarás el recorrido validado del piloto.
2. En Teleport, conecta la invitación/perfil del Cloud Gateway correcto y espera estado conectado.
3. Si no existe perfil, un administrador de esa consola debe habilitar Teleport y generar una invitación en Network > Settings > VPN. No compartir el enlace de invitación en el chat o la documentación.
4. Abre `https://192.168.1.1` y verifica que se muestra la consola UniFi esperada.
5. Si aparece Movistar, vuelve a la conexión/ruta. Todavía no envíes la API key a ese destino.

Si estás físicamente junto al equipo, puedes usar la conexión LAN como alternativa. No cambiar subredes ni abrir el panel de administración por Internet como primer intento de reparación.

Referencia: [Teleport VPN](https://help.ui.com/hc/en-us/articles/5246403561495-UniFi-Gateway-Teleport-VPN), [acceso local a UniFi](https://help.ui.com/hc/en-us/articles/28457353760919-UniFi-Local-Management).

### C. Obtener la clave local

En la pantalla de Integraciones de la consola que ya se mostró en este piloto, usar **Create New API Key** y un nombre identificable, por ejemplo `Trener - diagnostico`. Reutilizar una clave válida si ya está disponible; no crear una nueva en cada comprobación.

La clave autentica la consulta. Se pega únicamente en el prompt oculto del script; puede mostrar asteriscos según el terminal. No se coloca en el comando, URL, frontend, capturas, incidencias o Markdown. El token que en el futuro autentique un webhook hacia nuestra plataforma será distinto.

Si la clave se perdió o fue revocada, administrar su sustitución en la consola. No deducir que un 404 implica clave inválida.

### D. Ejecutar la prueba

Desde la raíz de este proyecto, el mismo comando que funcionó fue:

```powershell
pwsh -File .\scripts\test-unifi-connection.ps1 -ConsoleUrl https://192.168.1.1 -AllowSelfSigned
```

El script solicita la clave y realiza solo dos GET:

```text
/proxy/protect/integration/v1/meta/info
/proxy/protect/integration/v1/cameras
```

No sigue redirecciones ni guarda la clave o las respuestas. Muestra el destino de cada consulta y, si falla, la ruta afectada. No modifica la consola, descarga video ni escribe asistencias.

`-AllowSelfSigned` omite la validación de certificado únicamente para estas consultas a la consola local conocida. Sin esta opción se mantiene la validación habitual. Cuando se configure confianza de certificado adecuada, repetir sin ella. No cambia el firewall ni valida la identidad del servidor por sí misma.

Para una comprobación más estricta de la Turret del piloto:

```powershell
pwsh -File .\scripts\test-unifi-connection.ps1 -ConsoleUrl https://192.168.1.1 -AllowSelfSigned -ExpectedCameraId 6ae373a701f04003e40005ac
```

`-ExpectedCameraId` exige que esa cámara exista y esté `CONNECTED`. Sin especificar identificador, `-RequireConnectedCamera` exige al menos una conectada. Una consulta de inventario sin estas opciones puede completarse correctamente aunque no haya cámaras conectadas: la disponibilidad de API y la de la cámara son comprobaciones distintas.

### E. Interpretar el resultado

Para acreditar el objetivo de esta fase, esperar:

- Ambas consultas HTTP correctas y `applicationVersion` válido.
- Inventario con el identificador/modelo esperado.
- Cámara `CONNECTED`, si la finalidad es preparar una prueba con ese equipo.

Una lista con cero cámaras no significa que la API esté caída. Una cámara `DISCONNECTED` tampoco implica que la clave haya fallado. Si se configuró `-ExpectedCameraId`, un cambio de identificador requiere comprobar el inventario y el equipo real; no sustituirlo a ciegas.

## 4. Diagnóstico: si falla una vía, qué probar después

Seguir el orden de la tabla. Tras corregir una causa, repetir la misma prueba y conservar el nuevo resultado. No cambiar dirección, clave, certificado y VPN al mismo tiempo, porque impide saber qué solucionó el fallo.

| Síntoma | Qué sabemos | Primer intento | Si persiste |
|---|---|---|---|
| Error `#requires 7.0` | Se abrió PowerShell 5.1. | Ejecutar con `pwsh -File`. | Instalar el 7 y abrir otra terminal; verificar `pwsh --version`. |
| `pwsh` no reconocido | No se encuentra en PATH de esa terminal. | Reabrir terminal después de instalar. | Abrir PowerShell 7 desde Inicio y comprobar la instalación. |
| Abre Movistar en vez de UniFi | La dirección está llegando a otro panel. | Comprobar Teleport conectado al sitio correcto. | Usar LAN del Cloud Gateway si está disponible; verificar dirección real en la consola. No culpar al almacenamiento ni probar claves en otros equipos. |
| No abre ningún panel / timeout | No tenemos una respuesta utilizable. | Verificar VPN, dirección y conexión de la laptop. | Probar TCP 443 y ruta; después comprobar red/firewall con el responsable. |
| TCP 443 funciona pero falla HTTPS | Existe un servicio TCP, no necesariamente Protect. | Confirmar el destino y revisar el error TLS. | Para el certificado autofirmado de esta consola conocida, probar `-AllowSelfSigned`; si no cambia, revisar el siguiente error. |
| HTTP 404 | Un servidor respondió, pero no ofrece esa ruta. | Confirmar que el panel sea UniFi; este fue el error de Movistar en el piloto. | Comparar la ruta mostrada por el script con Integraciones > API Request Format y la API de Protect instalada. Compartir solo URL, sin clave/cabeceras. |
| HTTP 401 | La petición fue rechazada como no autenticada. | Confirmar clave local correcta y pegado completo. | Comprobar revocación/caducidad y sustituir desde la consola si corresponde; no repetir indefinidamente. |
| HTTP 403 | El servicio rechazó el acceso. | Revisar permisos de integración y acceso al servicio correcto. | Verificar políticas y tipo de clave con el administrador. |
| Versión responde; cámaras falla | API parcialmente accesible para estas consultas. | Anotar la segunda ruta y su código de error. | Revisar ese endpoint/permiso; no declarar que ambas consultas funcionaron. |
| HTTP correcto pero esquema inesperado | La respuesta no cumple el contrato que esperamos. | Verificar destino y versión. | Comparar con la documentación de la versión; no aceptar HTML de login como inventario ni adaptar campos inventados. |
| API correcta; lista vacía | No hay cámaras en el inventario recibido. | Revisar que se consultó la consola que adopta la Turret. | Revisar adopción/visibilidad/permisos en Protect. |
| Cámara `DISCONNECTED` o `CONNECTING` | Protect responde, pero el equipo no está listo. | Revisar estado del equipo, PoE y enlace. | Diagnóstico de red y cámara; no aplicar reset de fábrica automáticamente. |
| `face` aparece, pero no hay reconocimiento | Solo se verificó configuración. | Comprobar almacenamiento y ajustes en Protect cuando esté listo. | Capturar un evento facial real y validar sus datos; un GET no realiza reconocimiento. |
| API responde, pero no llega webhook | Son canales y recorridos de red distintos. | Revisar alarma/disparador, acción POST y URL del receptor. | Verificar autenticación, alcance desde consola al receptor y captura en PostgreSQL. Seguir la [guía del receptor](WEBHOOKS_UNIFI.md). |

Comandos de diagnóstico de solo lectura, en PowerShell:

```powershell
ipconfig
Test-NetConnection 192.168.1.1 -Port 443
route print -4
```

`TcpTestSucceeded: True` no acredita que sea el equipo correcto, ni autenticación, ni API de Protect. Un ping puede estar bloqueado aunque HTTPS funcione. Si `Test-NetConnection` o `Get-NetIPConfiguration` fallan por restricciones CIM de la sesión, no interpretar ese error como caída de la cámara; usar la información de Windows/red, `ipconfig`, las rutas y la consulta HTTPS como evidencias separadas.

No cambiar a la IP WAN de la captura sin comprobar acceso y políticas. Tampoco probar puertos o endpoints privados al azar. Si no hay LAN/VPN disponible, continuar las pruebas offline y dejar la comprobación real como pendiente. Cloud Connector REST es una opción documentada para otro diseño, con credenciales/requisitos propios; no es un reemplazo automático que ya tenga este script. WebSocket oficial requiere conexión directa WSS.

## 5. Cuándo validar y cómo arrancar

| Situación | Acción |
|---|---|
| Trabajo de frontend/datos ficticios | Arranque habitual; no necesita UniFi ni VPN. |
| Cambio de scripts de conexión/arranque | Ejecutar primero las pruebas offline. |
| Comenzar una sesión de integración con cámara | Verificar Teleport/LAN y ejecutar la prueba real o el arranque con validación. |
| Cambiar Wi-Fi/VPN, salir de suspensión o detectar interrupción | Repetir la consulta antes de continuar con la integración. |
| Cambiar clave, firmware, cámara o endpoint | Repetir pruebas del contrato y comprobación real. |
| Probar reconocimiento/webhooks | Exigir además evidencia de evento/envío real; no basta API conectada. |

Arranque habitual de API anterior, worker y frontend:

```powershell
pwsh -File .\scripts\start.ps1
```

Arranque con comprobación de Protect y la Turret **antes de Docker, migraciones y procesos**:

```powershell
pwsh -File .\scripts\start.ps1 -ValidateUniFi -ConsoleUrl https://192.168.1.1 -AllowSelfSigned -ExpectedCameraId 6ae373a701f04003e40005ac
```

La clave se pide solo en la terminal. Si falla la validación, ese intento no arranca servicios ni aplica migraciones. No detiene servicios que ya estuvieran funcionando. Si la validación pasa, siguen las comprobaciones normales de dependencias/puertos y el arranque; todavía pueden fallar por motivos independientes, como Docker detenido.

La validación es puntual: no es monitor continuo, no reconecta Teleport automáticamente ni aporta una conexión de eventos al frontend. Los servicios del proyecto siguen en loopback. Este modo prepara la sesión de trabajo; no convierte el backend antiguo de simulación en el backend de los módulos nuevos.

## 6. Pruebas reproducibles sin hardware

```powershell
pwsh -NoProfile -File .\scripts\tests\test-unifi-connection.tests.ps1
```

Estas pruebas usan respuestas ficticias y una clave ficticia en memoria. Comprueban consultas GET/autenticación, redirecciones desactivadas, TLS solo explícito, rechazo de destino/esquema inválido, diagnóstico HTTP por ruta, estados de cámara y la interrupción del arranque antes de efectos externos. No necesitan VPN, cámara, Docker, dependencias de Python ni Pester y no hacen peticiones de red.

Resultado de esta entrega: **14 pruebas offline aprobadas**, sintaxis correcta en los cuatro scripts modificados/añadidos y 28 enlaces locales válidos en los cinco documentos revisados. No se ejecutó otra consulta real ni se repitieron las suites de aplicación: no se cambió código de frontend/backend ni sus dependencias.

`scripts/check.ps1` incluye esa suite antes de las pruebas de backend/frontend. La comprobación completa sí necesita las dependencias y PostgreSQL del laboratorio; la suite UniFi independiente no. Nunca introducir claves reales en las pruebas offline o CI.

## 7. Evidencia y siguiente fase

Al terminar una prueba, registrar fecha/hora si se conoce, destino verificado, LAN o Teleport, versión, identificador/estado de cámara, resultado y opciones TLS utilizadas. Guardar solo información necesaria para repetirla. No guardar la clave, invitaciones VPN o URLs RTSPS con tokens.

Formato sugerido:

```text
Fecha/hora y zona:
Ejecutó: usuario / agente / entorno automatizado
Transporte: LAN / Teleport
Consola verificada:
Protect:
Cámara / estado:
Opciones de la prueba:
Resultado de versión y cámaras:
Qué falta validar:
```

El éxito real registrado el 02/11/2026 fue ejecutado y compartido por el usuario. Las pruebas automatizadas posteriores de esta entrega son offline: no se atribuye al agente una nueva consulta autenticada al equipo.

La app de captura está implementada, con autenticación y persistencia; su procedimiento está en [WEBHOOKS_UNIFI.md](WEBHOOKS_UNIFI.md). **El usuario ya confirmó que Test Alarm de Protect alcanza el receptor en `192.168.2.1:8010` durante la sesión con Teleport**, con recepciones `ed90c81c-ae01-4fb0-b0f7-7046c3c593e2` y `43ce90fa-f917-4b08-9a9c-4808e00cfff0`. El agente comprobó sus campos/almacenamiento por lectura local. Se acredita el recorrido de esta prueba, que antes no podía inferirse solo del GET. La conectividad por LAN queda como alternativa, no como otra prueba ya ejecutada. Falta homologar eventos faciales reales, identidad, tiempos, identificadores y reglas de ingreso. Se conservan separados ingreso al colegio y asistencia a actividades.
