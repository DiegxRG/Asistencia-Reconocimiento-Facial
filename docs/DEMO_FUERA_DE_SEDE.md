# TRENER · Demostración fuera de la empresa

**Sí, se puede trasladar el ensayo.** Lleva la misma consola con su almacenamiento, la G6 ya adoptada y la misma laptop con el mismo usuario de Windows. Protect conserva los perfiles en la consola y TRENER depende de PostgreSQL y de la cuenta cifrada local. Verifica los vínculos al llegar. No restablezcas equipos ni vuelvas a adoptar la cámara.

**Recomendación** — Ensaya primero el montaje por cable en la empresa. Reserva 45 minutos en destino antes de presentar. Si el gateway da servicio a la empresa, coordina la interrupción y el retorno antes de desconectarlo. Si es crítico y no hay sustitución, no lo retires.

## 1. Antes de salir

- [ ] En [Ingreso de hoy](http://127.0.0.1:5173/ingreso-hoy) desactiva Automático y confirma. El ajuste persiste entre reinicios. La posición nueva requiere comprobar de nuevo el sentido de entrada.
- [ ] Comprueba el acceso local a Protect y que los siete adultos del ensayo mantienen sus perfiles y vínculos. Reserva **una persona sin marca** para validar y deja a las demás sin marcar para la presentación. Si pruebas el mismo día en la empresa, esa marca seguirá contando en destino.
- [ ] Guarda respaldo privado de la configuración de UniFi y de PostgreSQL. Anota destino, horario, cámaras y filtros de la alarma original para restaurarlos. No guardes claves ni capturas con rostros en el repositorio. Si sigue vigente la contraseña visible en una captura anterior, cámbiala en privado, actualiza el conector y vuelve a validar antes de viajar.
- [ ] Prueba Docker Desktop y la aplicación con antelación. Evita actualizar firmware o dependencias el día de la demo. Detén la captura y apaga la consola de forma ordenada antes de transportarla.
- [ ] Lleva fuente del gateway, cargador, regleta, dos cables Ethernet y uno de repuesto, adaptador USB–Ethernet si hace falta, soporte estable y cable de proyección. Lleva el inyector o switch PoE habitual si no usas el puerto PoE del gateway.

## 2. Montaje recomendado en destino

```text
Cloud Gateway Fiber con Protect
  ├── LAN con PoE ───── G6 Turret
  └── LAN de datos ──── laptop Windows con TRENER y Docker
                            └── HDMI al proyector
```

Usa el puerto marcado PoE para la cámara. Con inyector, lleva LAN a Data In y PoE Out a la G6. Consulta las fichas de [Cloud Gateway Fiber](https://techspecs.ui.com/unifi/cloud-gateways/ucg-fiber) y [G6 Turret](https://techspecs.ui.com/unifi/cameras-nvrs/uvc-g6-turret).

1. Mantén una LAN privada del gateway. No conectes su LAN a la red del anfitrión. Si necesitas Internet y tienes permiso, conecta la red externa solo a WAN y verifica que las subredes no se solapen. El recorrido local puede funcionar sin Internet si ya están disponibles servicios, reloj, credenciales y dependencias. Ensáyalo desconectado antes de contar con ello.
2. Enciende el gateway, espera a Protect, conecta cámara y laptop. Usa un puerto con la red de gestión accesible. Comprueba DHCP, hora y fecha de Lima en ambos equipos. Evita rutas paralelas por Teleport hacia la misma consola.
3. Orienta la G6 hacia un punto posterior al ingreso, con luz frontal y sin captar público, salidas ni tránsito lateral. Solo adultos autorizados, de uno en uno. Si no puedes aislar el paso, mantén confirmación manual.

## 3. Qué decirle a Codex al llegar

> Lee AGENTS.md y docs/DEMO_FUERA_DE_SEDE.md. Estamos en destino con el mismo gateway, G6 y laptop. Valida la LAN directa, levanta TRENER y el receptor, comprueba Protect, los vínculos y la jornada. Indícame el destino exacto para Test Alarm y espera la evidencia real. Antes de activar automático confirma conmigo la posición de entrada. Probemos primero con una persona y comprueba una sola marca en PostgreSQL y en el panel antes de presentar. No borres marcas ni cambies los vínculos.

## 4. Arranque técnico para Codex o el operador

### Preparación única por cable antes del viaje

Haz el ensayo completo en la empresa con la misma laptop, adaptador Ethernet, puerto y gateway. Esto permite llevar la configuración lista y repetirla en destino sin escribir IP ni comandos.

1. Desactiva Automático antes del montaje. Conecta la laptop directamente al gateway y espera a que obtenga una IPv4 por DHCP. Desconecta Teleport durante este ensayo. En UniFi Network reserva la dirección asignada al adaptador Ethernet de la laptop. Verifica que se conserva al desconectar y reconectar el cable.
2. Abre **Iniciar TRENER.cmd**. Debes ver **Ruta a Protect por Ethernet**, la versión, la G6 conectada y la URL del receptor. Si aparece Teleport, revisa la ruta efectiva con `Find-NetRoute -RemoteIPAddress 10.51.1.1`. El lanzador no cambia métricas, subredes ni certificados.
3. En Protect → Alarm Manager → LAB - Asistencia Facial conserva en privado el destino original. Prepara el POST de la demo con la URL que imprime el lanzador, de la forma `http://<IP-RESERVADA>:8010/integrations/unifi/protect/webhook`. Conserva Known Faces, G6 y horario. Deja el destino de cable configurado desde el ensayo hasta el retorno. Mientras tanto la alarma no enviará al destino de Teleport. Coordina este intervalo antes de cambiarlo. No dupliques envíos a otras redes.
4. Ejecuta **Test Alarm desde Protect**. Verifica en PostgreSQL una recepción nueva con HTTP 202 y origen 10.51.1.1. Si el origen real difiere, comprueba la topología y el par TCP antes de ajustar el perfil en scripts/lib/ruta-colegio.ps1 y repetir las pruebas. No amplíes el permiso a una subred. Revisa con el responsable cualquier bloqueo de firewall. No lo desactives.
5. Ensaya el pase completo del apartado 5, preferiblemente otro día. Si vas a presentar sin Internet, repite el arranque sin WAN. Antes de embalar, vuelve al modo con confirmación. Si cambias el adaptador, la IP reservada, el puerto de red o el destino de la alarma, repite esta preparación.

### El día de la presentación

1. Enciende la consola, espera a Protect y conecta la laptop por el mismo cable y adaptador. Abre **Iniciar TRENER.cmd** una vez. Para Codex, el equivalente sin ventanas es `pwsh -NoProfile -File .\scripts\iniciar-colegio.ps1 -SinVentana`. El modo sin ventanas no abre WiFiman ni el navegador.
2. Comprueba que el transporte y la URL impresa coincidan con el ensayo. El destino del conector es 10.51.1.1 y la G6 esperada es `6b174bfc015d8603e4000db7`. Si utilizas Teleport necesitas el destino original preparado y el túnel conectado. El lanzador selecciona el receptor local, no reprograma el gateway.
3. Verifica [API](http://127.0.0.1:8000/api/health), [portal](http://127.0.0.1:5173/) y [Conector facial](http://127.0.0.1:5173/gestion/camaras?vista=facial) → **Volver a comprobar**. Comprueba catálogo y sesión propia. Confirma el receptor con Test Alarm. Un receptor listo solo acredita disponibilidad local.
4. Continúa con la prueba real. Ten abierto el [guion de la presentación](PRESENTACION_CLIENTE_TRENER.md).

## 5. Prueba de aceptación antes de presentar

| Paso | Evidencia necesaria |
|---|---|
| Preparar | Fecha Lima, jornada abierta, horario y tolerancia correctos, siete matrículas vigentes y siete vínculos distintos de consola y perfil. Anota cuántas marcas hay al inicio. |
| Autorizar | Confirma físicamente entrada exclusiva y adultos autorizados. Activa Automático en la esquina superior derecha de Ingreso de hoy antes del primer pase. |
| Primer paso | Una persona vinculada y sin marca cruza sola. Anota hora. Comprueba detección en Protect, disparo de alarma, recepción nueva y perfil nativo inequívoco cotejado con el catálogo. |
| Verificar | PostgreSQL y panel muestran exactamente una marca adicional, origen automático, persona, salón, primera hora y puntualidad correctos. Recarga y contrasta con Asistencia. |
| Repetir | La misma persona vuelve a entrar sola. Confirma una segunda detección real y que se mantiene una sola marca con su hora original. Si no llegó otro evento, la prueba de duplicado queda pendiente. |
| Presentar | Proyecta solo el panel necesario. Pasan los demás vinculados sin marca, uno a la vez. Si empezó en cero y probaste con uno, quedan seis. |

**Sin marca** significa que la ficha ya existe y puede participar. **Sin vínculo** requiere alta, matrícula y asociación verificada del perfil antes del pase. No asignes por nombre. Una escena con varios posibles perfiles queda en revisión. Si se interrumpe la conexión, comprueba el historial antes de repetir. No prometas recuperación de avisos perdidos.

## 6. Al terminar

Desactiva Automático antes de mover la G6. Restaura el destino original de la alarma, detén el receptor identificado del ensayo o apaga la laptop antes de cambiar de red. El comando `pwsh -NoProfile -File .\scripts\stop.ps1` detiene el portal y la API, no el receptor independiente. Conserva las marcas. Apaga ordenadamente el gateway. Al volver, valida el montaje original con [INICIO_TRENER.md](../INICIO_TRENER.md) y otro Test Alarm antes de reactivar. Registra fecha, transporte, versión, cámara, resultado y pendientes sin datos personales ni secretos.

## 7. Repetir la demostración el mismo día

En Ingreso de hoy, deja libre el encuadre hasta que termine el evento anterior. Pulsa **Reiniciar demo** junto a Actualizar jornada y confirma con **Archivar y reiniciar**. Cancela si necesitas conservar las marcas en la vista actual. La acción afecta a toda la jornada de hoy, incluso con filtro de salón. No se ofrece para días cerrados o pasados.

Se archivan en PostgreSQL las marcas manuales y automáticas y las sugerencias de la ronda. Se conservan recepciones originales, historial de Protect, vínculos, matrícula y modo de ingreso. No hay restauración desde el panel. La hora de inicio de la ronda queda visible. No uses esta acción con asistencia escolar oficial.

Verifica que figure Automático si el acceso sigue siendo exclusivo y que todos estén sin marca. Haz un paso nuevo después de cerrar la escena anterior. Los eventos iniciados antes del reinicio se excluyen aunque lleguen con retraso. Cada persona puede registrar una primera marca nueva en cada ronda.

## 8. Resolver avisos

En Revisión → Pendientes pulsa Revisar ingreso. El enlace identifica el aviso concreto. Si hay varios perfiles, el nombre es orientativo. Selecciona una ficha solo si verificaste la identidad, el ingreso y la hora. La confirmación crea una marca manual sin cambiar vínculos. Si la entrada no es verificable o ya se registró por otra vía, usa Cerrar sin registrar, escribe el motivo y confirma. La decisión se conserva en Resueltas. Abrir o cancelar no quita el pendiente.
