export type RealCamera = {
  id: string;
  name: string | null;
  model: string | null;
  state: 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED' | 'UNKNOWN';
  guid: string | null;
  mac: string | null;
  video_mode: string | null;
  hdr: string | null;
  microphone_enabled: boolean | null;
  mic_volume: number | null;
  supported_detections: string[];
  configured_detections: string[];
  supported_audio: string[];
  configured_audio: string[];
  supported_video_modes: string[];
  supported_detections_known: boolean;
  configured_detections_known: boolean;
  has_microphone: boolean | null;
  has_speaker: boolean | null;
  has_led_status: boolean | null;
  has_hdr: boolean | null;
  full_hd_snapshot: boolean | null;
  has_package_camera: boolean | null;
  osd: {
    name_enabled: boolean | null;
    date_enabled: boolean | null;
    logo_enabled: boolean | null;
    debug_enabled: boolean | null;
    overlay_location: string | null;
  } | null;
  led: { enabled: boolean | null; welcome_led: boolean | null; flood_led: boolean | null } | null;
};
export type RealReceipt = {
  id: string;
  received_at: string;
  peer: string | null;
  bytes: number;
  kind: 'local_test' | 'webhook' | 'unclassified';
  alarm_name: string | null;
};
export type ConnectivityOverview = {
  server_time: string;
  configuration: {
    configured: boolean;
    error: string | null;
    console_url: string | null;
    verify_tls: boolean | null;
  };
  connection: {
    state: 'not_configured' | 'never_checked' | 'connected' | 'stale' | 'failed';
    last_attempt_at: string | null;
    last_success_at: string | null;
    outcome: string | null;
    duration_ms: number | null;
    protect_version: string | null;
    fresh_for_seconds: number;
    probe_busy: boolean;
    retry_after_seconds: number;
  };
  camera_snapshot_at: string | null;
  cameras: RealCamera[];
  webhooks: { total_received: number; last_received_at: string | null; receipts: RealReceipt[] };
};

export async function fetchConnectivity(
  check: boolean,
  signal: AbortSignal,
): Promise<ConnectivityOverview> {
  const response = await fetch(`/api/integrations/unifi/${check ? 'check' : 'status'}`, {
    method: check ? 'POST' : 'GET',
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? 'La conexión con Protect todavía no está configurada en el servidor.'
        : `El servicio de conectividad no respondió correctamente (HTTP ${response.status}).`,
    );
  const data = await response.json();
  if (
    !data ||
    !data.configuration ||
    !data.connection ||
    !Array.isArray(data.cameras) ||
    !Array.isArray(data.webhooks?.receipts)
  )
    throw new Error('El servicio devolvió un estado de conectividad incompleto.');
  return data;
}
