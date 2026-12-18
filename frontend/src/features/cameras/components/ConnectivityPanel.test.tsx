import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConnectivityPanel } from './ConnectivityPanel';
import type { ConnectivityOverview } from '../data/connectivityApi';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function overview(): ConnectivityOverview {
  const time = new Date().toISOString();
  return {
    server_time: time,
    configuration: {
      configured: true,
      error: null,
      console_url: 'https://192.0.2.1',
      verify_tls: false,
    },
    connection: {
      state: 'connected',
      last_attempt_at: time,
      last_success_at: time,
      outcome: 'ok',
      duration_ms: 35,
      protect_version: '7.3.70',
      fresh_for_seconds: 90,
      probe_busy: false,
      retry_after_seconds: 0,
    },
    camera_snapshot_at: time,
    cameras: [
      {
        id: 'real-source-fixture',
        name: 'Acceso principal',
        model: 'UVC G6 Turret',
        state: 'CONNECTED',
        guid: 'guid-fixture',
        mac: '00:00:00:00:00:01',
        video_mode: 'default',
        hdr: 'auto',
        microphone_enabled: false,
        mic_volume: 50,
        supported_detections: ['person', 'face'],
        configured_detections: ['person', 'face'],
        supported_detections_known: true,
        configured_detections_known: true,
        supported_audio: [],
        configured_audio: [],
        supported_video_modes: ['default', 'sport'],
        has_microphone: true,
        has_speaker: null,
        has_led_status: true,
        has_hdr: true,
        full_hd_snapshot: true,
        has_package_camera: false,
        osd: {
          name_enabled: true,
          date_enabled: true,
          logo_enabled: false,
          debug_enabled: null,
          overlay_location: 'topLeft',
        },
        led: { enabled: true, welcome_led: null, flood_led: null },
      },
    ],
    webhooks: {
      total_received: 4,
      last_received_at: time,
      receipts: [
        {
          id: 'receipt-fixture',
          received_at: time,
          peer: '192.0.2.2',
          bytes: 327,
          kind: 'webhook',
          alarm_name: 'Alarma de prueba',
        },
      ],
    },
  };
}
function respond(data: ConnectivityOverview) {
  return { ok: true, json: async () => data };
}
describe('conectividad real', () => {
  it('presenta inventario y recepciones del backend sin cargar cámaras ficticias', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(overview())));
    render(<ConnectivityPanel />);
    expect(await screen.findByRole('heading', { name: 'Acceso principal' })).toBeTruthy();
    expect(screen.getByText('7.3.70')).toBeTruthy();
    expect(screen.getByText('192.0.2.2')).toBeTruthy();
    expect(screen.getByText('Disparador webhook')).toBeTruthy();
    expect(screen.getByText('Omitida para el piloto')).toBeTruthy();
    expect(screen.queryByText(/DEMO-ENTRADA/)).toBeNull();
    await userEvent.click(screen.getByText('Detalles del equipo'));
    expect(screen.getByText('real-source-fixture')).toBeTruthy();
    const fact = (term: string) => screen.getByText(term).nextElementSibling?.textContent;
    expect(fact('ID de modelo')).toBe('guid-fixture');
    expect(fact('Modos de video soportados')).toBe('default, sport');
    expect(fact('HDR soportado')).toBe('Sí');
    expect(fact('Cámara de paquete')).toBe('No');
    expect(fact('Volumen del micrófono')).toBe('50 %');
    expect(fact('Indicador LED')).toBe('Sí');
    expect(fact('Superposición OSD')).toBe('Nombre, Fecha');
    expect(fact('Configuración LED')).toBe('Encendido');
  });
  it('no muestra un estado conectado actual si el inventario es antiguo', async () => {
    const data = overview();
    data.connection.state = 'stale';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(data)));
    render(<ConnectivityPanel />);
    await screen.findByText('Sin comprobación reciente');
    expect(screen.getByText('Último estado conocido').className).toContain('neutral');
    expect(screen.getByText('—')).toBeTruthy();
  });
  it('conserva datos como historial si falla una actualización del servidor', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(respond(overview()))
      .mockRejectedValue(new Error('Servidor no disponible'));
    vi.stubGlobal('fetch', fetcher);
    render(<ConnectivityPanel />);
    await screen.findByText('Comprobación reciente');
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar panel' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Estado sin actualizar')).toBeTruthy();
    expect(screen.getByText('Último estado conocido').className).toContain('neutral');
    expect(screen.getByRole('heading', { name: 'Acceso principal' })).toBeTruthy();
  });
  it('comprobar Protect usa POST y no envía claves desde el navegador', async () => {
    const fetcher = vi.fn().mockResolvedValue(respond(overview()));
    vi.stubGlobal('fetch', fetcher);
    render(<ConnectivityPanel />);
    await screen.findByText('Comprobación reciente');
    await userEvent.click(screen.getByRole('button', { name: 'Comprobar Protect' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    const [url, options] = fetcher.mock.calls[1];
    expect(url).toBe('/api/integrations/unifi/check');
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({ Accept: 'application/json' });
    expect(options.body).toBeUndefined();
  });
  it('muestra recepciones aunque la consulta a Protect todavía no esté configurada', async () => {
    const data = overview();
    data.configuration = {
      configured: false,
      error: 'not_configured',
      console_url: null,
      verify_tls: null,
    };
    data.connection.state = 'not_configured';
    data.cameras = [];
    data.connection.protect_version = null;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(data)));
    render(<ConnectivityPanel />);
    await screen.findByText('Sin configurar', { selector: '.school-badge' });
    expect(
      (screen.getByRole('button', { name: 'Comprobar Protect' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText('Alarma de prueba')).toBeTruthy();
  });
  it('distingue campos no informados de detecciones no soportadas', async () => {
    const data = overview();
    data.cameras[0].supported_detections_known = false;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(data)));
    render(<ConnectivityPanel />);
    await screen.findByRole('heading', { name: 'Acceso principal' });
    const term = screen.getByText('Rostros: compatible');
    expect(term.nextElementSibling?.textContent).toBe('No informado');
    expect(screen.getByText('Rostros: configurado').nextElementSibling?.textContent).toBe('Sí');
  });
  it('presenta el motivo de fallo sin convertir el último equipo conocido en conexión actual', async () => {
    const data = overview();
    data.connection.state = 'failed';
    data.connection.outcome = 'unauthorized';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(data)));
    render(<ConnectivityPanel />);
    await screen.findByText('Comprobación fallida');
    expect(screen.getByText('Protect rechazó la clave de integración.')).toBeTruthy();
    expect(screen.getByText('Último estado conocido')).toBeTruthy();
  });
  it('aborta la consulta al salir de la vista', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url, options) => {
        signal = options.signal;
        return new Promise(() => {});
      }),
    );
    const { unmount } = render(<ConnectivityPanel />);
    await waitFor(() => expect(signal).toBeTruthy());
    unmount();
    expect(signal!.aborted).toBe(true);
  });
});
