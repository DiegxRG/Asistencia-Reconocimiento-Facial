import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Dialog } from '../../../shared/ui/Dialog';
import { Badge, DataTable, Empty, Field, Help, Panel, textValue } from '../../../shared/ui/SchoolUI';
import './PilotSchedulePage.css';

const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const url = '/api/pilot/schedule';
type Weekly = { valid_from: string | null; entry_time: string; tolerance_minutes: number; weekdays: number[] };
type Exception = { school_date: string; kind: 'closed' | 'special'; reason: string; entry_time: string | null; tolerance_minutes: number | null };
type Rules = { today: string; current_schedule: Weekly; schedules: Weekly[]; exceptions: Exception[] };

async function scheduleRequest(path = '', init: RequestInit = {}) {
  const response = await fetch(`${url}${path}`, init);
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'No se pudo aplicar la configuración. Revisa los datos.');
  }
  return data;
}

export default function PilotSchedulePage() {
  const [rules, setRules] = useState<Rules | null>(null);
  const [version, setVersion] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [special, setSpecial] = useState(false);
  const [removal, setRemoval] = useState<Exception | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    scheduleRequest('', { signal: controller.signal }).then((data: Rules) => {
      if (!controller.signal.aborted) setRules(data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [version]);

  function refresh() {
    setLoadError(false);
    setRules(null);
    setVersion((value) => value + 1);
  }

  async function save(path: string, payload: object | null, message: string) {
    if (busy) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await scheduleRequest(path, payload === null ? { method: 'DELETE' } : {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      setNotice(message);
      refresh();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar la configuración.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function weeklySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const days = data.getAll('weekdays').map(Number);
    if (!days.length) {
      setNotice('');
      setError('Selecciona al menos un día de la semana.');
      return;
    }
    void save('/weekly', {
      valid_from: textValue(data, 'from'), entry_time: textValue(data, 'entry'),
      tolerance_minutes: Number(textValue(data, 'tolerance')), weekdays: days,
    }, 'Horario semanal guardado.');
  }

  function exceptionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save(`/exceptions/${encodeURIComponent(textValue(data, 'day'))}`, {
      kind: special ? 'special' : 'closed', reason: textValue(data, 'reason'),
      ...(special ? { entry_time: textValue(data, 'entry'), tolerance_minutes: Number(textValue(data, 'tolerance')) } : {}),
    }, 'Excepción de calendario guardada.');
  }

  return <>
    <div className="pilot-schedule-status">
      <Link to="/ingreso-hoy" className="school-link">Ver Ingreso de hoy</Link>
      {notice && <p role="status">{notice}</p>}
      {error && !removal && <p role="alert" className="form-error">{error}</p>}
      {loadError && <div role="alert" className="form-error">
        No se pudo cargar la configuración. <button type="button" className="school-link" onClick={refresh}>Reintentar</button>
      </div>}
      {!rules && !loadError && <p role="status">Cargando configuración…</p>}
    </div>
    {rules && <>
      <div className="pilot-schedule-grid">
        <Panel title="Horario semanal" description="Se aplica desde la fecha elegida.">
          <form className="school-form pilot-schedule-form" onSubmit={weeklySubmit}>
            <Field label="Vigente desde"><input name="from" type="date" min={rules.today} defaultValue={rules.today} required disabled={busy} /></Field>
            <div className="school-form-grid">
              <Field label="Hora oficial de ingreso"><input name="entry" type="time" defaultValue={rules.current_schedule.entry_time} required disabled={busy} /></Field>
              <Field label="Tolerancia semanal (minutos)"><input name="tolerance" type="number" min={0} max={180} required defaultValue={rules.current_schedule.tolerance_minutes} disabled={busy} /></Field>
            </div>
            <fieldset className="pilot-schedule-weekdays" disabled={busy}>
              <legend>Días de jornada</legend>
              {weekdays.map((label, day) => <label className="school-check" key={label}>
                <input name="weekdays" type="checkbox" value={day} defaultChecked={rules.current_schedule.weekdays.includes(day)} /> {label}
              </label>)}
            </fieldset>
            <div className="school-actions"><button className="school-button" disabled={busy}>Guardar horario</button></div>
          </form>
        </Panel>
        <Panel title="Excepción por fecha" description="Cierre por feriado, suspensión u horario especial.">
          <form className="school-form pilot-schedule-form" onSubmit={exceptionSubmit}>
            <Field label="Fecha de excepción"><input name="day" type="date" min={rules.today} defaultValue={rules.today} required disabled={busy} /></Field>
            <Field label="Tipo de excepción"><select value={special ? 'special' : 'closed'} onChange={(event) => setSpecial(event.target.value === 'special')} disabled={busy}>
              <option value="closed">Sin jornada</option><option value="special">Horario especial</option>
            </select></Field>
            {special && <div className="school-form-grid">
              <Field label="Hora de ingreso especial"><input name="entry" type="time" required disabled={busy} defaultValue={rules.current_schedule.entry_time} /></Field>
              <Field label="Tolerancia especial (minutos)"><input name="tolerance" type="number" min={0} max={180} required disabled={busy} defaultValue={rules.current_schedule.tolerance_minutes} /></Field>
            </div>}
            <Field label="Motivo"><input name="reason" required maxLength={120} disabled={busy} /></Field>
            <div className="school-actions"><button className="school-button" disabled={busy}>Guardar excepción</button></div>
          </form>
        </Panel>
      </div>
      <Panel title="Horarios programados">
        {rules.schedules.length ? <DataTable heads={['Desde', 'Ingreso', 'Tolerancia', 'Días']}>
          {rules.schedules.map((row) => <tr key={row.valid_from}>
            <td>{row.valid_from}</td><td>{row.entry_time}</td><td>{row.tolerance_minutes} min</td>
            <td>{row.weekdays.map((day) => weekdays[day]).join(', ')}</td>
          </tr>)}
        </DataTable> : <Empty>No hay horarios programados.</Empty>}
      </Panel>
      <Panel title="Calendario de excepciones">
        {rules.exceptions.length ? <DataTable heads={['Fecha', 'Jornada', 'Motivo', 'Acciones']}>
          {rules.exceptions.map((item) => <tr key={item.school_date}>
            <td>{item.school_date}</td><td><Badge tone={item.kind === 'closed' ? 'neutral' : 'amber'}>
              {item.kind === 'closed' ? 'Sin jornada' : `${item.entry_time} · ${item.tolerance_minutes} min`}
            </Badge></td><td>{item.reason}</td>
            <td>{item.school_date >= rules.today && <button type="button" className="school-link danger" disabled={busy}
              onClick={() => { setError(''); setRemoval(item); }}>Quitar excepción</button>}</td>
          </tr>)}
        </DataTable> : <Empty>No hay excepciones configuradas.</Empty>}
        <Help>Una excepción tiene prioridad sobre el horario semanal.</Help>
      </Panel>
    </>}
    {removal && <Dialog titleId="pilot-remove-exception-title" onClose={() => {
      if (!busy) { setError(''); setRemoval(null); }
    }}>
      <h2 id="pilot-remove-exception-title">¿Quitar esta excepción?</h2>
      <p><strong>{removal.school_date}</strong> · {removal.reason}</p>
      <Help>Esta fecha volverá a usar el horario semanal.</Help>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="school-actions">
        <button type="button" className="school-button secondary" disabled={busy}
          onClick={() => { setError(''); setRemoval(null); }}>Cancelar</button>
        <button type="button" className="school-button" disabled={busy} onClick={async () => {
          if (await save(`/exceptions/${removal.school_date}`, null, 'Excepción retirada.')) setRemoval(null);
        }}>{busy ? 'Quitando…' : 'Confirmar retiro'}</button>
      </div>
    </Dialog>}
  </>;
}
