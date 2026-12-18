import { useEffect, useState, type FormEvent } from 'react';
import { Field, Help, Panel } from '../../../shared/ui/SchoolUI';

type Status = {
  configured: boolean; paused: boolean; message: string; busy: boolean;
  results: { event: string; groups: number; outcome: string; attempt?: number }[];
};
const endpoint = '/api/integrations/unifi/faces';

export function FaceConnectorPanel() {
  const [state, setState] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setState(data);
      } catch {
        if (!controller.signal.aborted) setState(undefined);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [busy]);

  async function change(account: Record<string, string> | null) {
    if (busy || (!account && !window.confirm('¿Quitar la cuenta local y detener las consultas automáticas?'))) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(account ? endpoint + '/check' : endpoint, {
        method: account ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json', 'X-Trener-Local': '1' },
        body: account ? JSON.stringify(account) : undefined,
      });
      const result = await response.json();
      if (response.ok) setState(result);
      else setError(typeof result.detail === 'string' ? result.detail : 'No se completó la consulta.');
    } catch { setError('No se pudo comprobar la cuenta. Revisa la conexión local.'); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    event.currentTarget.reset();
    void change({ username: String(form.get('username')).trim(), password: String(form.get('password')) });
  }
  const disabled = busy || state?.busy || !state;
  return <Panel title="Perfiles de Protect" description="G6 Turret · Portón principal">
    <p role="status">{busy || state?.busy ? 'Comprobando acceso…' : !state ? 'Sin estado del conector' :
      state.configured ? state.paused ? 'Consulta automática en pausa' : 'Cuenta configurada' : 'Sin cuenta guardada'}</p>
    {error || state?.paused ? <p role="alert" className="form-error">{(error || state?.message)?.includes('MFA')
      ? 'UniFi solicitó un segundo factor. Mantén protegida tu cuenta personal y usa una cuenta exclusiva de acceso local.'
      : error || state?.message}</p> : state?.message && <p>{state.message}</p>}
    {state?.results.map(item => <p key={item.event}>Evento …{item.event.slice(-8)} · Grupos encontrados {item.groups} · {
      item.outcome === 'varias_capturas' ? 'Varias capturas del mismo perfil. Confirma el ingreso.' :
      item.outcome === 'reintentando' ? 'Esperando datos de Protect' :
      item.outcome === 'grupo_catalogado' ? 'Perfil verificado' :
      item.outcome === 'evento_fuera_de_la_respuesta' ? 'Evento ausente en la consulta' : 'Requiere revisión'}
      {item.attempt && ` · Intento ${item.attempt}`}</p>)}
    {state?.configured ? <div className="school-actions">
      <button className="school-button" disabled={disabled} onClick={() => change({})}>Volver a comprobar</button>
      <button className="school-button secondary" disabled={disabled} onClick={() => change(null)}>Quitar cuenta</button>
    </div> : <>
      <Help>En <a className="school-link" href="https://10.51.1.1/admins/" target="_blank" rel="noreferrer">Administradores de UniFi OS</a>,
        elige Add Admin y activa «Restrict to local access only». Dale permiso de lectura en Protect para la G6 y su historial.
        Tras verificar el acceso, Windows guardará la cuenta cifrada en este equipo.</Help>
      <form className="school-form" autoComplete="off" onSubmit={submit}>
        <Field label="Usuario local"><input name="username" required maxLength={512} /></Field>
        <Field label="Contraseña local"><input type="password" name="password" required maxLength={512} /></Field>
        <button className="school-button" disabled={disabled}>Comprobar y guardar</button>
      </form>
    </>}
    <p><a className="school-link" href="/ingreso-hoy">Abrir Ingreso de hoy</a></p>
  </Panel>;
}
