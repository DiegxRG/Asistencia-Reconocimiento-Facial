# Receptor de webhooks UniFi: implementación y prueba del piloto

Actualizado: 03/11/2026. **Envío de Test Alarm desde Protect confirmado y persistido en PostgreSQL**, además de pruebas locales y automatizadas. Esta fase captura mensajes; no genera asistencia ni conecta todavía el nuevo padrón del frontend al backend. El secreto del receptor se guarda una vez y se reutiliza en arranques y pruebas.

### Evidencia del envío de prueba desde Protect

El usuario guardó la alarma de prueba y ejecutó Test Alarm. Aparecieron dos recepciones nuevas, con par HTTP coincidente con la WAN del Cloud Gateway (`172.31.252.115`):

| Recepción | Hora UTC del 02/11/2026 | Tamaño | Evidencia |
|---|---|---|---|
| `ed90c81c-ae01-4fb0-b0f7-7046c3c593e2` | `17:20:44.035108+00:00` | 326 bytes | El agente verificó JSON, campos y correspondencia del hash con los bytes almacenados. |
| `43ce90fa-f917-4b08-9a9c-4808e00cfff0` | `17:23:46.239822+00:00` | 327 bytes | El agente verificó que la referencia del disparador coincide con el UUID aportado por el usuario. |

La última recepción corresponde a las 12:23:46.239822 en America/Lima y tiene SHA-256 `ce2be036ceb19e4a68e3b38af00c0c5dae3b12d9aac1664d0eb54471d20e074b`. La anterior tiene SHA-256 `18dfb789e513ebc709cf1a4faaf1b491034e7ec8c0a4fbe2bb48ca1d90291bc3`. El destino usado fue el receptor en `192.168.2.1:8010`, durante la sesión con Teleport. El usuario realizó la acción en la consola; el agente leyó las filas para inspección saneada, no activó remotamente la alarma.

Se comprobó el recorrido de esta prueba: **Protect → receptor autenticado → PostgreSQL**. No acredita detección facial real, generación de asistencia, carga sostenida, entrega garantizada durante cortes o conectividad futura sin verificar de nuevo la ruta.

### Qué identificador conservar

El usuario indicó que Protect asignó `47cbc6ee-1f4d-47dd-bce6-b32a93ce7319`. En la recepción `43ce90fa-f917-4b08-9a9c-4808e00cfff0` aparece exactamente en:

```text
alarm.conditions[0].condition.value
alarm.triggers[0].value
```

En este mensaje es la referencia del **disparador webhook**. Se conserva como la emite Protect; no hace falta sustituirla por `trener-prueba-webhook` ni por un nombre de ejemplo. El nombre visible de la alarma, la referencia del disparador, un posible `eventId` del origen y el UUID de recepción de nuestra tabla cumplen funciones diferentes. Este UUID no identifica un alumno ni cada aparición y no se puede usar por sí solo para deduplicar todas las entregas.

En los mensajes inspeccionados se observaron campos superiores `alarm` y `timestamp`; dentro de `alarm`, `name`, `sources`, `conditions` y `triggers`. La primera entrega de prueba incluye en un disparador `key`, `value`, `device`, `eventId` y `timestamp`; `key` es `webhook`. Que aparezcan esos campos en Test Alarm no homologa su significado ni su estabilidad para eventos faciales. El nombre de la última alarma contiene «Trener»; no se publican cuerpos completos ni cabeceras con secretos.

### Evidencia del POST local ejecutado por el usuario

El 02/11/2026 el usuario confirmó una ejecución real de `test-unifi-webhook.ps1` contra el receptor local y la posterior lectura de PostgreSQL con `show-unifi-receipts.ps1`:

| Campo | Resultado |
|---|---|
| Recepción | `6832e59e-3922-4c5d-92ec-6527f09d1db7` |
| Hora UTC | `2026-11-02T16:49:56.760171+00:00` |
| Hora America/Lima | `2026-11-02T11:49:56.760171-05:00` |
| Par HTTP | `127.0.0.1` |
| Tamaño | 149 bytes |
| SHA-256 | `4a6b3b345b2e15820ad3791be805457d7040aa65d24c3181e8aa83e03e31d757` |

Esto confirma el POST ficticio, su autenticación y persistencia local; el emisor fue el script del usuario, no Protect. No se recibió ni se reconoció un rostro en esta prueba.

En la revisión posterior se observó una interfaz activa de túnel `wgwfmfbaa43a3` con IPv4 `192.168.2.1/32`, y Wi-Fi `172.31.251.114/24`. `192.168.2.1` es un **candidato de destino en la laptop** para ensayar el recorrido de vuelta por VPN, todavía sin envío confirmado desde Protect. Es una observación de esa sesión, no una IP fija garantizada: volver a comprobarla antes de repetir la configuración. El usuario prefiere la comodidad de WiFiman y también puede usar LAN si ese recorrido no funciona.

**Comprobación posterior confirmada por el usuario:** al enviar el POST ficticio con `-ReceiverUrl http://192.168.2.1:8010/integrations/unifi/protect/webhook`, el receptor confirmó el guardado de la recepción `63b7f879-4d8d-48b6-9f98-fcfaeef98293`. El listado posterior confirmó hora `2026-11-02T17:01:14.541291+00:00` (12:01:14.541291 en America/Lima), par `192.168.2.1`, 149 bytes y SHA-256 `4dd50eb8ad713c360ab87153cb1c31750d16022bdaabe67b8ed73c81a9787dfb`. Esto acredita acceso desde la propia laptop al receptor por esa dirección y persistencia, no alcance desde Protect.

Historial anterior al éxito: un listado compartido después de configurar la alarma todavía mostraba solo las dos pruebas locales. Después se corrigieron disparador/acción, se guardó la alarma y se ejecutó la confirmación de Test Alarm. Las recepciones nuevas documentadas arriba acreditan esa etapa posterior; leer de nuevo las dos filas locales anteriores no la acreditaba.

## 1. Qué se construyó y por qué

Una aplicación FastAPI de entrada independiente, dentro del mismo backend, expone solamente:

| Método/ruta | Función |
|---|---|
| `POST /integrations/unifi/protect/webhook` | Autenticar, validar y conservar una entrega. |
| `GET /health` | Comprobar configuración del secreto y acceso a la tabla. No devuelve mensajes ni secretos. |

No expone documentación interactiva, lectura de mensajes, simulador, alumnos ni administración. El backend anterior y el frontend continúan en sus puertos de loopback. El receptor se inicia explícitamente, en primer plano, por defecto en `127.0.0.1:8010`.

Cada entrega autorizada crea una fila de `unifi_webhook_receipts` con UUID propio, hora UTC de recepción, dirección del par HTTP, tipo de contenido, tamaño, SHA-256 y cuerpo original en bytes. No se guardan cabeceras ni la clave de autorización. La dirección del par puede ser la consola, NAT o proxy; no acredita por sí sola la cámara que generó el evento. El lanzador desactiva interpretación de cabeceras de proxy.

Se conserva el cuerpo original para poder estudiar un contrato todavía desconocido. Un campo `studentId`, una etiqueta facial o un nombre dentro del JSON no asignan alumno ni crean asistencia. No se confunde el UUID de recepción que generamos con un identificador de evento de Protect.

Dos entregas idénticas crean dos recepciones, con el mismo hash y UUID distintos. Esto permite investigar reenvíos sin descartar apariciones legítimas. La deduplicación de efectos se diseñará cuando conozcamos el identificador y comportamiento reales del origen.

La respuesta `202` se devuelve **después del commit** en PostgreSQL. Incluye `receipt_id`, `stored: true`, `status: captured` y `attendance_created: false`. Si falla la base de datos, devuelve `503`; no confirma guardado. Esto no garantiza que Protect reintente un mensaje perdido.

## 2. Credenciales y preparación una sola vez

La API key de Protect sirve para **laptop → Protect**: consultar versión y cámaras. El secreto del receptor sirve para **Protect → plataforma**: aceptar sus mensajes. Son accesos a servicios diferentes. Mantenerlos separados permite cambiar el secreto del webhook sin cambiar el acceso a la consola; no obliga a introducirlos cada vez que se desarrolla.

Si ya configuraste una alarma y funcionó, **conservar exactamente su secreto**. Para guardarlo una vez, desde la raíz:

```powershell
pwsh -File .\scripts\configure-unifi-webhook.ps1
```

El prompt oculta el valor. No genera uno nuevo ni cambia Protect. Si omites este paso, el primer arranque del receptor o POST ficticio lo pide y lo guarda; los siguientes reutilizan el archivo. No ejecutar este configurador en cada arranque.

Se guarda en `.local/unifi-webhook.json`, ignorado por Git. Es un archivo local en texto con una credencial: no compartirlo ni incluirlo en capturas/documentación. El arranque la pasa solamente al proceso del receptor y restaura el entorno anterior al terminar. La misma lectura se reutiliza en el script de POST ficticio, sin pedirla de nuevo. La prioridad es: `UNIFI_WEBHOOK_TOKEN` del entorno de proceso → archivo privado → prompt y guardado inicial. Una configuración inválida falla sin regenerarla ni sobrescribirla automáticamente.

Para copiarla al portapapeles y pegarla en la autenticación de la alarma, sin imprimirla:

```powershell
pwsh -File .\scripts\configure-unifi-webhook.ps1 -CopyToClipboard
```

Esta copia es explícita; no se modifica el portapapeles en los arranques. Si eliges cambiar el secreto mediante el configurador, actualizar también la alarma y reiniciar el receptor: el proceso en ejecución conserva el valor que cargó al iniciar. Una variable `UNIFI_WEBHOOK_TOKEN` explícita prevalece sobre el archivo, sin sobrescribirlo.

La API key de Protect del panel se configura por separado **una vez** con `configure-unifi-monitor.ps1`; el panel la reutiliza. El diagnóstico puntual antiguo sigue pidiéndola por ejecución, mientras `diagnose-unifi-monitor.ps1` usa la guardada. El arranque habitual `start.ps1` no solicita claves.

Solo para una instalación nueva que aún no tiene secreto/alarma, usar un valor aleatorio de entre 32 y 256 caracteres ASCII visibles, sin espacios. Para generarlo en una terminal local:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
```

Guardar ese valor con el configurador y usarlo en la alarma. No enviarlo por chat, capturas, enlaces ni comandos con el valor escrito. El comando genera un secreto para esta integración, no una API key de la consola. No ejecutarlo para reemplazar el secreto de una alarma que ya funciona.

Autenticación soportada:

- **Bearer**: `Authorization: Bearer <secreto del receptor>`.
- **Basic**, si es la opción disponible en la consola: usuario `trener`, contraseña igual al secreto del receptor.

No acepta secretos en la query de la URL ni como sustituto dentro del JSON. Con secreto ausente/inválido de configuración, falla cerrado con `503`; credenciales de petición incorrectas reciben `401`. No se presume que esta versión ofrezca firma HMAC de mensajes.

## 3. Primera prueba: receptor en loopback

No necesita conexión con la cámara. Sí necesita el entorno Python preparado y PostgreSQL en ejecución. Para iniciar solamente PostgreSQL si está detenido:

```powershell
docker compose up -d --wait db
```

En la terminal A, desde la raíz:

```powershell
pwsh -File .\scripts\start-unifi-webhook.ps1
```

El script reutiliza el secreto guardado; solo si falta archivo/variable de proceso lo pide y conserva para la próxima vez. Aplica las migraciones pendientes y luego inicia el receptor. Las migraciones de captura no transforman alumnos ni asistencias. El script no inicia API, worker ni frontend. Ctrl+C detiene este receptor.

En la terminal B:

```powershell
Invoke-RestMethod http://127.0.0.1:8010/health
pwsh -File .\scripts\test-unifi-webhook.ps1
```

La primera llamada debe devolver `status: ready`, `purpose: webhook_capture`. La segunda reutiliza el secreto guardado y envía un mensaje ficticio con `sent_by: local_test_script`. Debe mostrar un identificador de recepción guardada. Ese resultado prueba el receptor; **no prueba envío desde Protect**.

Para comprobar el registro desde PostgreSQL:

```powershell
pwsh -File .\scripts\show-unifi-receipts.ps1 -Limit 10
```

Para inspeccionar el JSON de una recepción concreta, reemplaza el valor por el UUID recibido:

```powershell
pwsh -File .\scripts\show-unifi-receipts.ps1 -ReceiptId 'UUID-DE-LA-RECEPCION'
```

La consulta se realiza localmente mediante la configuración de PostgreSQL. El receptor no ofrece un endpoint público de lectura. Compartir solo fragmentos necesarios del cuerpo para investigar, eliminando datos personales, tokens o URLs con credenciales si llegaran a aparecer.

## 4. Segunda prueba: recepción desde Protect, por LAN o VPN verificada

El usuario confirmó que puede conectar físicamente la laptop a la LAN del Cloud Gateway. Se conserva como alternativa de diagnóstico. El recorrido de vuelta ya se comprobó para Test Alarm hacia el receptor en `192.168.2.1` durante la sesión Teleport; no hace falta mover la laptop para acreditar nuevamente ese éxito histórico. Si cambia la conexión, repetir la prueba o usar LAN para aislar problemas.

Como alternativa de comodidad, si se conserva la interfaz de túnel observada en esta sesión, se puede ensayar primero:

```powershell
pwsh -File .\scripts\start-unifi-webhook.ps1 -ListenAddress 192.168.2.1
```

Detener antes con Ctrl+C el receptor que estaba en loopback; el nuevo arranque reutiliza el secreto guardado. En Protect, la URL candidata sería `http://192.168.2.1:8010/integrations/unifi/protect/webhook`. Una consulta a `http://192.168.2.1:8010/health` desde la laptop solo comprueba que escucha allí: el envío desde Protect sigue siendo la prueba del recorrido. Si no llega, revisar ruta/firewall y usar la conexión LAN descrita a continuación, sin concluir que el receptor o PostgreSQL fallan.

**Si vuelves a usar el script de POST después de cambiar la dirección de escucha**, también debes cambiar su destino. En otra terminal:

```powershell
pwsh -File .\scripts\test-unifi-webhook.ps1 -ReceiverUrl http://192.168.2.1:8010/integrations/unifi/protect/webhook
```

Sin `-ReceiverUrl`, el script sigue usando `127.0.0.1`. Un receptor enlazado exclusivamente a la IP de VPN/LAN no tiene por qué escuchar también en loopback. El script muestra la URL elegida antes de obtener el secreto guardado y la incluye en sus errores sin mostrar credenciales.

En PowerShell, copiar únicamente las instrucciones de los bloques de comandos: las líneas `Secreto...`, `Recepción ficticia guardada...` y el JSON que devuelve la consulta son **salida**, no instrucciones para ejecutar. Introducir solo el valor del secreto cuando el prompt lo pida. Si aparece el prompt de continuación `>>` por haber pegado una salida incompleta, Ctrl+C en la terminal de pruebas permite volver al prompt normal; mantener la terminal del servidor abierta.

La corrección del diagnóstico/destino se verificó con **10 pruebas offline de scripts webhook** y las 14 de consulta UniFi; incluye URL explícita y fallo de conexión con detalles sensibles simulados. El usuario reportó un POST fallido después del cambio de escucha y seguía viendo únicamente la recepción anterior. Ese reporte no confirma una nueva entrega ni permite afirmar que el receptor estuviera escuchando en ese momento; hay que comprobarlo con la URL correspondiente.

1. Conecta la laptop a la LAN de UniFi y ejecuta `ipconfig`.
2. Identifica la IPv4 de **la laptop** en esa LAN. No usar `192.168.1.1` como IP del receptor: es la consola del piloto.
3. Detén el receptor anterior con Ctrl+C si estaba en loopback.
4. Inícialo en esa IPv4, sustituyendo el ejemplo `192.168.1.50` por tu valor real:

```powershell
pwsh -File .\scripts\start-unifi-webhook.ps1 -ListenAddress 192.168.1.50
```

El lanzador exige una IPv4 concreta de una interfaz activa; rechaza `0.0.0.0` y direcciones ajenas a la laptop. Esto evita publicar sin querer todas las interfaces. No abre reglas de firewall ni configura VPN automáticamente.

La URL de entrega del ejemplo sería:

```text
http://192.168.1.50:8010/integrations/unifi/protect/webhook
```

Esta dirección es un ejemplo de laptop; no se descubrió ni verificó como dirección actual. Primero comprobar el receptor en ella desde la propia laptop y después desde el origen. Si Windows bloquea entradas, revisar una regla TCP 8010 acotada a la interfaz/red/origen del piloto con el responsable de red; no desactivar todo el firewall.

HTTP queda limitado al piloto en LAN/VPN controlada. Para un recorrido por Internet o despliegue estable se requiere HTTPS con confianza de certificado y una configuración de red apropiada. `-AllowSelfSigned` del script de consulta a Protect no modifica la confianza TLS con la que Protect contactará al receptor.

## 5. Configuración de la alarma en Protect

### Alarma de rostros conocidos

Para recibir avisos personales, editar `LAB - Asistencia Facial`, conservar la acción Webhook y usar **Add Action > Notify**. Seleccionar la cuenta destinataria en **Receivers** y guardar. En la tabla de Alarm Manager, la columna **My Notifications** permite activar la campana (push) y el sobre (correo) para la cuenta seleccionada. La [guía de Ubiquiti](https://help.ui.com/hc/en-us/articles/27721287753239) documenta la opción Notify y los ajustes por usuario. El disparador **Known Faces** cubre los perfiles que Protect reconoce en la cámara seleccionada; las notificaciones personales y el POST a Trener se verifican por separado.

El usuario compartió una notificación de Protect por reconocimiento de un rostro conocido con la G6 Turret. Esto confirma la identificación y la notificación en Protect, pero todavía no hay una recepción de ese evento facial verificada en Trener.

En la alarma **ID > Person ID > Known Faces**, seleccionar la cámara y añadir la acción **Webhook > Custom Webhook**. En **Delivery URL**, usar `http://IP-DEL-RECEPTOR:8010/integrations/unifi/protect/webhook`, sustituyendo `IP-DEL-RECEPTOR` por la IPv4 del equipo que ejecuta el receptor y a la que Protect puede llegar. Configurar **POST**. El arranque habitual usa **Bearer** con el secreto del receptor. Para elegir **None**, usar el modo de piloto descrito abajo. Después de verificar la entrega con Test Alarm, provocar un nuevo reconocimiento y comprobar su recepción por separado. El contenido de la notificación por correo no garantiza que el POST incluya los mismos datos de identidad.

### Piloto con Authentication: None

En desarrollo, `-TrustedProtectIp` activa la captura sin token para una única IPv4 privada de origen. El receptor verifica el par TCP real e ignora `X-Forwarded-For` y `Forwarded`. Cualquier otro origen recibe `403`. Una IP puede corresponder a un NAT compartido; usar este modo solo en LAN/VPN controlada y sin proxy ni publicación a Internet. El arranque normal mantiene Bearer/Basic.

Ejemplo para el recorrido Teleport del piloto. Verificar las dos IP antes de reutilizarlas: `192.168.2.1` fue la IP de escucha de la laptop y `172.31.252.115` fue el par observado en los Test Alarm de Protect. Si el recorrido LAN/VPN cambia, el par puede ser distinto.

```powershell
docker compose up -d --wait db
pwsh -File .\scripts\start-unifi-webhook.ps1 -ListenAddress 192.168.2.1 -TrustedProtectIp 172.31.252.115
```

Mantener el receptor abierto. En Protect, seleccionar **POST** y **Authentication: None**, guardar y disparar **Test Alarm**. Ejecutar `pwsh -File .\scripts\show-unifi-receipts.ps1 -Limit 5` en otra terminal. El POST ficticio desde la laptop no sirve para esta prueba: no se origina en la IP autorizada. El receptor conserva el mensaje y no crea asistencia.

Verificación del 01/12/2026: 70 pruebas de backend con PostgreSQL aislado, 25 de scripts webhook y 14 de conectividad aprobadas. El equipo no tenía activa la interfaz Teleport del piloto. La entrega real con `Authentication: None` queda pendiente de comprobar desde Protect.

Diagnóstico de red del mismo día: la salida de `ipconfig` compartida por el usuario y la comprobación local mostraron Wi-Fi en `192.168.15.9` y una interfaz de Cloudflare WARP, sin una interfaz Teleport con `192.168.2.1`. PostgreSQL escuchaba en `127.0.0.1:55432`, pero no había receptor escuchando en el puerto 8010. La IPv4 Wi-Fi no queda validada como destino de Protect. Repetir el diagnóstico tras conectar WiFiman al sitio del piloto.

Tras reconectar Teleport, el usuario confirmó la IPv4 `192.168.2.1/32` en su túnel. Se inició el receptor en esa dirección con `-TrustedProtectIp 172.31.252.115`; la consulta local a `/health` devolvió `ready`. La última recepción seguía siendo la prueba del 02/11/2026. Falta disparar Test Alarm desde Protect y verificar una recepción nueva con el modo sin token.

En la revisión posterior solicitada por el usuario, `/health` seguía en `ready` y PostgreSQL conservaba las mismas cuatro recepciones del 02/11/2026. Un POST de control desde la propia laptop recibió el `403` esperado del modo sin token, porque no se originó en la IP autorizada. Esta prueba solo confirma el filtro local. Sin un resultado de entrega de Protect, no se distingue falta de envío, fallo de red o rechazo por el receptor.

El usuario compartió una identificación facial reciente de la G6 Turret en Protect. No apareció una recepción nueva en Trener. Para la próxima prueba, la terminal del receptor muestra `Webhook UniFi: origen=... HTTP=...` al procesar un POST en la ruta esperada. Registra solo la IP de origen y el código HTTP, sin incluir cuerpo, credenciales ni URL. `202` confirma guardado; `403` señala un origen distinto de la IP permitida. Si no aparece línea, revisar si la acción quedó guardada y el recorrido de Protect hacia el receptor.

Con el receptor reiniciado en `192.168.2.1:8010`, el registro mostró `Webhook UniFi: origen=192.168.15.8 HTTP=403`. No apareció una recepción nueva. El POST alcanzó el receptor, pero su origen no coincidía con `172.31.252.115`, la IP permitida de la prueba anterior. Falta confirmar que `192.168.15.8` corresponda al Cloud Gateway actual antes de autorizarla y repetir Test Alarm. El rechazo no permite identificar el contenido del POST.

El usuario compartió la pantalla de UniFi Network que identifica `192.168.15.8` como IPv4 WAN del Cloud Gateway. Se reinició el receptor en la misma URL con `-TrustedProtectIp 192.168.15.8`. `/health` volvió a responder `ready`. Al revisar tras el reinicio todavía no había un POST nuevo registrado; falta repetir Test Alarm.

Al revisar de nuevo el 01/12/2026 se encontró un POST desde `192.168.15.8` con `HTTP 202`, guardado en PostgreSQL a las 18:52:24 (America/Lima) como `b37f81a2-e0e2-481f-9d82-265f1457db33` (414 bytes). Esto acredita el recorrido a `192.168.2.1:8010` con Teleport y el modo sin token restringido a esa IP. El mensaje corresponde a `LAB - Asistencia Facial` e incluye el disparador `face_known`, un `eventId` y un timestamp. No incluye un identificador explícito de persona y el campo `device` no coincide con el ID de inventario de la G6 Turret verificado anteriormente. La lectura local no acredita si el envío salió de Test Alarm o de una nueva detección. Se requiere correlacionar otro mensaje con un reconocimiento en Protect antes de usarlo para asistencia.

A las 18:57:16 (America/Lima) se guardó una segunda entrega desde `192.168.15.8` con `HTTP 202`: `96d493a6-7b93-4e18-925b-7044662174d2` (1225 bytes). En el disparador `face_known`, `value` coincide con el nombre configurado del rostro de prueba. El JSON no mostró un identificador estable de persona. El `eventId` coincide con `sourceEvent.id`; `sourceEvent.camera` coincide con el ID de inventario de la G6 Turret; la hora del disparador es 18:57:16.293. Esto confirma que el mensaje transporta el nombre, la cámara y la hora en esta muestra. No se debe vincular automáticamente por nombre al padrón ni usar la identificación facial como prueba de cruce.

La comparación de los dos cuerpos guardados muestra que `conditions[].condition.source` se repite en ambos. En esas condiciones no existe `condition.value`. En la segunda entrega, `triggers[].value` y `triggers[].group.name` contienen el mismo nombre visible; la primera entrega no incluye esos campos. En la segunda, `sourceEvent.pk` y `_pk` también coinciden con el ID de evento; `zones.line` está vacío. Ningún campo observado permite asociar de forma estable el rostro a la persona ni vincularlo a un usuario de `ulp-users`. La comprobación se realizó por lectura local de PostgreSQL, sin consultar esa API.

### ¿Se puede consultar el `eventId` por API?

El 01/12/2026 se revisaron las especificaciones oficiales de Protect [7.3.70](https://developer.ui.com/protect/v7.3.70/openapi.json) y [7.4.112](https://developer.ui.com/protect/v7.4.112/openapi.json). Ninguna documenta un GET REST de eventos por ID. Ambas documentan `/v1/subscribe/events` como WebSocket para eventos en vivo y `/v1/ulp-users/{id}` para consultar un usuario de UniFi Identity por su propio ID. El esquema `cameraSmartDetectZoneEvent` de 7.3.70 no declara un ID de persona. El último webhook guardado tiene un `eventId` de formato UUID que coincide con `sourceEvent.id` y corresponde a un evento de la G6 Turret.

La prueba en vivo confirmó Teleport activo y el portal UniFi OS en `https://192.168.1.1`. El GET de control a `/proxy/protect/integration/v1/meta/info` devolvió `401` con la API key local guardada. No se determinó la versión actual de Protect ni se consultaron rutas no documentadas. Una clave válida permitiría probar el WebSocket con un reconocimiento nuevo y correlacionarlo con el webhook. El contrato publicado no garantiza que esa suscripción entregue una identidad facial estable.

Al reemplazar la clave, el usuario confirmó `HTTP 200` en `/meta/info` y `/cameras` desde Teleport. Protect informó versión `7.3.74` y G6 Turret `CONNECTED`. El agente abrió el WebSocket oficial de eventos en `192.168.1.1` y recibió una actualización de la cámara. Contenía `id`, `modelKey`, `type`, `start`, `end`, `device` y `smartDetectTypes`, sin campos de identidad; la actualización no indicó tipo `face` y no llegó un webhook nuevo durante esa captura. El [OpenAPI de 7.3.74](https://developer.ui.com/protect/v7.3.74/openapi.json) coincide con las versiones revisadas: documenta la suscripción en vivo, pero no un GET REST para recuperar un evento por ID. Falta provocar un reconocimiento durante la escucha y correlacionar los dos mensajes.

En la prueba posterior del 01/12/2026 por Teleport, el usuario pasó frente a la G6 Turret mientras el agente escuchaba. A las 19:36:03 (America/Lima), el WebSocket recibió un `add` con `face` y luego cinco `update` con `face` y `person` para el mismo evento. El webhook `face_known` quedó guardado a las 19:36:05 como `3bf47fd6-3777-4d8b-bb57-33abc3567bf1`. La comparación local confirmó que `item.id`, `triggers[].eventId` y `sourceEvent.id` corresponden al mismo evento. También coincidieron la cámara y la hora de inicio. El WebSocket no entregó campos de identidad en esos seis mensajes. El webhook repitió el nombre visible en `value` y `group.name`, sin un ID estable de persona, y no incluyó cruces en `zones.line`. La prueba valida la correlación entre canales para esta detección; no valida una asociación con el padrón ni un ingreso al colegio.

### Prueba de identidad con Specific Face

El 01/12/2026 se verificó UniFi OS en `https://192.168.1.1`, HTTP 200 en ambos GET de inventario, Protect 7.3.74 y G6 Turret `CONNECTED`. El receptor del piloto por Teleport respondió `ready` en `192.168.2.1:8010`. El OpenAPI de esa versión no documenta una operación para crear o editar alarmas de Alarm Manager. `POST /v1/alarm-manager/webhook/{id}` dispara una alarma ya configurada; no sirve para crear esta prueba. La configuración queda pendiente en el navegador del usuario.

1. Crear `LAB - Specific Face` como alarma independiente. En **ID > Person ID > Specific Face**, escoger solo el rostro del adulto de prueba y limitar **Scope** a G6 Turret TXDX. Mantener intacta `LAB - Asistencia Facial`.
2. Añadir **Webhook > Custom Webhook** con `http://192.168.2.1:8010/integrations/unifi/protect/webhook`, **POST** y **Authentication: None** para el receptor actual del piloto. Guardar la alarma. Si aparece **Ignore Repeated Actions**, dejarlo desactivado para la prueba.
3. Provocar dos reconocimientos separados; salir del encuadre y esperar a que termine la primera detección. Corroborar dos detecciones en Protect. `Test Alarm` no sustituye esta prueba.
4. Seleccionar en PostgreSQL las entregas de `LAB - Specific Face`, aunque la otra alarma también emita. Exigir dos `eventId` distintos y comparar `conditions`, `triggers[].group`, `triggers[].value` y `triggers[].sourceEvent`. Una referencia repetida en las condiciones de una sola alarma solo demuestra que se repite; queda por distinguir si pertenece a la alarma, al filtro o a la identidad. No generar marcas con estas recepciones.

Primera recepción, 01/12/2026 a las 19:48:24 (America/Lima): el usuario configuró la alarma `LAB - Specific Face`. Protect envió un POST desde `192.168.15.8` por Teleport hacia `192.168.2.1:8010`, con `HTTP 202` y recepción `8727bad9-77d5-499a-adb0-8d0e8142805d` (467 bytes). A diferencia de Known Faces, esta entrega contiene `conditions[0].condition.value`: una cadena hexadecimal de 24 caracteres, distinta del nombre visible y de `eventId`. `conditions[0].condition.source` coincide con la condición de Known Faces. La recepción no contiene `group` ni `sourceEvent`, y su campo `device` coincide con el del mensaje corto anterior, no con el ID de inventario de la G6 Turret. No se confirmó que proceda de un reconocimiento real. Pendiente: dos entregas con eventos distintos de reconocimientos observados en Protect para comprobar si la referencia se mantiene y qué identifica.

Después del pase del usuario, el 01/12/2026 a las 19:50:30 (America/Lima), el receptor guardó dos POST con `HTTP 202` desde el mismo Cloud Gateway por Teleport: `36b58fa8-a1a1-44a1-9d0f-6372423dc389` de Specific Face y `828e7cdc-de95-4e1a-a4df-131c3fc4d2fa` de Known Faces. Ambos tienen el mismo `eventId` y corresponden a un único reconocimiento de la G6 Turret. En Specific Face, `condition.value` coincide con la referencia de la recepción corta de las 19:48:24; el `eventId` sí cambió. Known Faces no incluye `condition.value`. Ambas alarmas informan el mismo nombre visible; `sourceEvent` no aporta un ID de persona y no hay cruce de línea en la muestra. Falta un segundo reconocimiento real con un `eventId` distinto para comprobar la repetición en eventos reales. Aun si el valor se mantiene, habrá que distinguir una referencia de la condición de un ID de persona reutilizable.

En la siguiente revisión no hubo recepciones nuevas. `ipconfig` no mostró la interfaz Teleport ni `192.168.2.1`; aunque el proceso receptor seguía escuchando en esa dirección, la consulta local a `/health` agotó el tiempo de espera. PostgreSQL seguía disponible. Se debe reconectar Teleport, verificar la IPv4 del túnel y el estado del receptor, y repetir el segundo pase. No se puede concluir si Protect reconoció el rostro en este intento.

Con Teleport reconectado a `192.168.2.1`, el receptor volvió a responder `ready`. El segundo reconocimiento de la G6 Turret quedó guardado el 01/12/2026 a las 20:29:12 (America/Lima): `726339c5-675d-43e2-bab2-7da8b199a643` de Specific Face y `52d906a3-c14d-4d61-a29a-79686eab285b` de Known Faces, ambos con `HTTP 202` desde `192.168.15.8`. Las dos entregas comparten `eventId`, pero ese ID es distinto del reconocimiento de las 19:50:30. El `condition.value` de Specific Face coincide en los dos reconocimientos y en la primera entrega corta; Known Faces sigue omitiendo el campo. `group.name` coincide entre ambas alarmas y `sourceEvent` sigue sin exponer un ID de persona ni cruce de línea. Se comprobó que la referencia es estable entre eventos de esta configuración, no que sea un ID de persona. Para distinguirlo, probar otro rostro autorizado en la misma alarma temporal y comprobar si la referencia sigue al rostro al seleccionarlo también en otra alarma de prueba.

Al retomar la prueba, se inició PostgreSQL y se verificó de nuevo que las dos entregas de Specific Face tienen `eventId` distintos y el mismo `condition.value` hexadecimal de 24 caracteres. Teleport no mostraba `192.168.2.1`, el puerto 8010 no estaba en escucha y la consola `192.168.1.1` no respondió a la comprobación HTTPS. No se envió la API key ni se validó la versión o el estado actual de la cámara. Para continuar, reconectar Teleport, verificar el destino y el receptor, y probar otro adulto autorizado con su rostro ya enrolado en la misma alarma temporal, dejando `LAB - Asistencia Facial` intacta.

El usuario informó que creó un segundo perfil desde una detección existente de la G6 Turret en **Faces > Manage Identifications**. La captura de Protect muestra el perfil recién creado y la detección previa con su etiqueta. Esto acredita la asignación manual desde la interfaz; quedan por verificar un reconocimiento posterior del segundo adulto y el webhook correspondiente de Specific Face.

La captura de Alarm Manager muestra que `LAB - Specific Face` todavía filtra por el primer perfil. Para el control con el segundo adulto, editar el perfil seleccionado en esa misma alarma y conservar la acción POST y su URL. Una alarma de Known Faces puede enviar detecciones de los distintos perfiles reconocidos por las cámaras incluidas al mismo receptor. No se necesita crear un webhook por detección. Los `Hits` indican disparos en Protect; no acreditan recepción en Trener.

Para distinguir una referencia de perfil de una referencia de alarma o condición, realizar dos controles con reconocimientos reales: cambiar solo el rostro en la misma alarma y luego seleccionar ese mismo rostro en otra alarma temporal. Si el valor cambia con el rostro y se conserva entre alarmas, hay evidencia de que sigue al perfil. Mantener el mismo receptor y comparar los mensajes de Known Faces para los dos rostros. La prueba de laboratorio no resuelve la escala si el campo aparece solo en las alarmas específicas.

Revisión del 03/12/2026: PostgreSQL respondió, pero no registraba entregas posteriores al 01/12 a las 20:29:12 (America/Lima). No había interfaz Teleport ni proceso escuchando en el puerto 8010; tampoco respondió la consola local. No se envió la API key. Falta reactivar la ruta y el receptor antes de repetir el reconocimiento del segundo adulto.

Tras la reconexión a Teleport, la IPv4 del túnel volvió a ser `192.168.2.1`. La consola UniFi OS en `https://192.168.1.1` respondió `HTTP 200` a ambas consultas de inventario: Protect 7.3.74 y G6 Turret `CONNECTED`. Se inició el receptor en `192.168.2.1:8010` con la última IPv4 WAN confirmada del Cloud Gateway (`192.168.15.8`); `/health` respondió `ready`. La IP de origen de esta sesión queda pendiente de comprobar con una nueva entrega de Protect.

El usuario ejecutó Test Alarm en `LAB - Asistencia Facial` el 03/12/2026. El receptor confirmó `HTTP 202` desde `192.168.15.8`, con recepción persistida `ef29de7b-18d4-4d38-80d7-619a80f78754` a las 16:57:33 (America/Lima). El agente comprobó en PostgreSQL el nombre de alarma y el disparador `face_known`. El cuerpo no contiene `sourceEvent`. Este control valida el envío por Teleport desde Protect; queda pendiente comparar reconocimientos reales de ambos perfiles por la alarma común.

El 04/12/2026 se reactivó PostgreSQL y se comprobó que Test Alarm seguía siendo la última recepción. El túnel Teleport y el receptor en `192.168.2.1:8010` no estaban activos. El estado de las detecciones en Protect quedó sin verificar.

Después de reconectar Teleport el 04/12/2026, UniFi OS en `https://192.168.1.1` respondió `HTTP 200` a las dos consultas de inventario: Protect 7.3.74 y G6 Turret `CONNECTED`. Se inició el receptor en `192.168.2.1:8010` con la última IP WAN confirmada del Cloud Gateway (`192.168.15.8`); `/health` respondió `ready`. Al verificar PostgreSQL, la última entrega seguía siendo Test Alarm del 03/12/2026. Faltan los nuevos pases de ambos perfiles por Known Faces.

En la revisión posterior del 04/12/2026, PostgreSQL y el registro del receptor no mostraron entregas nuevas. El proceso seguía escuchando en el puerto 8010, pero `ipconfig` ya no mostraba el túnel Teleport ni la IPv4 `192.168.2.1`; la consulta local a `/health` agotó el tiempo de espera. No se comprobó si Protect registró reconocimientos durante ese intervalo.

El usuario compartió una captura de WiFiman que indicaba «Connected» en `R3-TUF-Advantage`. En ese mismo equipo, `ipconfig`, la tabla de rutas y la enumeración de interfaces de Windows no mostraban Teleport ni `192.168.2.1`, aunque el servicio de WiFiman estaba en ejecución. Se agotó el tiempo de espera tanto hacia UniFi OS en `192.168.1.1:443` como hacia el receptor en `192.168.2.1:8010`. La captura acredita lo que muestra WiFiman; las comprobaciones no acreditan una ruta operativa para el webhook. No se determinó la causa de la discrepancia ni se enviaron credenciales.

Tras la nueva conexión del 04/12/2026, Windows volvió a mostrar `192.168.2.1` como IPv4 del túnel Teleport y `/health` en `192.168.2.1:8010` respondió `ready`. Se verificó UniFi OS en `https://192.168.1.1` y ambas consultas de inventario devolvieron `HTTP 200`: Protect 7.3.74 y G6 Turret `CONNECTED`. PostgreSQL aún mostraba como última entrega el Test Alarm del 03/12 a las 16:57:33 (America/Lima). Falta confirmar un nuevo envío desde Protect tras esta reconexión y comparar reconocimientos de ambos perfiles.

El 04/12/2026 a las 17:44:51 (America/Lima), Trener recibió de `192.168.15.8` dos avisos con `HTTP 202`: `16c906a1-4862-4832-878d-9c6f6bb4292d` de Specific Face y `fa7e7ba0-0cda-4ac6-92f7-05307113ec54` de Known Faces. La lectura local confirmó que comparten un `eventId` nuevo de la G6 Turret. Ambos llevan la etiqueta del primer perfil; Specific Face conserva el mismo `condition.value` previo. Known Faces sigue sin referencia de identidad estable y el aviso no contiene cruce de línea. La comprobación de Ingreso de hoy mostraba cero marcas para esa fecha. Está pendiente un aviso de Known Faces del segundo perfil.

El 07/12/2026, las últimas recepciones de PostgreSQL seguían siendo las dos del 04/12. Se verificó Teleport en `192.168.2.1` y la consola UniFi OS en `https://192.168.1.1`. La API respondió `HTTP 200` en ambos GET de inventario: Protect 7.3.74 y G6 Turret `CONNECTED`. Sin embargo, el puerto 8010 no estaba en escucha y `/health` agotó el tiempo de espera. Se comprobó el estado actual del inventario y las recepciones almacenadas, no si Protect registró detecciones posteriores por su cuenta.

En la consulta general del 07/12/2026 se revisaron las 15 recepciones almacenadas. Se contaron cinco detecciones faciales distintas con `sourceEvent.id` igual a `eventId`; tres llegaron por ambas alarmas. Los cinco avisos de Known Faces contenían una sola etiqueta visible y ningún `condition.value` ni campo explícito de ID personal. Los tres avisos correlacionados de Specific Face repitieron un único `condition.value`, con la misma etiqueta visible. Se excluyeron tres avisos `face_known` sin evento de origen de la comparación. La última detección guardada seguía siendo la del 04/12 a las 17:44:51 (America/Lima). La lectura no cubre el historial almacenado únicamente en Protect ni permite comparar perfiles distintos. Se volvió a iniciar el receptor por Teleport en `192.168.2.1:8010`; `/health` respondió `ready`, sin acreditar un nuevo envío desde Protect.

### Revisión tras retirar la cámara — 10/12/2026

Se inició PostgreSQL y el portal local. Se verificaron las 15 recepciones históricas, incluidas las dos últimas de Known Faces y Specific Face, guardadas el 04/12 a las 17:44:51 (America/Lima). El piloto conserva siete participantes, dos marcas históricas, el horario de 08:00 con cinco minutos de tolerancia y los cierres del 8 y 9 de diciembre.

Windows mostró Teleport en `192.168.2.1`, pero `https://192.168.1.1` no respondió en los intentos HTTPS. No se envió la API key. El receptor no estaba en escucha en `8010` durante la revisión. Sigue pendiente verificar en Protect la adopción y el ID de la G6 Turret, las alarmas y sus acciones, los perfiles faciales, y la entrega de un nuevo Test Alarm. Las recepciones históricas confirman lo almacenado en Trener, no el estado actual de Protect.

La captura posterior de UniFi Network mostró el Cloud Gateway en `10.51.1.1` y la cámara en `10.51.1.45`, ambos en línea. La WAN del Gateway seguía en `192.168.15.8`. Por Teleport, la API key existente obtuvo HTTP 200 en versión e inventario desde `https://10.51.1.1`. Protect seguía en 7.3.74. La G6 Turret conservó la MAC, pero Protect reportó el nombre `G6 Turret` y el ID `6b174bfc015d8603e4000db7`, distinto del anterior `6ae373a701f04003e40005ac`. El tipo `face` sigue configurado. Se actualizó el destino del monitor, cuyo chequeo guardado confirmó `CONNECTED`, y se inició el receptor en `192.168.2.1:8010`, con `/health` en `ready`. Antes de cambiar alarmas, revisar en Protect si apuntan a la cámara con el ID nuevo, verificar los perfiles en Manage Identifications y ejecutar Test Alarm. No hubo nuevas recepciones en la comprobación posterior al arranque.

El 10/12/2026 a las 11:01:06 (America/Lima), tras la prueba del usuario, Trener guardó la recepción `4f629212-7717-4bf1-a9c0-c5c06a2ff71b` de `LAB - Asistencia Facial`. El registro del receptor confirmó `HTTP 202` desde `192.168.15.8`. El POST contiene `face_known` pero no `sourceEvent`; valida la entrega al receptor, sin verificar un reconocimiento real ni la asociación con el nuevo ID de cámara.

Tras el pase del usuario, el 10/12 a las 11:02:58 (America/Lima), `LAB - Asistencia Facial` produjo la recepción `dc663f02-45fa-4232-b5c9-26a3fd4b9d44` por Teleport. Protect respondió al disparador facial con un POST `face_known` y Trener confirmó su guardado con `HTTP 202`. `sourceEvent.camera` coincide con el ID nuevo `6b174bfc015d8603e4000db7` verificado en el inventario de `https://10.51.1.1` (Protect 7.3.74), y `sourceEvent.id` coincide con `eventId`. La etiqueta visible coincide con la de la prueba anterior; esto confirma que ese perfil se reconoce de nuevo. No acredita la conservación de todos los perfiles ni de `LAB - Specific Face`. El aviso no aportó un ID estable de persona ni evidencia de cruce de línea.

El 10/12 a las 11:41:21 (America/Lima), Trener guardó otro reconocimiento de `LAB - Asistencia Facial` por Teleport desde `192.168.15.8` con `HTTP 202`. La recepción `74611fdf-ac53-4024-92af-2ca0692bef9d` trae un `eventId` nuevo y el ID de cámara actual. Protect envió la etiqueta del primer perfil. No apareció un ID estable de persona ni un cruce de línea. Esta entrega no permite confirmar el reconocimiento del segundo perfil.

En la revisión del 10/12 a las 11:43:56 (America/Lima), el usuario compartió una captura de Protect con dos detecciones recientes etiquetadas como perfiles distintos por la G6 Turret. PostgreSQL mostraba tres recepciones de ese día: Test Alarm a las 11:01:06 y dos avisos del primer perfil a las 11:02:58 y 11:41:21, ambos con el ID actual de la cámara. `/health` respondió `ready` y el registro del receptor no mostraba un POST adicional ni un rechazo en esa sesión. La detección del otro perfil es visible en Protect, pero no se encontró su entrega en Trener. Falta contrastar su hora exacta con **History** de `LAB - Asistencia Facial` para determinar si la alarma se disparó para esa detección.

Las capturas posteriores del usuario muestran la segunda detección a las 11:39:15 (America/Lima) y solo dos disparos en el historial de `LAB - Asistencia Facial`: a las 11:02 y 11:41. La consulta local confirmó que no hay una recepción para el segundo perfil en ese intervalo. La discrepancia se observa antes de la entrega: la detección aparece en Protect, pero no tiene un disparo visible en el historial de esa alarma. La causa no está confirmada. Para aislarla, revisar si **Ignore Repeated Actions** está habilitado en la alarma común, desactivarlo si corresponde y repetir un pase con el segundo perfil sin cambiar el disparador ni el receptor.

La captura de configuración confirmó Known Faces, G6 Turret incluida, horario Always, POST al receptor e **Ignore Repeated Actions** desactivado. No se observó un ajuste que explique el disparo omitido. El 10/12, alrededor de las 11:53 (America/Lima), se verificó UniFi OS en `https://10.51.1.1`, receptor `ready` y apertura del WebSocket oficial con la API key existente. Al inicio de la escucha no se registraron nuevos eventos ni recepciones. Para el control con el segundo perfil, comparar un nuevo pase en Detections, el WebSocket, History de la alarma y PostgreSQL; la suscripción no recupera el evento anterior.

Se cerró la sesión temporal del WebSocket y se verificó que el receptor seguía en `ready`. Los cuatro minutos limitaban solo la observación diagnóstica. El flujo habitual de captura es el POST de Protect al receptor y no depende de una suscripción WebSocket. Para la siguiente prueba, contrastar la detección con History de la alarma y la recepción en PostgreSQL.

La siguiente consulta del 10/12/2026 confirmó que el receptor seguía en `ready`, sin nuevos POST en su registro ni filas posteriores a las 11:41:21 en PostgreSQL. Para aislar la discrepancia, probar el segundo perfil con un pase controlado y anotar la hora exacta de una detección nueva identificada por Protect. Si no aparece en History, revisar el disparador de Protect; si aparece pero el receptor no registra un POST, revisar la entrega. Si se repite la omisión con el segundo perfil mientras el primero sí dispara la misma alarma, conservar las horas, la versión de Protect, los identificadores de evento disponibles y la configuración de la alarma para reportarlo a Ubiquiti.

La captura posterior de **Faces > Manage Identifications** muestra siete perfiles. Cuatro tienen detecciones visibles y tres figuran como «No Detections Yet» en esa vista. La nueva consulta local confirmó que el receptor seguía en `ready` y que la última recepción aún era la de las 11:41:21 (America/Lima). La vista de perfiles no indica por sí sola cuándo se asignó una etiqueta ni si `Known Faces` disparó al producirse la detección.

El 10/12/2026 a las 12:19:59 (America/Lima), Trener guardó la recepción `17cbe9a1-79a6-4764-9c24-01293b514822` de `LAB - Asistencia Facial`. El receptor confirmó `HTTP 202` desde `192.168.15.8` por Teleport y su `/health` seguía en `ready`. El aviso `face_known` corresponde al ID actual de la G6 Turret y contiene la etiqueta del primer perfil, sin `condition.value` ni un ID estable de persona. No se encontró una recepción con la etiqueta del segundo perfil en la consulta del día. Falta contrastar quién realizó ese pase y la etiqueta que muestra Protect para ese evento.

La ventana de reproducción que compartió el usuario muestra el inicio `12:19:43` y a dos personas en el mismo clip. El webhook guardado a las `12:19:59` indica `sourceEvent.start` a las `12:19:43` y contiene solo la etiqueta del primer perfil. La consulta de todas las recepciones de ese día encontró ese aviso, dos reconocimientos anteriores del primer perfil y un Test Alarm. Las tarjetas de otros perfiles en Faces no permiten determinar si pertenecen al mismo evento ni cuándo se asignaron sus etiquetas. Para comprobar si la omisión depende de que haya dos personas en el encuadre, repetir con cada perfil por separado y luego juntos, manteniendo la misma alarma y comparando las horas de Detections, History y PostgreSQL.

Otra captura de Faces mostró una tarjeta sin nombre al 80 % y una tarjeta con perfil asignado al 85 %. Es evidencia de detección visible y de etiquetado distinto, no de un umbral de reconocimiento entre esos valores. La guía pública consultada no documenta cómo esos porcentajes determinan el disparo de Known Faces en este equipo. Para comprobarlo, repetir con el perfil de prueba fuera de un evento anterior, solo en el encuadre, de frente y con luz uniforme, sin cambiar la configuración. Registrar si Protect asigna el nombre automáticamente y si la detección aparece en History.

El 10/12/2026, la misma alarma `LAB - Asistencia Facial` entregó dos avisos `face_known` por Teleport desde `192.168.15.8`, ambos con `HTTP 202`: `613232d1-f1a3-4f4b-9d36-8266d725b1e9` a las 13:35:02 y `3f7543e0-2e29-4c67-be27-784e7aeafa68` a las 13:35:12 (America/Lima). Traen dos etiquetas visibles distintas, pero comparten `eventId`, `sourceEvent.start` (13:34:56) y la cámara actual `6b174bfc015d8603e4000db7`. Esto confirma que una alarma común puede enviar avisos de dos perfiles y que deduplicar por `eventId` solo perdería uno de ellos. No se observó un ID estable de persona ni cruce de línea. La evidencia proviene de la lectura de PostgreSQL y del registro del receptor tras la prueba del usuario.

La comparación campo por campo de esos dos JSON encontró cinco diferencias: `triggers[0].value`, `triggers[0].group.name`, `triggers[0].sourceEvent.score` (74 y 83), `triggers[0].timestamp` y el `timestamp` superior. Ambos mensajes contienen un solo disparador. `sourceEvent.id`, `pk` y `_pk` coinciden con el `eventId` compartido; `sourceEvent.camera`, el inicio del evento y `zones` también coinciden. `zones.zone` contiene `[2]` y `zones.line` está vacío. Las condiciones contienen `type` y `source`, sin `value`; `group` solo contiene `name`. El campo `score` varía entre avisos, pero la comparación no establece que sea la confianza del reconocimiento facial ni permite inferir su umbral.

### Prueba de transporte con Test Alarm

En la consola verificada:

1. Ir a **Alarm Manager** y crear o editar una alarma de prueba con nombre identificable, por ejemplo `Trener - prueba webhook`.
2. Para reproducir la prueba sin depender de detecciones/grabaciones, seleccionar **Webhook como disparador a la izquierda**. Conservar el Trigger ID que ofrezca/asigne la consola; si es UUID, se usa ese valor. La interfaz indica que es una alarma de aplicación y no necesita Scope. Más adelante, las pruebas de eventos de cámara tendrán su propio disparador y alcance.
3. Añadir acción **Webhook → Custom Webhook** y pegar la URL de la laptop/receptor, nunca `127.0.0.1`, `localhost`, puerto 5173 o puerto 8000 del laboratorio.
4. En opciones avanzadas, elegir **POST**. El valor predeterminado documentado por UniFi es GET.
5. Configurar autenticación Bearer con el secreto del receptor si se ofrece; si está disponible Basic, usar `trener` y el mismo secreto como contraseña. Si la interfaz solo admite cabeceras personalizadas, configurar `Authorization` según el esquema Bearer. No usar la API key de Protect como contraseña del receptor.
6. Confirmar `Content-Type: application/json`. Si el formato/opciones de la interfaz difieren, revisar esa configuración antes de cambiar el contrato del receptor.
7. Guardar la alarma. Abrir Test Alarm y confirmar con el botón azul Test Alarm de la ventana. Abrir solo la confirmación no ejecuta la acción. Verificar que la acción sea **Webhook**, no solo Notify; una captura intermedia mostró ID/rostros y Notify, que no correspondían a la configuración de esta prueba.

Fuente de la acción saliente y elección de POST: [guía oficial de webhooks](https://help.ui.com/hc/en-us/articles/25478744592023-Send-UniFi-Protect-Alerts-to-Web-Services-using-Webhooks). Las opciones exactas de autenticación se deben contrastar con la interfaz de Protect 7.3.70; el servidor implementa ambos esquemas para esa prueba.

Vuelve a listar recepciones. Busca una fila nueva en la hora del disparo e inspecciona su cuerpo por UUID. Verifica que corresponde a la alarma que acabas de probar y conserva el dato de quién/qué disparó la prueba. El mensaje creado por `test-unifi-webhook.ps1` se identifica como prueba local y no debe presentarse como envío real de Protect.

**Criterio de éxito:** producir el envío en Protect y observar su recepción correspondiente persistida en PostgreSQL. API GET, `health: ready` o un POST desde la laptop, por separado, no cumplen ese criterio.

Si las alarmas/disparadores están bloqueados por almacenamiento, dejar registrado ese impedimento. El receptor se puede probar localmente, pero no inventar un envío real ni activar reconocimiento mediante el script.

## 6. Diagnóstico del recorrido de vuelta

| Resultado | Siguiente comprobación |
|---|---|
| El lanzador no encuentra Python | Preparar el proyecto mediante setup; no hace falta instalar un framework nuevo. |
| Falla la migración | Comprobar PostgreSQL y configuración. El receptor no se inicia si no puede aplicar la migración. |
| Puerto ocupado | Elegir otro con `-Port` y actualizar la URL de la alarma; no detener procesos ajenos. |
| Dirección no pertenece a interfaz activa | Comprobar IPv4 de la laptop; la IP de consola/cámara no sirve para enlazar este proceso. |
| La propia laptop no obtiene `/health` | Revisar proceso, puerto, dirección, secreto configurado y acceso a la tabla. |
| La laptop accede, Protect no entrega | Verificar URL, ruta LAN/VPN y firewall. Un GET por Teleport no prueba este recorrido. Empezar por LAN. |
| 401 | Revisar esquema/usuario/secreto del receptor; no cambiar la API key de la consola. |
| 403 | En modo `-TrustedProtectIp`, el origen de la conexión no coincide con la IPv4 autorizada. Verificar el recorrido y el par TCP de Protect. |
| 400 | JSON o longitud inválidos. Revisar formato POST sin pegar credenciales en incidencias. |
| 405 | Se está usando GET u otro método en la ruta de captura; seleccionar POST. |
| 413 | Supera el límite de 64 KiB. Revisar el tamaño real antes de modificar el límite. |
| 415 | Configurar JSON UTF-8 sin compresión y Content-Type correcto. |
| 408 | El cuerpo no llegó dentro de los 10 segundos permitidos. Revisar conexión y tamaño. |
| 503 | Secreto del servidor no configurado o acceso/guardado en PostgreSQL fallido. Revisar el mensaje y la disponibilidad; no afirmar que se guardó. |
| 202 pero no se observa una marca de asistencia | Es el resultado previsto: esta fase conserva recepciones y no procesa alumnos. |
| Dos filas iguales | Se conservaron dos entregas; el hash ayuda a compararlas. Todavía no es una duplicación de asistencia. |

No habilitar exposición pública del backend anterior como remedio. Si se ensaya después Teleport, repetir el envío desde Protect y registrar el resultado como otro recorrido; el éxito en LAN no acredita automáticamente VPN ni viceversa.

## 7. Datos, pruebas y límites

- Autenticación antes de leer/guardar el cuerpo; secreto ausente falla cerrado.
- Solo objeto JSON UTF-8 válido, máximo 64 KiB, incluyendo transferencias sin Content-Length; tiempo de recepción limitado a 10 segundos.
- Se conservan bytes originales y hora de recepción propia; no se interpreta el timestamp de alarma como hora exacta de ingreso.
- Sin conservación de cabeceras de autorización; el lanzador desactiva logs de acceso y cabeceras de proxy.
- Recepciones durables separadas de simulación, identidades y asistencias. No se descargan fotos o videos.
- Sin cola alternativa si PostgreSQL cae, sin garantía de reintentos del fabricante y sin deduplicación de efectos todavía. No se ha acreditado capacidad de carga de producción.
- No hay purga automática en esta entrega. Limitar las alarmas del piloto a las pruebas y detener/desactivar la alarma de prueba al terminar; definir retención antes del piloto con datos reales.

Pruebas desde la raíz:

```powershell
pwsh -NoProfile -File .\scripts\tests\test-unifi-webhook-scripts.tests.ps1
```

Desde `backend`, con PostgreSQL disponible:

```powershell
..\.venv\Scripts\python.exe -m pytest -q --tb=short
```

La suite usa `trener_lab_test`, no el padrón de la aplicación. El diagnóstico de una conexión fallida a la base de prueba se saneó para no propagar `conninfo`/contraseñas en tracebacks. Las pruebas HTTP dentro de pytest usan TestClient; no son envíos desde la consola.

Verificación de esta entrega: **39 pruebas de backend aprobadas** (13 anteriores y 26 del receptor), **14 pruebas offline de conectividad** y **8 de scripts webhook** aprobadas, sintaxis válida en seis scripts, módulos Python compilados y 33 enlaces locales verificados en seis documentos. La migración se aplicó al entorno local y se comprobaron los conteos anteriores de estudiantes/observaciones/asistencias sin cambios. No se repitieron pruebas/build de frontend porque no cambió su código. No se inició un receptor en la LAN ni se configuró una alarma en la consola desde el agente.

## 8. Archivos y siguiente trabajo

| Archivo | Responsabilidad |
|---|---|
| `backend/app/integrations/unifi/webhook.py` | Autenticación, límites, captura y respuesta después de persistir. |
| `backend/app/integrations/unifi/models.py` | Tabla de recepciones sin relación automática con asistencia. |
| `backend/app/integrations/unifi/receipts.py` | Inspección local de últimas recepciones o cuerpo por UUID. |
| `backend/migrations/versions/8f1c47d2a900_recepciones_webhook_unifi.py` | Tabla e índices nuevos; no modifica entidades anteriores. |
| `scripts/start-unifi-webhook.ps1` | Lanzador explícito con secreto oculto y dirección concreta. |
| `scripts/configure-unifi-webhook.ps1` | Guardar una vez el secreto existente o copiarlo al portapapeles bajo petición explícita. |
| `scripts/lib/unifi-webhook-secret.ps1` | Lectura y validación común para receptor y prueba, sin regeneración automática. |
| `scripts/test-unifi-webhook.ps1` | POST ficticio para comprobar receptor y guardado. |
| `scripts/show-unifi-receipts.ps1` | Consulta local de lo recibido. |

Después del primer envío confirmado, revisar identidad estable, cámara, identificador de evento, tiempos y reenvíos en el payload real. La prueba facial y la integración de matrículas/grupos/reglas son etapas posteriores. La conectividad de consulta se documenta en [GUIA_CONECTIVIDAD_UNIFI.md](GUIA_CONECTIVIDAD_UNIFI.md).

### Actualización del 03/11/2026: reutilización de credenciales

Se corrigió la solicitud repetida del secreto al reiniciar el receptor o ejecutar el POST de prueba. Ambos comparten el archivo privado; no se unificaron con la API key ni se modificó la autenticación del backend. Verificación: 19 pruebas offline de scripts webhook, 14 de conectividad y 13 de configuración/diagnóstico aprobadas. Incluyen reutilización entre invocaciones, prioridad del entorno, secretos inválidos, fallos de guardado/copia y errores sin exposición del valor. Archivos privados reales, red, portapapeles y receptor se sustituyeron por fixtures. No se leyó ni cambió una credencial real, ni se ejecutó una nueva prueba desde Protect. No cambió código de frontend/backend ni migraciones.
