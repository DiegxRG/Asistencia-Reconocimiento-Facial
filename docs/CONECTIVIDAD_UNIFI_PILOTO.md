# Conectividad real de UniFi: investigación y evidencia del piloto

Actualización: 02/11/2026. **El usuario confirmó consultas a Protect y envíos de Test Alarm al receptor durante la sesión WiFiman Teleport**. La API devolvió Protect 7.3.70 y G6 Turret TXDX `CONNECTED`, id `6ae373a701f04003e40005ac`. Las capturas muestran Network 10.6.109 y versión del dispositivo 5.1.34. Los mensajes de alarma se conservaron en PostgreSQL; la evidencia está en [WEBHOOKS_UNIFI.md](WEBHOOKS_UNIFI.md). Sigue pendiente validar un evento facial real y su procesamiento académico.

Para repetir la conexión, resolver errores y elegir el modo de arranque, utilizar la [guía operativa](GUIA_CONECTIVIDAD_UNIFI.md). Las reglas para futuras sesiones de agentes están en [AGENTS.md](../AGENTS.md). Esta página conserva la investigación y el historial.

Diagnóstico anterior al éxito, el mismo día: las capturas mostraron LAN del Cloud Gateway `192.168.1.1` y WAN `172.31.252.115`. Sin Teleport, al abrir `192.168.1.1` desde la laptop apareció Movistar. La lectura local mostró Wi-Fi `172.31.251.114`, con puerta de enlace `172.31.251.5`. La afirmación inicial de estar en la misma red no acreditaba acceso a la LAN del Cloud Gateway. La conexión Teleport resolvió el recorrido utilizado en la prueba. No se concluye conflicto de subred ni ubicación remota solo a partir de esas direcciones.

Antes de repetir una petición con clave, comprobar que la dirección abre la consola UniFi esperada. Puede usarse conexión a la LAN del Cloud Gateway o una VPN autorizada hacia esa red. Abrir WiFiman no establece por sí solo la VPN: Teleport debe mostrar conexión activa al sitio correcto. Ver [Teleport VPN](https://help.ui.com/hc/en-us/articles/5246403561495-UniFi-Gateway-Teleport-VPN). Acceder a Protect mediante Site Manager tampoco prueba que una petición del script a una IP local alcance ese sitio.

## Qué podemos adelantar

Es posible preparar consultas de metadatos y recepción de avisos sin mostrar video en nuestra plataforma ni mantener VLC abierto. La cámara y Protect sí deben estar funcionando para generar detecciones reales. Una conexión de API no prueba reconocimiento facial.

El proyecto tiene frontend con datos locales y un backend anterior de simulación. El receptor autenticado de captura es una app separada, documentada en [WEBHOOKS_UNIFI.md](WEBHOOKS_UNIFI.md), y recibió dos entregas de Test Alarm desde Protect. No existe suscriptor de eventos ni vínculo entre eventos reales y el nuevo padrón académico. El backend anterior no se expuso a la red.

## Canales y recomendación

| Canal | Función | Propuesta para Trener |
|---|---|---|
| API REST local de Protect | Consultar aplicación, cámaras, estado y configuración expuesta. | Primera prueba y diagnóstico periódico. |
| Webhook saliente de Alarm Manager | Protect envía una petición a nuestro receptor al dispararse una alarma. | Canal inicial propuesto para avisos; condicionado a verificar identidad, comportamiento y límites reales. |
| WebSocket oficial de eventos/dispositivos | Mantener una suscripción local de mensajes y cambios. | Evaluar junto con webhooks; no asumir que todos los campos faciales están disponibles. |
| RTSPS | Recibir video, como ya se hizo con VLC. | Opcional para revisar encuadre y evidencia; no transporta por sí solo un contrato de asistencia. |
| Cloud Connector | Acceder remotamente a operaciones REST soportadas. | Evaluar más adelante si se necesita; no es necesario para esta prueba en LAN. |

El portal oficial documenta API de Protect y suscripciones de dispositivos/eventos. La documentación de la suscripción indica que WebSocket requiere conexión directa WSS y no se ofrece a través de Cloud Connector. Fuentes: [API de Protect](https://developer.ui.com/protect), [suscripción de dispositivos](https://developer.ui.com/protect/v7.3.53/get-v1subscribedevices).

La integración principal es contra **Protect en la consola**, no una conexión de React directamente a la Turret. Las claves se manejan en el conector del servidor. La clave para consultar Protect y el secreto para autenticar peticiones a nuestro receptor son credenciales distintas.

## Prueba preparada: solo lectura

Se añadió `scripts/test-unifi-connection.ps1`. Requiere PowerShell 7 y no necesita iniciar frontend, backend ni PostgreSQL. Solicita la clave local con entrada oculta y consulta únicamente:

```text
GET https://IP-CONSOLA/proxy/protect/integration/v1/meta/info
GET https://IP-CONSOLA/proxy/protect/integration/v1/cameras
```

Usa `X-API-KEY`, no sigue redirecciones, no guarda la clave o la respuesta y limita la salida a versión e inventario. No descarga imágenes ni cambia configuración. La comprobación de cámaras valida el esquema básico y muestra tipos de detección soportados/configurados cuando la respuesta los incluye. `-RequireConnectedCamera` exige al menos una cámara conectada; `-ExpectedCameraId` exige el equipo especificado y estado `CONNECTED`. Estos campos y estados no prueban que una detección se haya ejecutado. Referencia: [Get all cameras](https://developer.ui.com/protect/v7.3.60/get-v1cameras).

Desde la raíz, en PowerShell 7, reemplazando la dirección de ejemplo por la de la consola:

```powershell
.\scripts\test-unifi-connection.ps1 -ConsoleUrl https://192.168.1.1
```

Si esa consola local conocida usa certificado autofirmado y la comprobación de certificado impide la consulta:

```powershell
.\scripts\test-unifi-connection.ps1 -ConsoleUrl https://192.168.1.1 -AllowSelfSigned
```

La opción omite la comprobación TLS exclusivamente en esas peticiones; el despliegue estable deberá usar confianza de certificado configurada. La ubicación del menú de claves varía con la consola/versión: revisar Integraciones de la consola y sus ejemplos locales. Una clave de Site Manager para acceso remoto no debe suponerse válida para acceso local. No introducir claves en el chat, capturas o comandos guardados en historial.

## Receptor de avisos: Test Alarm validado, evento facial pendiente

Alarm Manager permite configurar una acción Custom Webhook. Elegiremos POST para recibir información de la alarma; GET es el valor predeterminado. El ejemplo oficial contiene alarma, disparadores, dispositivo y timestamp, sin garantizar una identidad facial concreta. Referencia: [webhooks de Protect](https://help.ui.com/hc/en-us/articles/25478744592023-Send-UniFi-Protect-Alerts-to-Web-Services-using-Webhooks).

El receptor nuevo guarda el cuerpo original autorizado, hora de recepción y par HTTP, sin convertirlo en asistencia. Devuelve 202 después de persistir; autenticación o formato inválidos se rechazan y un fallo de base de datos no confirma el guardado. El procesador de asistencia será una operación posterior. La fecha de la alarma no se interpreta automáticamente como instante exacto del reconocimiento: hay que comprobarlo.

La dirección de entrega debe ser accesible desde la consola. `127.0.0.1` en una URL configurada allí apunta a la propia consola, no a la laptop. Se necesitará la IP/DNS local del receptor y un servicio específico con autenticación; el backend de simulación actual se mantiene en loopback. No se propone abrir todos sus endpoints a la LAN.

Si la versión ofrece una acción de prueba/manual, se podrá comprobar un envío desde Protect sin esperar reconocimiento facial. Si los disparadores disponibles están bloqueados por almacenamiento, habrá que esperar para la prueba originada en Protect. Un POST fabricado desde nuestra laptop solo acredita el receptor, no el envío por la consola.

## Reconocimiento y almacenamiento

La [ficha G6 Turret](https://techspecs.ui.com/unifi/physical-security/uvc-g6-turret) confirma reconocimiento facial. Las capturas del laboratorio muestran que Protect exige almacenamiento compatible para habilitar configuración completa. El artículo de [compatibilidad](https://help.ui.com/hc/en-us/articles/360037340954-UniFi-Storage-Requirements-and-Compatibility) contempla NVMe para UCG-Fiber y su bandeja M.2; no documenta usar el disco de la laptop/VLC como sustituto de ese almacenamiento. El nombre Cloud Gateway no implica guardar el video en una nube pública.

Hay que distinguir tres pruebas: API conectada, aviso recibido y persona identificada. La tercera requiere activar y observar el flujo real cuando el equipo esté listo. No se promete desbloquear IA mediante el script ni garantizar avisos sin almacenamiento.

## Criterios para elegir el canal definitivo

Antes de afirmar que webhooks resuelven la asistencia, capturar un evento facial y comprobar:

- Referencia de identidad estable y asociación inequívoca con un estudiante; no basta el texto del nombre ni el tipo «persona».
- Identificador de evento, cámara, momento de ocurrencia y forma de actualizaciones/reenvíos, si existen.
- Posibilidad de recibir identificaciones para todo el padrón sin gestionar manualmente una alarma por cada alumno.
- Relación entre identificación y paso por el acceso. Un rostro visible no demuestra por sí solo un ingreso ni asistencia a un taller.
- Comportamiento ante cortes y receptor caído. Las referencias consultadas no acreditan reintentos, almacenamiento de avisos pendientes o reproducción de eventos perdidos.

Si el webhook no entrega identidad útil, evaluar los mensajes oficiales del WebSocket en la versión instalada. Ninguno se elige solo por ser más moderno: necesitamos un contrato que pueda producir una marca trazable. Los endpoints privados/no documentados no son la primera propuesta por su dependencia de cambios internos.

Arquitectura propuesta: G6 Turret → Protect → conector local (API + recepción/suscripción homologada) → almacenamiento de observaciones → procesamiento de reglas → asistencia. La laptop sirve para el piloto; la operación estable necesitará un servicio que permanezca activo. Reconectar un WebSocket no equivale a recuperar eventos ocurridos durante el corte.

## Estado de verificación

La suite reproducible está en `scripts/tests/test-unifi-connection.tests.ps1`: **14 pruebas offline aprobadas** que cubren consultas autenticadas sin redirección, TLS explícito sin cambiar validación global, destino/esquema, HTTP 401/404 por ruta, inventario vacío, cámara desconectada, identificador esperado y fallos de comprobación previos al arranque. No utiliza red ni claves reales. `scripts/check.ps1` la incorpora al chequeo habitual.

El usuario obtuvo inicialmente HTTP 404 al consultar `https://192.168.1.1` con `-AllowSelfSigned`. La captura posterior mostró el panel Movistar. Se mejoró el script para indicar cada ruta y se identificó el acceso a la red como el problema del recorrido probado. Al conectar Teleport, el usuario confirmó ambas consultas correctas y el inventario esperado. No se atribuye el 404 al almacenamiento ni a una clave inválida.

Está acreditada una respuesta válida de la API por la ejecución compartida por el usuario, con una cámara conectada y tipos `person, vehicle, animal, face, licensePlate` soportados/configurados. Posteriormente se implementó y probó la app de captura, se aplicó su migración y el usuario configuró Alarm Manager para producir dos entregas de Test Alarm guardadas en PostgreSQL. El agente verificó estructura/metadatos por lectura local, no activó la consola ni recibió un evento facial real. Las 93 pruebas anteriores del frontend son una verificación histórica independiente y no acreditan capacidad de carga, reconocimiento ni integración escolar.
