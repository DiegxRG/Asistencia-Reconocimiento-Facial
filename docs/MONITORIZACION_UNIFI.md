# Panel de conectividad real de UniFi

Entrega: 02/11/2026. Ubicación: **Gestión del colegio → Cámaras e identidades → Conectividad real**.

## Qué muestra

La vista consulta el backend local y PostgreSQL. El inventario de equipos se obtiene mediante dos GET autenticados a Protect; no utiliza las cámaras ficticias del padrón ni requiere VLC abierto.

| Grupo | Datos mostrados |
|---|---|
| Consola | URL configurada, versión de Protect de la última consulta correcta, resultado del último intento, fechas del intento/éxito, duración total de la consulta y política de verificación TLS. |
| Cámara | Nombre, modelo, estado reportado, ID de Protect, ID de modelo, MAC, detecciones soportadas/configuradas, compatibilidad/configuración de rostros, modo de video, modos de video soportados, HDR soportado, micrófono, volumen del micrófono, altavoz, indicador LED, tipos de audio, superposición OSD, configuración LED y capacidad de captura Full HD, cuando la API los informa. |
| Recepciones | Total guardado, fecha del último mensaje y últimas diez entregas: UUID local, hora en Lima, par HTTP, nombre de alarma, tamaño y clasificación orientativa. |

Un campo omitido se presenta como «No informado», sin deducir que la función esté desactivada. La superposición OSD y la configuración LED son ajustes declarados por Protect; no confirman grabación ni monitoreo activo. Los tipos `face` soportados/configurados no acreditan identificación facial en ejecución. La IP de cada cámara, discos, firmware, temperatura, almacenamiento disponible, confianza facial y precisión no se inventan: no forman parte de los datos usados por este conector. La dirección de consola es la configuración del servidor, no una IP de cámara descubierta automáticamente.

El par HTTP es la dirección observada por el receptor; puede reflejar NAT/VPN. La clasificación «Disparador webhook» procede de la estructura del mensaje, no autentica por sí sola su procedencia ni demuestra un evento facial. Los POST ficticios del script llevan su propia etiqueta. No se muestran cuerpos originales, cabeceras de autorización, claves ni enlaces de video.

## Activar la consulta a Protect

Desde la raíz del proyecto, en PowerShell 7:

1. Conectar WiFiman Teleport al sitio correcto o entrar en la LAN de UniFi. Confirmar que `https://192.168.1.1` abre **UniFi**, siguiendo la [guía de conectividad](GUIA_CONECTIVIDAD_UNIFI.md). Si abre Movistar, resolver primero la ruta; no usar la clave contra ese destino.
2. Guardar la configuración privada del monitor:

```powershell
pwsh -File .\scripts\configure-unifi-monitor.ps1 -ConsoleUrl https://192.168.1.1 -AllowSelfSigned
```

El prompt oculto solicita la API key local que ya permitió consultar Protect. **No es el secreto del receptor webhook.** Omitir `-AllowSelfSigned` cuando el certificado tenga confianza configurada. Esa opción afecta solamente a este cliente, no a la validación TLS de Windows.

El comando no prueba la red. Guarda URL, clave y política TLS en `.local/unifi-monitor.json`, ignorado por Git. Es un archivo de credenciales en texto dentro del entorno local de desarrollo; no compartirlo, publicarlo ni copiarlo a documentación. Git ignore no cifra archivos. Para un despliegue compartido se necesitará gestión de secretos y autorización de servidor.

Los scripts de diagnóstico anteriores solicitan la clave para una ejecución y no la guardan. Por eso una prueba anterior correcta no configura automáticamente este panel. El backend lee el archivo en cada solicitud: cambiar la configuración no requiere reiniciar procesos; incorporar por primera vez el código nuevo sí.

3. Si el proyecto estaba iniciado con `start.ps1` antes de esta entrega, reiniciar sus servicios para cargar las rutas nuevas:

```powershell
pwsh -File .\scripts\stop.ps1
pwsh -File .\scripts\start.ps1
```

Si se inició la API directamente en una terminal, detenerla con Ctrl+C y volver a ejecutar el comando habitual. No ejecutar ambas formas a la vez. El receptor de puerto 8010 se inicia por separado y no se necesita reiniciarlo para el monitor. El arranque aplica la migración aditiva pendiente; en este entorno ya se aplicó.

4. Abrir [Cámaras e identidades](http://127.0.0.1:5173/gestion/camaras) y pulsar **Comprobar Protect**. El resultado deberá mostrar la versión y la G6 Turret devueltas en ese momento por la API. **Actualizar panel** solo vuelve a leer el estado guardado y las recepciones.

Para retirar la credencial, eliminar exclusivamente `.local/unifi-monitor.json`; el estado volverá a «Sin configurar». Las recepciones no se borran.

## Diagnosticar los dos GET sin exponer la clave

Si el panel muestra «Protect rechazó la clave de integración» (HTTP 401), el destino respondió y TLS funcionó: el problema es la credencial, no la red. Usa la configuración privada ya guardada para repetir los dos GET y ver qué metadata devuelve Protect, sin volver a escribir la clave ni mostrarla:

```powershell
pwsh -File .\scripts\diagnose-unifi-monitor.ps1
```

El comando lee `.local/unifi-monitor.json` en el proceso, no imprime la clave, no escribe archivos y no modifica Protect. Muestra el estado HTTP de `/meta/info` y `/cameras`, la versión, los nombres de campos devueltos y una lista saneada por cámara. Si el primer GET devuelve 401, genera una API key **local** en Protect → Settings → Control Plane → Integrations y vuelve a ejecutar el configurador; no uses la clave de la nube ni el secreto del receptor webhook.

## Recorrido de los datos

```text
Navegador → API local :8000 → Protect (dos GET al comprobar)
                         ↕
                     PostgreSQL
                         ↑
Protect → receptor independiente :8010 (POST autenticado)
```

| Endpoint del backend local | Comportamiento |
|---|---|
| `GET /api/integrations/unifi/status` | Lee configuración saneada, último intento/éxito e historial de recepción. No consulta Protect. |
| `POST /api/integrations/unifi/check` | Consulta Protect en el servidor y guarda un resultado saneado; devuelve el mismo resumen actualizado. No acepta URL ni clave desde el navegador. |

El POST de comprobación modifica solamente nuestro historial. Las únicas llamadas a Protect son GET a `/proxy/protect/integration/v1/meta/info` y `/proxy/protect/integration/v1/cameras`, con `X-API-KEY`. No cambia cámara, grabación, alarma ni configuración de Protect.

La interfaz lee el estado cada 30 segundos mientras la pestaña está visible. No ejecuta consultas automáticas al equipo. La comprobación tiene un intervalo mínimo de 10 segundos por configuración y un bloqueo de concurrencia en el proceso local. No es una cola distribuida ni un monitor de disponibilidad continua.

Una consulta correcta conserva vigencia visual durante 90 segundos. Después aparece «Sin comprobación reciente» y se muestra el inventario como último estado conocido. Un intento fallido mantiene el último inventario correcto con etiqueta histórica, sin contarlo como cámara conectada actual. Si no puede actualizarse el propio backend, los datos conservados también se muestran como historial. Las fechas se presentan en America/Lima.

El historial de consultas se guarda en `unifi_connection_checks`, separado de `unifi_webhook_receipts`. Se conservan fecha, resultado, duración, URL, versión e inventario con campos permitidos; ninguna clave se guarda en esta tabla. Una huella interna de la configuración evita reutilizar el éxito anterior al cambiar URL, clave o política TLS; esa huella tampoco se envía al navegador.

La API principal sigue limitada a loopback y estos endpoints a clientes locales en desarrollo. No se exponen por el receptor 8010. Los permisos editables del prototipo académico no autentican este panel; no desplegarlo como servicio compartido sin implementar autorización real. `/api/health` comprueba API/BD y devuelve `unifi_connected: null`: consultar el endpoint específico para el estado de Protect.

## Si algo falla

| Resultado | Comprobación siguiente |
|---|---|
| Sin configurar | Ejecutar el configurador oculto; no basta haber usado antes el script de diagnóstico. |
| Configuración inválida | Volver a ejecutar el configurador con la autoridad HTTPS verificada, sin ruta ni parámetros. |
| HTTP 404 del panel | Reiniciar la API anterior para cargar las rutas nuevas. |
| Tiempo agotado / inaccesible | Comprobar Teleport/LAN y dirección antes de repetir. Seguir la guía de conectividad. |
| Certificado rechazado | Configurar confianza o repetir el configurador con la opción explícita de certificado autofirmado para la consola conocida. |
| Clave rechazada / acceso denegado | Ejecutar `scripts/diagnose-unifi-monitor.ps1`. Si el 401 aparece en `/meta/info`, generar una API key local nueva en Protect → Settings → Control Plane → Integrations y reconfigurar. No sustituirla por la clave de la nube ni por el secreto webhook. |
| Protect no ofrece la ruta | Verificar que el destino sea UniFi y contrastar la documentación instalada; no adivinar rutas ni reenviar la clave a otro host. |
| HTTP 503 / BD indisponible | Comprobar PostgreSQL, migraciones y API. No se considera una comprobación nueva guardada. |
| No llegan nuevas recepciones | El GET de inventario no prueba el recorrido de vuelta. Seguir [WEBHOOKS_UNIFI.md](WEBHOOKS_UNIFI.md), revisar receptor, IP de entrega y acción Webhook de la alarma. |

El cliente limita las respuestas, usa tiempos de espera y no sigue redirecciones ni proxies del entorno. Los errores devueltos son categorías controladas; no exponen respuestas originales de Protect, claves o detalles de conexión de la BD.

## Verificación de esta entrega

- 65 pruebas de backend aprobadas en la base aislada `trener_lab_test`: consultas, errores HTTP/TLS/red, límite de respuesta, secreto fuera de la respuesta, persistencia, historial antiguo y restricción local.
- 101 pruebas de frontend y compilación TypeScript/Vite aprobadas; incluye estados sin configurar, históricos, fallo del backend, consulta manual y campos no informados. Se usó jsdom, sin controlar el navegador ni inspección visual real.
- Suites offline de PowerShell: 14 de conectividad, 10 de scripts webhook y 13 de configuración/diagnóstico. No envían tráfico ni escriben una clave real.
- Migración aditiva aplicada conservando datos previos. Lectura local del endpoint: **4 recepciones**, última `43ce90fa-f917-4b08-9a9c-4808e00cfff0`; conexión del monitor **sin configurar**. No se introdujo una API key ni se consultó Protect desde el agente en esta entrega.

Comprobación conjunta, con PostgreSQL disponible:

```powershell
pwsh -File .\scripts\check.ps1
```

La consulta real queda para cuando el usuario configure la clave y pulse Comprobar Protect con la ruta de red activa. No requiere almacenamiento para intentar los GET de inventario ya validados, pero estos GET no validan funciones faciales ni grabación.

Referencias de campos y rutas: [API oficial de cámaras Protect](https://developer.ui.com/protect/v7.3.60/get-v1cameras), [documentación oficial Protect](https://developer.ui.com/protect). El contrato se debe contrastar si cambia la versión instalada.
