import {
  Activity,
  Camera,
  Clock3,
  Database,
  Link2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Badge, DataTable, Empty, Panel } from '../../../shared/ui/SchoolUI';
import { Metric } from '../../../shared/ui/SchoolPrimitives';
import { useConnectivity } from '../hooks/useConnectivity';
import type { RealCamera } from '../data/connectivityApi';

const names: Record<string, string> = {
  person: 'Personas',
  vehicle: 'Vehículos',
  animal: 'Animales',
  face: 'Rostros',
  licensePlate: 'Matrículas vehiculares',
  package: 'Paquetes',
};
const states: Record<string, string> = {
  CONNECTED: 'Conectada',
  CONNECTING: 'Conectando',
  DISCONNECTED: 'Desconectada',
  UNKNOWN: 'No informado',
};
const errors: Record<string, string> = {
  unauthorized: 'Protect rechazó la clave de integración.',
  forbidden: 'Protect rechazó el acceso a la integración.',
  not_found:
    'La dirección respondió sin ofrecer la ruta de Protect. Comprueba la consola y la conexión de red.',
  timeout: 'La consulta a Protect agotó el tiempo de espera.',
  tls_error: 'No se pudo validar el certificado de la consola.',
  unreachable: 'No fue posible alcanzar Protect. Comprueba la red o Teleport.',
  invalid_response: 'Protect no devolvió el formato esperado.',
  http_error: 'Protect devolvió un error HTTP.',
};
const connectionLabels: Record<string, string> = {
  not_configured: 'Sin configurar',
  never_checked: 'Sin comprobar',
  connected: 'Comprobación reciente',
  stale: 'Sin comprobación reciente',
  failed: 'Comprobación fallida',
};
export const formatConnectionDate = (value: string | null) =>
  value && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat('es-PE', {
        dateStyle: 'short',
        timeStyle: 'medium',
        timeZone: 'America/Lima',
      }).format(new Date(value))
    : 'Sin registro';
const yesNo = (value: boolean | null) => (value === null ? 'No informado' : value ? 'Sí' : 'No');
const listText = (values: string[], empty: string) =>
  values.length ? values.join(', ') : empty;
const enabledText = (values: Array<[string, boolean | null]>, empty: string) => {
  if (values.every(([, value]) => value === null)) return 'No informado';
  const enabled = values.filter(([, value]) => value).map(([label]) => label);
  return enabled.length ? enabled.join(', ') : empty;
};
const osdText = (osd: RealCamera['osd']) =>
  osd
    ? enabledText(
        [
          ['Nombre', osd.name_enabled],
          ['Fecha', osd.date_enabled],
          ['Logo', osd.logo_enabled],
          ['Debug', osd.debug_enabled],
        ],
        'Ninguna superposición',
      )
    : 'No informado';
const ledText = (led: RealCamera['led']) =>
  led
    ? enabledText(
        [
          ['Encendido', led.enabled],
          ['Welcome', led.welcome_led],
          ['Flood', led.flood_led],
        ],
        'Ninguna activada',
      )
    : 'No informado';

function CameraConnection({
  camera,
  fresh,
  checkedAt,
}: {
  camera: RealCamera;
  fresh: boolean;
  checkedAt: string | null;
}) {
  const supportedFace = camera.supported_detections_known
      ? camera.supported_detections.includes('face')
      : null,
    configuredFace = camera.configured_detections_known
      ? camera.configured_detections.includes('face')
      : null;
  return (
    <article className="real-camera-card">
      <div className="real-camera-art">
        <div className="real-camera-art-label">
          <Camera size={15} aria-hidden="true" />
          Equipo de Protect
        </div>
        <span className="real-camera-device">
          <Camera size={64} strokeWidth={1.3} aria-hidden="true" />
        </span>
        <Badge tone={fresh && camera.state === 'CONNECTED' ? 'green' : 'neutral'}>
          {fresh ? states[camera.state] : 'Último estado conocido'}
        </Badge>
      </div>
      <div className="real-camera-content">
        <h3>{camera.name || 'Cámara sin nombre'}</h3>
        <p className="real-camera-model">{camera.model || 'Modelo no informado'}</p>
        <div className="real-camera-check">
          <Clock3 size={14} aria-hidden="true" />
          {formatConnectionDate(checkedAt)} · Lima
        </div>
        <dl className="real-camera-facts">
          <div>
            <dt>Estado reportado</dt>
            <dd>{states[camera.state]}</dd>
          </div>
          <div>
            <dt>Rostros: compatible</dt>
            <dd>{yesNo(supportedFace)}</dd>
          </div>
          <div>
            <dt>Rostros: configurado</dt>
            <dd>{yesNo(configuredFace)}</dd>
          </div>
        </dl>
        <div className="real-camera-detections" aria-label="Detecciones configuradas">
          {camera.configured_detections.map((type) => (
            <span key={type}>{names[type] || type}</span>
          ))}
        </div>
        <details className="real-camera-details">
          <summary>Detalles del equipo</summary>
          <dl className="institution-fields">
            <div>
              <dt>Identificador Protect</dt>
              <dd className="break-identifier">{camera.id}</dd>
            </div>
            <div>
              <dt>ID de modelo</dt>
              <dd className="break-identifier">{camera.guid || 'No informado'}</dd>
            </div>
            <div>
              <dt>MAC</dt>
              <dd>{camera.mac || 'No informada'}</dd>
            </div>
            <div>
              <dt>Detecciones soportadas</dt>
              <dd>
                {camera.supported_detections.map((type) => names[type] || type).join(', ') ||
                  'No informadas'}
              </dd>
            </div>
            <div>
              <dt>Modo de video / HDR</dt>
              <dd>
                {camera.video_mode || 'No informado'} / {camera.hdr || 'No informado'}
              </dd>
            </div>
            <div>
              <dt>Modos de video soportados</dt>
              <dd>{listText(camera.supported_video_modes, 'No informados')}</dd>
            </div>
            <div>
              <dt>HDR soportado</dt>
              <dd>{yesNo(camera.has_hdr)}</dd>
            </div>
            <div>
              <dt>Cámara de paquete</dt>
              <dd>{yesNo(camera.has_package_camera)}</dd>
            </div>
            <div>
              <dt>Micrófono disponible</dt>
              <dd>{yesNo(camera.has_microphone)}</dd>
            </div>
            <div>
              <dt>Micrófono habilitado</dt>
              <dd>{yesNo(camera.microphone_enabled)}</dd>
            </div>
            <div>
              <dt>Volumen del micrófono</dt>
              <dd>{camera.mic_volume === null ? 'No informado' : `${camera.mic_volume} %`}</dd>
            </div>
            <div>
              <dt>Altavoz</dt>
              <dd>{yesNo(camera.has_speaker)}</dd>
            </div>
            <div>
              <dt>Indicador LED</dt>
              <dd>{yesNo(camera.has_led_status)}</dd>
            </div>
            <div>
              <dt>Detecciones de audio soportadas</dt>
              <dd>{listText(camera.supported_audio, 'Sin tipos informados')}</dd>
            </div>
            <div>
              <dt>Audio configurado</dt>
              <dd>{listText(camera.configured_audio, 'Sin tipos informados')}</dd>
            </div>
            <div>
              <dt>Superposición OSD</dt>
              <dd>{osdText(camera.osd)}</dd>
            </div>
            <div>
              <dt>Configuración LED</dt>
              <dd>{ledText(camera.led)}</dd>
            </div>
            <div>
              <dt>Captura Full HD</dt>
              <dd>{yesNo(camera.full_hd_snapshot)}</dd>
            </div>
          </dl>
        </details>
      </div>
    </article>
  );
}

export function ConnectivityPanel() {
  const { data, error, pending, reload, check } = useConnectivity();
  const fresh = Boolean(data && data.connection.state === 'connected' && !error);
  const label = error
    ? 'Estado sin actualizar'
    : data
      ? connectionLabels[data.connection.state]
      : 'Consultando estado';
  const connected = fresh
    ? data!.cameras.filter((camera) => camera.state === 'CONNECTED').length
    : null;
  return (
    <div className="connectivity-view">
      <section className="connectivity-hero" aria-label="Estado de integración UniFi">
        <div>
          <span className="connectivity-eyebrow">
            <Link2 size={14} aria-hidden="true" />
            UNIFI PROTECT
          </span>
          <h2>Conectividad y equipos</h2>
          <p>Estado de la consola, cámaras y recepciones del sistema.</p>
        </div>
        <div className="connectivity-hero-actions">
          <Badge
            tone={
              fresh ? 'green' : data?.connection.state === 'failed' || error ? 'red' : 'neutral'
            }
          >
            {label}
          </Badge>
          <div className="school-actions">
            <button
              className="school-button secondary"
              disabled={Boolean(pending)}
              onClick={() => void reload()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Actualizar panel
            </button>
            <button
              className="school-button"
              disabled={Boolean(pending) || !data?.configuration.configured}
              onClick={() => void check()}
            >
              <Wifi size={15} aria-hidden="true" />
              {pending === 'check' ? 'Comprobando…' : 'Comprobar Protect'}
            </button>
          </div>
        </div>
      </section>
      {error && (
        <div className="connectivity-error" role="alert">
          <WifiOff size={18} aria-hidden="true" />
          <span>
            {error} {data ? 'Se conserva la información anterior como historial.' : ''}
          </span>
        </div>
      )}
      {data && (
        <>
          <div className="insight-grid connectivity-metrics">
            <Metric
              label="Protect"
              value={data.connection.protect_version || '—'}
              detail={data.configuration.console_url || 'Consola sin configurar'}
              Icon={ShieldCheck}
              tone="green"
            />
            <Metric
              label="Cámaras conectadas"
              value={connected === null ? '—' : connected}
              detail={
                fresh
                  ? `De ${data.cameras.length} equipos consultados`
                  : 'Requiere una comprobación reciente'
              }
              Icon={Camera}
              tone="blue"
            />
            <Metric
              label="Recepciones guardadas"
              value={data.webhooks.total_received}
              detail="Mensajes conservados en PostgreSQL"
              Icon={Database}
              tone="amber"
            />
          </div>
          <Panel
            title="Estado de la conexión"
            actions={
              <span className="connectivity-auto-update">Recepciones: actualización cada 30 s</span>
            }
          >
            <dl className="connectivity-fields">
              <div>
                <dt>Último intento</dt>
                <dd>{formatConnectionDate(data.connection.last_attempt_at)}</dd>
              </div>
              <div>
                <dt>Última consulta correcta</dt>
                <dd>{formatConnectionDate(data.connection.last_success_at)}</dd>
              </div>
              <div>
                <dt>Tiempo de consulta API</dt>
                <dd>
                  {data.connection.duration_ms === null
                    ? 'Sin registro'
                    : `${data.connection.duration_ms} ms`}
                </dd>
              </div>
              <div>
                <dt>Último mensaje recibido</dt>
                <dd>{formatConnectionDate(data.webhooks.last_received_at)}</dd>
              </div>
              <div>
                <dt>Verificación TLS</dt>
                <dd>
                  {data.configuration.verify_tls === null
                    ? 'Sin configurar'
                    : data.configuration.verify_tls
                      ? 'Activada'
                      : 'Omitida para el piloto'}
                </dd>
              </div>
              <div>
                <dt>Almacenamiento / reconocimiento</dt>
                <dd>Sin validación de funcionamiento facial</dd>
              </div>
            </dl>
            {data.configuration.error && (
              <p className="connectivity-note">
                {data.configuration.error === 'invalid_configuration'
                  ? 'La configuración de la conexión requiere revisión del administrador.'
                  : 'El administrador debe completar la conexión de Protect en el servidor.'}
              </p>
            )}
            {data.connection.outcome && data.connection.outcome !== 'ok' && (
              <p className="connectivity-note failure" role="status">
                {errors[data.connection.outcome] || 'La última comprobación no se completó.'}
              </p>
            )}
            {data.connection.state === 'stale' && (
              <p className="connectivity-note">
                Los estados de cámara corresponden a la última consulta guardada. Usa Comprobar
                Protect para verificarlos de nuevo.
              </p>
            )}
          </Panel>
          <Panel title="Cámaras detectadas en Protect">
            <div className="real-camera-grid">
              {data.cameras.map((camera) => (
                <CameraConnection
                  key={camera.id}
                  camera={camera}
                  fresh={fresh}
                  checkedAt={data.camera_snapshot_at}
                />
              ))}
            </div>
            {!data.cameras.length && (
              <Empty>
                {data.connection.last_success_at
                  ? 'Protect no devolvió cámaras en la última consulta correcta.'
                  : 'Las cámaras aparecerán después de comprobar la conexión con Protect.'}
              </Empty>
            )}
          </Panel>
          <Panel
            title="Recepciones del webhook"
            description="Hora de recepción en Lima. Un aviso de integración no equivale a una asistencia."
          >
            <DataTable
              heads={['Recibido', 'Tipo', 'Origen HTTP', 'Alarma', 'Tamaño', 'Identificador']}
            >
              {data.webhooks.receipts.map((receipt) => (
                <tr key={receipt.id}>
                  <td>{formatConnectionDate(receipt.received_at)}</td>
                  <td>
                    <Badge tone={receipt.kind === 'local_test' ? 'neutral' : 'green'}>
                      {receipt.kind === 'local_test'
                        ? 'Prueba local'
                        : receipt.kind === 'webhook'
                          ? 'Disparador webhook'
                          : 'Sin clasificar'}
                    </Badge>
                  </td>
                  <td>{receipt.peer || 'No informado'}</td>
                  <td>{receipt.alarm_name || 'No informada'}</td>
                  <td>{receipt.bytes} B</td>
                  <td>
                    <code className="break-identifier">{receipt.id}</code>
                  </td>
                </tr>
              ))}
            </DataTable>
            {!data.webhooks.receipts.length && (
              <Empty>Todavía no se han guardado mensajes en el receptor.</Empty>
            )}
          </Panel>
          <div className="connectivity-footnote">
            <Activity size={15} aria-hidden="true" />
            <span>
              Los estados de cámara proceden de la última consulta a Protect.{' '}
              <ScanFace size={14} aria-hidden="true" /> Compatible o configurado no significa
              reconocimiento facial verificado.
            </span>
          </div>
        </>
      )}
      {!data && !error && (
        <p role="status" className="connectivity-loading">
          Consultando el estado del servidor…
        </p>
      )}
    </div>
  );
}
