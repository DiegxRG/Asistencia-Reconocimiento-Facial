# Instrucciones del proyecto Trener

## Demostración fuera de sede

Si el usuario indica traslado o pide preparar la demo en otra ubicación, lee primero [la guía UniFi](docs/GUIA_CONECTIVIDAD_UNIFI.md) y después [el manual de traslado](docs/DEMO_FUERA_DE_SEDE.md). Sigue su secuencia completa. La evidencia histórica de 2026-11 y los apartados que describen solo simulación no acreditan el estado actual. Contrasta con [el arranque vigente](INICIO_TRENER.md) y el código.

- Usa Iniciar TRENER.cmd o scripts/iniciar-colegio.ps1 -SinVentana. Detecta la ruta efectiva a 10.51.1.1 por Ethernet física directa o Teleport. Confirma el destino de la alarma antes de presentar. El lanzador no modifica DHCP, alarmas, VPN ni firewall. Lee la preparación previa del manual y el [guion del cliente](docs/PRESENTACION_CLIENTE_TRENER.md).
- El modo automático persiste. Mantén confirmación durante el montaje y verifica con el operador el nuevo acceso exclusivo antes de activarlo. Conserva los vínculos y las marcas previas.
- Comprueba inventario, conector, receptor, Test Alarm real y jornada. Pide un pase de un adulto autorizado vinculado sin marca. Verifica origen automático, primera hora y unicidad en PostgreSQL y portal, incluida una segunda detección. Distingue lo verificado de lo pendiente antes de presentar. No uses datos simulados como evidencia.

## Contexto y alcance

- Aplicación especializada en asistencia para un colegio y una sede. No introducir multitenancy ni funciones de ERP sin un nuevo requerimiento.
- React/TypeScript con módulos por funcionalidad y CSS propio. `App.tsx` inicia el enrutador. Mantener separados operación diaria y mantenimientos de Gestión del colegio.
- Los módulos académicos del frontend guardan datos ficticios en localStorage. El backend FastAPI/PostgreSQL conserva un modelo anterior de simulación y no sirve al nuevo padrón. Cámaras tiene una pestaña Conectividad real que lee inventario saneado y recepciones mediante la API local. Existe una app separada de captura webhook UniFi; se confirmó envío de Test Alarm desde Protect y persistencia, sin procesamiento facial ni asistencia automática real.
- Comunicarse en español, explicar decisiones relevantes para que el usuario aprenda y conservar las explicaciones técnicas en documentación, fuera de las pantallas operativas.
- Usar comandos y pruebas. Respetar la preferencia de no controlar navegador/aplicaciones mediante automatización de UI.

## Documentos que consultar según el trabajo

- Estado general y arranque: `README.md` y sección vigente de `PLAN_IMPLEMENTACION.md`.
- Académico/frontend: `docs/ORGANIZACION_PORTAL.md`, `docs/REQUISITOS_Y_ESCENARIOS.md` y `docs/REGISTRO_Y_MATRICULA.md`.
- Toda tarea de conexión, diagnóstico o eventos UniFi: leer primero `docs/GUIA_CONECTIVIDAD_UNIFI.md`. Para canales y límites de la investigación, consultar `docs/CONECTIVIDAD_UNIFI_PILOTO.md`.
- Receptor y primera prueba de envío: `docs/WEBHOOKS_UNIFI.md`.
- Panel real de cámaras, configuración privada, vigencia de estados y endpoints locales: `docs/MONITORIZACION_UNIFI.md`.

## Evidencia de conectividad y límites

El 02/11/2026 el usuario confirmó dos GET correctos con WiFiman Teleport conectado: Protect 7.3.70 y G6 Turret TXDX `CONNECTED`, id `6ae373a701f04003e40005ac`. Destino LAN: `https://192.168.1.1`. Sin Teleport, esa dirección abrió Movistar en la conexión probada. Son datos históricos del laboratorio: no asumir que la VPN sigue activa, que la IP conserva el mismo destino o que la cámara sigue conectada.

El usuario también confirmó un POST ficticio persistido por el receptor local: recepción `6832e59e-3922-4c5d-92ec-6527f09d1db7`, 02/11/2026 16:49:56 UTC, par `127.0.0.1`, 149 bytes. Es evidencia de recepción/guardado local, no de envío desde Protect. Se observó una interfaz de túnel con `192.168.2.1/32` como candidato para probar el recorrido de vuelta por VPN; no asumir que sea fijo o alcanzable desde la consola. Los detalles están en `docs/WEBHOOKS_UNIFI.md`.

Después el usuario confirmó otro POST ficticio apuntando explícitamente a `http://192.168.2.1:8010/integrations/unifi/protect/webhook`, recepción `63b7f879-4d8d-48b6-9f98-fcfaeef98293`. Ese resultado acreditaba solamente envío desde la propia laptop. No repetir esa prueba local como sustituto de la validación del origen.

Posteriormente, Test Alarm de Protect produjo las recepciones `ed90c81c-ae01-4fb0-b0f7-7046c3c593e2` (17:20:44 UTC, 326 bytes) y `43ce90fa-f917-4b08-9a9c-4808e00cfff0` (17:23:46 UTC, 327 bytes) el 02/11/2026, con par HTTP `172.31.252.115`, coincidente con la WAN observada. El usuario ejecutó los envíos y el agente comprobó estructura/almacenamiento por lectura local. El UUID aportado por el usuario `47cbc6ee-1f4d-47dd-bce6-b32a93ce7319` coincide exactamente con `alarm.conditions[0].condition.value` y `alarm.triggers[0].value` de la última recepción: es referencia del disparador webhook. No tratarlo como alumno, rostro o clave única de cada entrega. No asumir que Test Alarm representa el contrato de un reconocimiento real ni que eventId ya sea una clave homologada de deduplicación.

- Acceso por Site Manager y pertenecer a la misma infraestructura física no prueban acceso a la LAN de Protect desde la laptop.
- Antes de enviar una clave a una IP que produjo Movistar/404, verificar con el usuario el destino UniFi o la ruta/VPN. No adivinar otra URL ni probar la clave contra otros equipos.
- Diferenciar: red accesible, API autenticada, cámara conectada, webhook recibido, identidad facial útil y asistencia registrada. Acreditar cada etapa con su evidencia; las primeras no acreditan las siguientes.
- `face` en tipos soportados/configurados no demuestra un reconocimiento facial en ejecución. No inventar confianza, dirección de ingreso, prueba de vida, reintentos ni recuperación de eventos.

## Cuándo validar

| Trabajo | Validación necesaria |
|---|---|
| Documentación o diseño/frontend sin integración | Revisar enlaces/coherencia o ejecutar pruebas/build de frontend según el cambio. La VPN no es un requisito. |
| Cambiar scripts de diagnóstico o arranque | Ejecutar `pwsh -NoProfile -File .\scripts\tests\test-unifi-connection.tests.ps1` y, si afecta receptor/scripts webhook, `pwsh -NoProfile -File .\scripts\tests\test-unifi-webhook-scripts.tests.ps1`; para configuración del panel, `pwsh -NoProfile -File .\scripts\tests\test-unifi-monitor.tests.ps1`. Analizar sintaxis. Estas pruebas no usan red ni claves reales. |
| Cambiar captura webhook/backend/migraciones | Ejecutar pytest en `backend` con PostgreSQL disponible; usa `trener_lab_test`. Verificar persistencia antes de 202, errores sin secretos, límites y ausencia de marcas automáticas. No mostrar tracebacks que expongan conninfo o payloads. |
| Iniciar una sesión cuyo objetivo es la integración UniFi | Verificar LAN/Teleport y ejecutar la prueba real, o `start.ps1 -ValidateUniFi` con URL explícita; usar `-ExpectedCameraId` para comprobar el equipo del piloto. |
| Cambiar red/VPN, clave, firmware, cámara o transporte | Repetir la consulta real antes de afirmar que la integración funciona. Ante un cambio posterior a una prueba, su éxito anterior deja de acreditar el estado actual. |
| Trabajar en webhooks/reconocimiento/asistencia real | Además de API/cámara, exigir pruebas propias de envío desde Protect, payload/identidad y decisión de asistencia. No usar un POST local como prueba de envío por Protect. |
| Cambiar el monitor de conectividad | Probar backend aislado y frontend/build, incluyendo credenciales ausentes, errores, datos antiguos y secretos fuera de respuestas. El GET de estado y la salud no consultan Protect; la comprobación explícita hace dos GET y guarda un inventario saneado. No simular verde con datos históricos. |

No ejecutar consultas reales cada vez que se levanta el frontend o se ejecuta una prueba unitaria. `scripts/check.ps1` incorpora las pruebas offline de UniFi; no debe pedir API key ni conectarse a la cámara. Las comprobaciones reales son explícitas y no se ejecutan en CI por defecto.

## Arranque y diagnóstico

- Arranque habitual: `scripts/start.ps1`. Modo con comprobación previa: PowerShell 7, `scripts/start.ps1 -ValidateUniFi -ConsoleUrl <URL verificada>`, opcionalmente `-ExpectedCameraId`.
- `-ValidateUniFi` falla antes de iniciar procesos, Docker o migraciones si no puede consultar Protect o no hay cámara conectada. No afirmar que este modo conecta eventos con el frontend: aún no existe ese conector.
- Ante error: seguir la secuencia de la guía (versión de shell → ruta/VPN/destino → TCP/TLS → autenticación → API → cámara). Cambiar una variable por vez y registrar qué prueba falló.
- No automatizar activación de VPN, cambios de subred, apertura de puertos ni reinicios/reset del equipo como supuesto remedio de un 404. Continuar el trabajo independiente si falta acceso al hardware y reportar qué validación quedó pendiente.

## Credenciales y resultados

- La API key se introduce mediante el prompt oculto del script. No pedirla por chat, incluirla en argumentos/URLs, guardarla en documentación ni leer/mostrar `.env` completo.
- El diagnóstico puntual no guarda su API key. El panel usa `scripts/configure-unifi-monitor.ps1`, que guarda la clave de Protect en `.local/unifi-monitor.json` únicamente en este entorno de desarrollo. Tratar ese archivo como secreto: no leerlo a salida de herramientas ni incluirlo en fixtures, respuestas o Git; no usar el secreto del receptor. La configuración se lee en el backend, nunca en localStorage ni variables Vite. No sustituir la clave real durante las pruebas offline.
- Desde el 03/11/2026, receptor y script de POST reutilizan su secreto desde `.local/unifi-webhook.json`; `scripts/configure-unifi-webhook.ps1` permite guardar el mismo valor existente una vez. Prioridad: variable de entorno de proceso → archivo → prompt inicial y guardado. No generar/rotar secretos automáticamente ni volver a pedirlos en cada arranque. No leer ese archivo a salida de herramientas, copiarlo a fixtures ni confundirlo con la API key de Protect. `-CopyToClipboard` es una acción explícita para el usuario, nunca un efecto del arranque; las pruebas deben simular el portapapeles y el archivo. Cambiar el secreto exige actualizar la alarma y reiniciar el receptor.
- Conectividad real y Configuración escolar son vistas diferentes: no reemplazar cámaras del padrón ni asociaciones ficticias al consultar Protect. Los endpoints administrativos del monitor solo admiten desarrollo local; no publicarlos en el receptor. Tras 90 s sin comprobar, mostrar historial, no conexión actual. Las recepciones se releen cada 30 s sin consultas al equipo.
- `-AllowSelfSigned` es una opción explícita para la consola local conocida durante el piloto. Mantener validación de certificados por defecto y no desactivarla globalmente.
- Mantener los servicios del laboratorio en loopback; no exponer sus endpoints administrativos a la LAN para recibir un webhook.
- El receptor ya implementado se inicia explícitamente con `scripts/start-unifi-webhook.ps1`; no se inicia con `start.ps1`. Mantener loopback por defecto o una IPv4 concreta de la laptop para una prueba LAN autorizada. No usar 0.0.0.0 ni modificar firewall/VPN automáticamente. Usa secreto propio (Bearer o Basic usuario `trener`) y una tabla de recepciones independiente; no procesar mensajes como asistencia sin homologar su contrato.
- Al cerrar una comprobación, registrar fecha, transporte, destino verificado, versión/cámara, resultado y límites, sin secretos. Si la ejecutó el usuario, atribuir esa evidencia al usuario; no decir que el agente ejecutó una prueba real.
- Una prueba simulada acredita el comportamiento del script; una prueba histórica no es un monitor de conexión actual. No prometer entrega sin pérdidas por usar webhooks o reconexión WebSocket.
