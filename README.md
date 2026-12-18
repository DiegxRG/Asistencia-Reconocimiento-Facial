# Sistema de asistencia escolar Trener

Portal para un colegio y una sede, organizado en tareas diarias y gestión administrativa. La organización vigente se explica en [ORGANIZACION_PORTAL.md](docs/ORGANIZACION_PORTAL.md); el alcance y los casos de negocio se conservan en [REQUISITOS_Y_ESCENARIOS.md](docs/REQUISITOS_Y_ESCENARIOS.md) y [PLAN_IMPLEMENTACION.md](PLAN_IMPLEMENTACION.md).

## Abrir el frontend

Desde `frontend`:

```powershell
npm ci
npm run dev
```

Abre [el portal local](http://127.0.0.1:5173/). Si ya está iniciado, recarga ese panel. Los módulos académicos funcionan sin Docker/Python; la vista de conectividad real de Cámaras requiere API y PostgreSQL.

## Recorrido actual

- Asistencia, Salones, Revisión y Reportes son las tareas diarias.
- Gestión del colegio contiene Estudiantes, Matrículas, Estructura académica, Horarios, Calendario, Usuarios/permisos y Cámaras/identidades.
- Salones permite recorrer nivel → grado/edad → salón → alumnos y asistencia.
- Estudiantes permite guardar código/nombre y, opcionalmente, documento y fecha de nacimiento. Nueva matrícula busca por nombre/código/documento, permite registrar al estudiante dentro del mismo diálogo y elige salón por nivel → grado/edad → salón. Los traslados y retiros conservan el historial.
- Horarios permite asignar una plantilla a varios salones; Calendario maneja cambios por fecha y salón.
- El menú plegable conserva iconos/enlaces y recuerda su estado. La búsqueda global se abre con Ctrl/Cmd+K.

Las páginas de aprendizaje, laboratorio y los generadores de eventos se retiraron del frontend. Los eventos de prueba siguen cubiertos por funciones/pruebas de dominio, sin pantallas técnicas dentro del producto.

Los datos académicos actuales son ficticios y se guardan en localStorage (`trener.frontend.prototype.v1`) del navegador/origen. No se envían a UniFi ni al backend. La pestaña Conectividad real consulta inventario de Protect a través del servidor y recepciones persistidas en PostgreSQL; no mezcla esos datos con el padrón ficticio. Los permisos editables son configuración del prototipo: la autenticación y autorización reales se implementarán en el servidor. No se borraron los datos anteriores. La actualización de etiquetas iniciales conserva los nombres personalizados e identificadores.

## Verificar el frontend

```powershell
npm test
npm run build
```

Último resultado (02/11/2026): **101 pruebas en catorce archivos y compilación aprobadas**. Las pruebas usan jsdom; no se controló el navegador ni se realizó inspección visual real. El [registro de organización](docs/ORGANIZACION_PORTAL.md) detalla cambios y límites. La [guía de registro y matrícula](docs/REGISTRO_Y_MATRICULA.md) explica los campos opcionales, búsqueda acotada y el adaptador local pendiente de conectar al servidor.

Los horarios pueden duplicarse para ajustar una variante sin alterar la plantilla anterior. El editor de roles mantiene los permisos de consulta necesarios para sus acciones. El selector académico abre por defecto el año correspondiente a la fecha actual y ajusta la fecha al cambiar de año.

## Comprobar la conexión real con Protect

Para preparar la conexión fija en la LAN y la prueba con el M.2, consulta la [decisión de arquitectura](PLAN_IMPLEMENTACION.md#35-conexión-fija-con-protect-y-preparación-del-m2). La API key de Protect se reutiliza para consultar la consola; recibir eventos solo exige el secreto del receptor.

En PowerShell 7, desde la raíz y sustituyendo la dirección por la de tu consola:

Comprueba antes que esa dirección abre la consola UniFi correcta. Si aparece Movistar u otro router, falta resolver el acceso a la LAN de UniFi o la VPN; no introduzcas la clave para ese destino. Ver Protect a través de Site Manager no acredita conectividad local desde la laptop.

```powershell
.\scripts\test-unifi-connection.ps1 -ConsoleUrl https://192.168.1.1
```

Solicita una clave local con entrada oculta y consulta versión y cámaras mediante dos GET. No necesita los servidores del proyecto, no cambia equipos, no guarda la clave y no crea asistencias. La opción explícita `-AllowSelfSigned` permite una prueba con una consola local conocida cuyo certificado autofirmado no tenga confianza configurada.

**Conexión real confirmada por el usuario el 02/11/2026 mediante WiFiman Teleport**: Protect 7.3.70 y G6 Turret TXDX `CONNECTED`. Sin Teleport, esa IP abrió Movistar y produjo el 404 inicial. También se confirmó envío de Test Alarm al receptor y persistencia en PostgreSQL. Los tipos faciales configurados y esta prueba de alarma no acreditan un reconocimiento real ni conectan eventos con el frontend.

La [guía operativa de conectividad](docs/GUIA_CONECTIVIDAD_UNIFI.md) contiene el procedimiento completo, alternativas, tabla de errores y evidencia esperada. La [investigación del piloto](docs/CONECTIVIDAD_UNIFI_PILOTO.md) conserva los canales y el historial. [AGENTS.md](AGENTS.md) indica cuándo repetir la validación en futuras sesiones.

Para comprobar específicamente la Turret del piloto:

```powershell
pwsh -File .\scripts\test-unifi-connection.ps1 -ConsoleUrl https://192.168.1.1 -AllowSelfSigned -ExpectedCameraId 6ae373a701f04003e40005ac
```

Pruebas reproducibles del diagnóstico y del fallo previo al arranque, sin VPN, cámara, claves reales ni Docker:

```powershell
pwsh -NoProfile -File .\scripts\tests\test-unifi-connection.tests.ps1
```

## Mostrar conectividad real en el portal

En Gestión del colegio → Cámaras e identidades, la pestaña **Conectividad real** muestra consola, equipos e historial de recepción. Preparar la clave privada del servidor con entrada oculta:

```powershell
pwsh -File .\scripts\configure-unifi-monitor.ps1 -ConsoleUrl https://192.168.1.1 -AllowSelfSigned
```

Conectar antes Teleport/LAN y verificar el destino UniFi. Si la API estaba iniciada antes de incorporar este código, reiniciar con `stop.ps1` y `start.ps1`; después pulsar **Comprobar Protect** en el panel. El receptor webhook se mantiene separado. La [guía del panel](docs/MONITORIZACION_UNIFI.md) explica campos, estados, archivo privado de credenciales y diagnóstico. Una consulta correcta caduca visualmente a los 90 segundos; las recepciones se releen cada 30 segundos sin consultar el equipo.

## Requisitos del backend existente

- Windows con PowerShell, Python 3.13, Node.js 22.12 o posterior compatible con Vite 7, y npm.
- PowerShell 7 (`pwsh`) para las comprobaciones UniFi y su suite offline incluida en `check.ps1`.
- Docker Desktop con motor Linux en ejecución.
- Puertos locales disponibles: 5173 para el panel, 8000 para la API y 55432 para PostgreSQL.

La implementación se verificó en Python 3.13 y Node.js 24. Las dependencias resueltas se conservan en `backend/requirements.txt` y `frontend/package-lock.json`.

## Receptor de webhooks UniFi: piloto

La [guía de prueba del receptor](docs/WEBHOOKS_UNIFI.md) explica autenticación Bearer/Basic, configuración de Alarm Manager, elección de IP LAN y diagnóstico. La API key permite consultar Protect; el secreto del receptor permite aceptar sus mensajes. Se configuran una vez, sin pedirlos en cada arranque habitual.

Para conservar el secreto que ya configuraste en la alarma, ejecuta **una sola vez**:

```powershell
pwsh -File .\scripts\configure-unifi-webhook.ps1
```

Se guarda en `.local/unifi-webhook.json`, ignorado por Git, y se reutiliza al iniciar el receptor y enviar pruebas. El primer uso también puede pedirlo y guardarlo si aún no existe el archivo. No generar otro para una alarma que ya funciona. La opción `-CopyToClipboard` del configurador permite copiar el guardado sin mostrarlo en terminal. Si cambias el valor, actualizar la alarma y reiniciar el receptor. El arranque habitual `start.ps1` no pide claves.

Con PostgreSQL disponible, iniciar el receptor en una terminal desde la raíz (loopback por defecto):

```powershell
pwsh -File .\scripts\start-unifi-webhook.ps1
```

Desde otra terminal, enviar un mensaje ficticio y comprobar lo guardado:

```powershell
pwsh -File .\scripts\test-unifi-webhook.ps1
pwsh -File .\scripts\show-unifi-receipts.ps1 -Limit 10
```

El receptor usa puerto 8010 y se detiene con Ctrl+C. Para la prueba desde Protect hay que iniciarlo con `-ListenAddress` y la IPv4 real de la laptop en la LAN de UniFi; no usar la IP del Cloud Gateway ni `127.0.0.1` como URL de entrega en Protect. El usuario confirmó que puede conectar la laptop por LAN. No se modifican reglas de firewall automáticamente.

Solo se exponen recepción autenticada y `/health`. Cada entrega válida se guarda antes de responder 202, con límite de 64 KiB y sin generar asistencia. La migración aditiva ya se aplicó en el entorno de esta entrega, conservando los conteos previos. El usuario confirmó dos entregas de Test Alarm desde Protect; la [guía](docs/WEBHOOKS_UNIFI.md) registra fechas, UUID y estructura observada. El contrato facial y su procesamiento siguen pendientes.

## Preparar una instalación local

Desde la raíz del proyecto:

```powershell
.\scripts\setup.ps1
```

El script crea `.env` con una contraseña local aleatoria si no existe, prepara `.venv`, instala dependencias, inicia PostgreSQL, aplica migraciones y carga el catálogo ficticio sin borrar eventos existentes.

La primera preparación necesita Internet para descargar dependencias e imagen de PostgreSQL. La ejecución posterior usa los servicios locales. No se cargan fuentes ni recursos visuales desde una CDN.

No compartir `.env`, `.venv`, `.local` ni los volúmenes de datos. El archivo `.env.example` documenta la configuración sin incluir secretos reales.

## Iniciar y detener

```powershell
.\scripts\start.ps1
```

Inicia API, worker y Vite en segundo plano sin abrir ventanas. Los logs quedan en `.local/`. El script registra los procesos que creó y rechaza puertos ocupados por otros servicios.

Para una sesión de integración con el equipo, conectar antes Teleport/LAN y usar el modo explícito:

```powershell
pwsh -File .\scripts\start.ps1 -ValidateUniFi -ConsoleUrl https://192.168.1.1 -AllowSelfSigned -ExpectedCameraId 6ae373a701f04003e40005ac
```

Ese modo consulta Protect y exige la cámara indicada `CONNECTED` antes de iniciar Docker, aplicar migraciones o arrancar servicios. Si falla, se detiene ese intento sin detener servicios ya existentes. El arranque habitual no depende de la cámara. La comprobación no conecta eventos reales al frontend ni permanece monitorizando la VPN.

- Panel: [http://127.0.0.1:5173/](http://127.0.0.1:5173/).
- Ingreso de hoy: [http://127.0.0.1:5173/ingreso-hoy](http://127.0.0.1:5173/ingreso-hoy). Padrón ficticio y registro manual en PostgreSQL. El arranque carga el padrón de forma idempotente. Ver [alcance y comprobaciones](docs/INGRESO_HOY_PILOTO.md).
- Padrón del piloto: [http://127.0.0.1:5173/gestion/padron-piloto](http://127.0.0.1:5173/gestion/padron-piloto). Importación CSV con vista previa y verificación de vigencia.
- Jornada del piloto: [http://127.0.0.1:5173/gestion/jornada-piloto](http://127.0.0.1:5173/gestion/jornada-piloto). Horario semanal y excepciones de «Ingreso de hoy».
- API interactiva: [http://127.0.0.1:8000/api/docs](http://127.0.0.1:8000/api/docs).
- Salud de API y base: [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health).

Para detener los procesos iniciados por el script:

```powershell
.\scripts\stop.ps1
docker compose stop db
```

Detener PostgreSQL conserva el volumen y los datos. No ejecutar `docker compose down -v` si se quieren conservar las pruebas.

También puedes ejecutar los componentes en tres terminales para observar su salida. En cada terminal parte de la raíz y ejecuta el comando correspondiente:

```powershell
# Terminal 1
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
# Terminal 2
Set-Location backend
..\.venv\Scripts\python.exe -m app.worker
```

```powershell
# Terminal 3
Set-Location frontend
npm.cmd run dev
```

No iniciar simultáneamente estas terminales y `start.ps1`: ocuparían los mismos puertos. Ctrl+C detiene los procesos iniciados directamente en una terminal.

## Estado del backend

FastAPI/PostgreSQL sirven el padrón ficticio, matrículas y marcas de **Ingreso de hoy**. Los otros módulos académicos del frontend todavía usan el prototipo del navegador. El laboratorio anterior y el monitor de Protect conservan sus propios registros.

## Archivos para estudiar

Consulta [ORGANIZACION_PORTAL.md](docs/ORGANIZACION_PORTAL.md) para localizar rutas, componentes de salones/gestión, reglas y estilos actuales. App.tsx inicia el enrutador; las vistas permanecen en sus módulos. El diseño usa React/TypeScript y CSS propio, sin Tailwind ni nuevas dependencias.

## API del backend existente

| Método y ruta | Uso |
|---|---|
| `GET /api/health` | Comprobar conexión de API a PostgreSQL. No certifica que el worker esté vivo. |
| `GET /api/pilot/ingress` | Jornada de Lima, padrón vigente y marcas del piloto. Acepta `?day=AAAA-MM-DD`. |
| `POST /api/pilot/ingress/manual` | Registrar un ingreso verificado. Devuelve `201` al guardar o `200` con la marca original si ya existía. |
| `POST /api/pilot/roster/preview` y `POST /api/pilot/roster/import` | Revisar y cargar el padrón CSV del piloto local. |
| `GET /api/integrations/unifi/status` | Estado guardado y últimas recepciones; no consulta Protect. |
| `POST /api/integrations/unifi/check` | Comprobación explícita de versión/cámaras; credencial solo en servidor. |
| `GET /api/snapshot?school_date=2026-10-30` | Catálogo, jornada, resultados y últimas 100 observaciones de la fecha en Lima. |
| `POST /api/demo/events` | Persistir un mensaje ficticio. Devuelve 202 después del commit. |
| `POST /api/demo/sessions` | Crear jornada de ejemplo; repetir los mismos valores es idempotente y cambiarlos se rechaza. |

El origen simulado lo asigna el servidor. Un cliente no puede enviar libremente código escolar, confianza o estado de asistencia. El webhook UniFi es otra app/puerto: `POST /integrations/unifi/protect/webhook`, sin procesar asistencia. Su contrato de evento/identidad debe validarse con payloads reales; no se monta en esta API del laboratorio.

## Verificar el proyecto

Con PostgreSQL iniciado:

```powershell
.\scripts\check.ps1
```

Las pruebas de backend utilizan una base separada llamada `trener_lab_test`, creada en el mismo servidor local. Limpian únicamente las tablas de esa base de pruebas. No vacían `trener_dev`. Las pruebas de frontend usan Vitest y jsdom desde comandos, sin controlar el navegador. La compilación comprueba TypeScript y genera `frontend/dist/`.

Consulta [el registro de verificación](docs/VERIFICACION_FASE_1.md) para conocer los resultados y límites de esta entrega.

El registro académico anterior está en [VERIFICACION_FRONTEND_MODULOS.md](docs/VERIFICACION_FRONTEND_MODULOS.md). La [entrega del monitor](docs/MONITORIZACION_UNIFI.md) registra los resultados actuales: 101 pruebas de frontend, 65 de backend, 37 de scripts offline y compilación aprobadas. Estas pruebas automatizadas no consultan cámaras ni sistemas externos.

## Límites actuales

Módulos académicos locales con datos ficticios; sin sincronización multiusuario, autenticación/autorización académica, reconocimiento facial validado ni entrega al sistema escolar. El receptor tiene autenticación propia y persistencia PostgreSQL; el usuario confirmó Test Alarm desde Protect, sin validar reconocimiento, reintentos ni recuperación con la BD caída. El monitor nuevo requiere configurar su clave privada y comprobar la conexión; el estado histórico no acredita disponibilidad actual. Los servicios administrativos permanecen en loopback. El siguiente trabajo requiere homologar eventos reales, contratos/migraciones académicas y permisos de servidor.
