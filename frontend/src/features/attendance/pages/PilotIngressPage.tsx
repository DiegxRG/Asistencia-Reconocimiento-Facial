import { useEffect, useRef, useState, type FormEvent } from 'react';
import './PilotIngressPage.css';
import { Dialog } from '../../../shared/ui/Dialog';
import { Person } from '../../../shared/ui/SchoolPrimitives';
import { Badge, DataTable, Empty, Field, Help, Panel, textValue } from '../../../shared/ui/SchoolUI';
import { closeAlert, resetDemo, changeMode, getPilotDay, linkProfile, savePilotIngress, type PilotDay, type PilotMark, type PilotStudent, type ProtectSuggestion } from '../data/pilotIngressApi';

const limaTime = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', timeStyle: 'medium', hourCycle: 'h23' });
const limaDateTime = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' });
const reviewLabels: Record<NonNullable<ProtectSuggestion['review_reason']>, string> = {
  multiple_groups: 'Varios perfiles en el aviso. Consulta las capturas individuales',
  unverified: 'Coincidencia sin verificar',
  no_link: 'Sin participante vinculado',
  not_enrolled: 'Sin matrícula vigente',
  closed_day: 'Sin jornada habilitada',
};

function classroom(student: PilotStudent) {
  return student.section;
}

function studentLabel(student: PilotStudent) {
  return student.code.replace(/^PILOTO-/, 'Estudiante ');
}

export default function PilotIngressPage() {
  const [room, setRoom] = useState('');
  const [requestedDay, setRequestedDay] = useState(() => {
    const value = new URLSearchParams(window.location.search).get('day') || '';
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
  });
  const scrolled = useRef(false);
  const [reload, setReload] = useState(0);
  const [snapshot, setSnapshot] = useState<PilotDay | null>(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<{ student: PilotStudent; suggestion?: ProtectSuggestion } | null>(null);
  const [detail, setDetail] = useState<PilotMark | null>(null);
  const [closing, setClosing] = useState<ProtectSuggestion | null>(null);
  const [review, setReview] = useState<ProtectSuggestion | null>(null);

  useEffect(() => {
    if (snapshot && !scrolled.current && window.location.hash === '#arrival-review') {
      const id = new URLSearchParams(window.location.search).get('review');
      const item = snapshot.protect_suggestions.find(s => s.id === id);
      const student = snapshot.students.find(s => s.code === item?.student_code);
      document.getElementById('arrival-review')?.scrollIntoView?.();
      if (id) {
        if (!item || item.resolution || student?.mark) setNotice('Este aviso ya no está pendiente.');
        else if (item.retry_attempt) setNotice('Protect sigue verificando la identidad.');
        else if (snapshot.is_open && student) setSelected({ student, suggestion: item });
        else if (snapshot.is_open && item.receipt_id) setReview(item);
        else setClosing(item);
      }
      scrolled.current = true;
    }
  }, [snapshot, scrolled]);

  useEffect(() => {
    if (!snapshot?.is_open || snapshot.school_date !== snapshot.today || selected || review || detail) return;
    const timer = window.setTimeout(() => setReload(n => n + 1), 5000);
    return () => window.clearTimeout(timer);
  }, [snapshot, selected, review, detail]);

  useEffect(() => {
    const controller = new AbortController();
    getPilotDay(requestedDay, controller.signal).then((data) => {
      if (!controller.signal.aborted) { setSnapshot(data); setLoadError(''); }
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError('No se pudo cargar Ingreso de hoy. Comprueba que la API y PostgreSQL estén iniciados.');
    });
    return () => controller.abort();
  }, [requestedDay, reload]);

  function loadDay(day: string) {
    setRoom('');
    setSnapshot(null);
    setLoadError('');
    setNotice('');
    setSelected(null);
    setReview(null);
    setRequestedDay(day);
    setReload((value) => value + 1);
  }

  function saved(student: PilotStudent, mark: PilotMark, created: boolean) {
    setSnapshot((current) => current && ({ ...current, students: current.students.map((item) =>
      item.code === student.code ? { ...item, mark } : item,
    ) }));
    setSelected(null);
    window.dispatchEvent(new Event('trener:review'));
    if (selected?.suggestion?.receipt_id) setReload(n => n + 1);
    setNotice(created ? `Ingreso guardado para ${student.name}.` : `Ya existía un ingreso para ${student.name}. La marca anterior se conserva.`);
  }

  const roster = snapshot?.students ?? [];
  const rooms = [...new Set(roster.map(classroom))].sort();
  const students = roster.filter(s => !room || classroom(s) === room).sort((a, b) =>
    (b.mark?.occurred_at ?? '').localeCompare(a.mark?.occurred_at ?? ''));
  const punctual = students.filter(({ mark }) => mark?.punctuality === 'on_time').length;
  const late = students.filter(({ mark }) => mark?.punctuality === 'late').length;
  const unmarked = students.length - punctual - late;
  const suggestions = snapshot?.protect_suggestions ?? [];
  const latest = suggestions[0];
  const recent = roster.find(s => s.code === latest?.student_code);
  const marked = roster.find(s => s.mark?.id === detail?.id && detail);

  return (
    <Panel title={snapshot?.gate ?? 'Registro de ingresos'} description={snapshot?.is_open ?
      `Entrada ${snapshot.entry_time} · Puntual hasta las ${snapshot.on_time_until} · Lima` : 'Asistencia escolar'}
      actions={snapshot?.mode && snapshot.today === snapshot.school_date && snapshot.is_open &&
        <ModeControl key={String(snapshot.mode.automatic)} day={snapshot.school_date} mode={snapshot.mode} refresh={() => setReload(n => n + 1)} />}
    >
      <div className="school-toolbar">
        {snapshot && <Field label="Fecha de ingreso">
          <input type="date" value={snapshot.school_date} max={snapshot.today} onChange={(event) => {
            if (event.target.value && event.target.value !== snapshot.school_date) loadDay(event.target.value);
          }} />
        </Field>}
        <button type="button" className="school-button secondary" onClick={() => loadDay(requestedDay)}>Actualizar jornada</button>
        {snapshot?.is_open && snapshot.today === snapshot.school_date && snapshot.reset_at !== undefined &&
          <ResetDemo key={snapshot.reset_at ?? 'initial'} day={snapshot} done={() => {
            loadDay(snapshot.school_date);
            setNotice('Nueva ronda iniciada. Esperando nuevos ingresos.');
          }} />}
        {snapshot?.reset_at && <small>Ronda desde las {limaTime.format(new Date(snapshot.reset_at))}</small>}
      </div>
      {snapshot?.is_open && latest && <div className="arrival-latest" aria-live="polite">
        <div><small>Última detección · {limaTime.format(new Date(latest.detected_at))}</small>
          <strong>{recent?.name ?? (latest.resolution ? 'Aviso cerrado' : latest.retry_attempt ? 'Verificando identidad…' : 'Revisión pendiente')}</strong></div>
        {recent && <div><small>Grado y sección</small><strong>{classroom(recent)}</strong></div>}
        <div><small>Ingreso de la jornada</small><strong>{recent?.mark ?
          `${limaTime.format(new Date(recent.mark.occurred_at))} · ${recent.mark.punctuality === 'late' ? 'Tardanza' : 'Puntual'}` :
          latest.resolution ? 'Cerrado sin registro' : latest.retry_attempt ? 'Consultando Protect de nuevo' : 'Sin confirmar'}</strong></div>
        {!latest.resolution && !recent?.mark && <a href="#arrival-review">Ver aviso</a>}
      </div>}
      {notice && <p className="school-help" role="status">{notice}</p>}
      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      {!snapshot && !loadError && <p className="school-help" role="status">Cargando jornada…</p>}
      {snapshot && !snapshot.is_open && <p role="status"><strong>Sin jornada.</strong>{' '}
        {snapshot.exception_reason ?? 'La fecha no está habilitada en el horario semanal.'}
      </p>}
      {snapshot && closing && <CloseAlertDialog day={snapshot.school_date} suggestion={closing}
        cancel={() => setClosing(null)} done={() => {
          setClosing(null);
          setNotice('Aviso cerrado sin registrar asistencia.');
          setReload(n => n + 1);
          window.dispatchEvent(new Event('trener:review'));
        }} />}
      {snapshot?.is_open && <>
        {snapshot.exception_reason && <Help>Horario especial: {snapshot.exception_reason}.</Help>}
        <div className="arrival-heading">
          <div><h3>Asistencia por estudiante</h3>
            <small>Primera marca del día · Hora de Lima</small></div>
          <Field label="Salón"><select value={room} onChange={e => setRoom(e.target.value)}>
            <option value="">Todos los salones</option>
            {rooms.map(value => <option key={value}>{value}</option>)}
          </select></Field>
        </div>
        <div className="arrival-counts">
          <div><strong>{students.length}</strong>Estudiantes</div>
          <div><strong>{punctual}</strong>Puntuales</div>
          <div><strong>{late}</strong>Tardanzas</div>
          <div><strong>{unmarked}</strong>Sin ingreso</div>
        </div>
        {students.length ? <DataTable heads={['Estudiante', 'Grado y sección', 'Hora de ingreso', 'Estado', 'Registro', 'Acciones']}>
          {students.map(student => <tr key={student.code}>
            <td><Person name={student.name} code={studentLabel(student)} /></td>
            <td>{classroom(student)}</td>
            <td><strong>{student.mark ? limaTime.format(new Date(student.mark.occurred_at)) : '—'}</strong></td>
            <td><Badge tone={!student.mark ? 'neutral' : student.mark.punctuality === 'on_time' ? 'green' : 'amber'}>
              {!student.mark ? 'Sin marca' : student.mark.punctuality === 'on_time' ? 'Puntual' : 'Tardanza'}
            </Badge></td>
            <td>{student.mark ? student.mark.origin === 'automatic' ? 'Automático' : 'Manual' : '—'}</td>
            <td>{student.mark ? <button className="school-link" aria-label={`Detalle de ${student.name}`} onClick={() => setDetail(student.mark)}>Detalle</button> :
              <button className="school-link" aria-label={`Registrar ingreso de ${student.name}`} onClick={() => setSelected({ student })}>Registrar ingreso</button>}
            </td>
          </tr>)}
        </DataTable> : <Empty>No hay matrículas vigentes en esta selección.</Empty>}
      </>}
      {snapshot && suggestions.length > 0 && <section id="arrival-review" aria-label="Detecciones de Protect">
        <h3>Detecciones de Protect · Todos los salones</h3>
        <DataTable heads={['Hora de detección', 'Estudiante', 'Estado', 'Acción']}>
          {suggestions.map((suggestion) => {
            const student = snapshot.students.find(({ code }) => code === suggestion.student_code);
            return <tr key={suggestion.id}>
              <td>{limaTime.format(new Date(suggestion.detected_at))}
                {suggestion.source === 'history' && <small> · Historial Protect</small>}</td>
              <td>{student ? <>{student.name} <small>{classroom(student)}</small></> :
                suggestion.label ? <>Protect · {suggestion.label}</> : '—'}</td>
              <td>{suggestion.resolution ? <>Cerrado sin registro · {suggestion.resolution}</> : suggestion.retry_attempt ? 'Verificando identidad…' :
                suggestion.review_reason ? `Revisar: ${reviewLabels[suggestion.review_reason]}` :
                student?.mark ? <><span>Ingreso registrado</span> · {limaTime.format(new Date(student.mark.occurred_at))}</> : 'Pendiente de confirmación'}</td>
              <td>{suggestion.resolution ? 'Resuelto' : student && !student.mark ?
                <button type="button" className="school-link" onClick={() => setSelected({ student, suggestion })}>
                  Revisar ingreso de {student.name}
                </button> : !student && snapshot.is_open && suggestion.receipt_id && !suggestion.retry_attempt ?
                <button type="button" className="school-link" onClick={() => setReview(suggestion)}>
                  {suggestion.review_reason === 'no_link' ? 'Vincular perfil' : 'Identificar participante'}
                </button> : null}
                {!suggestion.resolution && !student?.mark && !suggestion.retry_attempt &&
                  <button type="button" className="school-link" onClick={() => setClosing(suggestion)}>Cerrar sin registrar</button>}
              </td>
            </tr>;
          })}
        </DataTable>
      </section>}
      {snapshot?.is_open && <>
        {review && <ReviewDialog day={snapshot} suggestion={review} dismiss={() => { setClosing(review); setReview(null); }} close={() => setReview(null)}
          choose={student => { setSelected({ student, suggestion: review }); setReview(null); }}
          linked={() => { setReview(null); setNotice('Perfil vinculado. Confirma el ingreso por separado.'); setReload(n => n + 1); }} />}
        {selected && <ManualIngressDialog day={snapshot} {...selected} onClose={() => setSelected(null)} onSaved={saved} />}
      </>}
      {detail && <Dialog titleId="pilot-detail-title" onClose={() => setDetail(null)}>
        <h2 id="pilot-detail-title">Detalle del ingreso</h2>
        {marked && <p>{marked.name} · {classroom(marked)} · {detail.punctuality === 'late' ? 'Tardanza' : 'Puntual'}</p>}
        <dl>
          <dt>Hora de ingreso</dt><dd>{limaDateTime.format(new Date(detail.occurred_at))}</dd>
          <dt>Hora de registro</dt><dd>{limaDateTime.format(new Date(detail.recorded_at))}</dd>
          <dt>Origen</dt><dd>{detail.origin === 'automatic' ? 'Automático · Protect' : 'Manual'}</dd>
          {detail.protect_reviewed && <><dt>Detección</dt><dd>Revisada en Protect</dd></>}
          <dt>Operador</dt><dd>{detail.actor}</dd>
          <dt>Comprobación</dt><dd>{detail.verification}</dd>
        </dl>
      </Dialog>}
    </Panel>
  );
}

function ResetDemo({ day, done }: { day: PilotDay; done: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!busy) { setOpen(false); setError(''); } };
  async function confirm() {
    setBusy(true);
    try {
      await resetDemo(day);
      done();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Actualiza la jornada.');
      setBusy(false);
    }
  }
  return <>
    <button className="school-button secondary" type="button" onClick={() => setOpen(true)}>Reiniciar demo</button>
    {open && <Dialog titleId="reset-title" onClose={close}>
      <h2 id="reset-title">¿Empezar una nueva ronda?</h2>
      <div className="school-form arrival-mode-dialog">
        <p>Se archivarán todas las marcas y detecciones de hoy, incluidos los ingresos manuales.
          Todos volverán a figurar sin marca.</p>
        <p>Se conservan los perfiles y el modo de registro. Espera a que termine el paso anterior antes de reiniciar.</p>
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="school-actions">
          <button type="button" className="school-button secondary" disabled={busy} onClick={close}>Cancelar</button>
          <button type="button" className="school-button" disabled={busy} onClick={confirm}>
            {busy ? 'Reiniciando…' : 'Archivar y reiniciar'}
          </button>
        </div>
      </div>
    </Dialog>}
  </>;
}

function ModeControl({ day, mode, refresh }: {
  day: string; mode: NonNullable<PilotDay['mode']>; refresh: () => void;
}) {
  const preferred = mode.preferred ?? mode.automatic;
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  function close() {
    if (busy) return;
    setOpen(false);
    setError('');
    setVerified(false);
  }
  async function toggle() {
    setBusy(true);
    setError('');
    try {
      await changeMode(!preferred, day, verified);
      setOpen(false);
      setVerified(false);
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Comprueba el modo activo.');
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="arrival-mode" aria-haspopup="dialog" aria-expanded={open}
      aria-label={preferred ? 'Desactivar automático' : 'Activar automático'}
      data-active={mode.automatic} onClick={() => setOpen(true)}>
      <span aria-hidden="true" />{mode.automatic ? 'Automático' : preferred ? 'Automático en pausa' : 'Con confirmación'}
    </button>
    {open && <Dialog titleId="mode-title" onClose={close}>
    <h2 id="mode-title">{preferred ? '¿Desactivar el registro automático?' : 'Activar registro automático'}</h2>
    <div className="school-form arrival-mode-dialog">
    {!mode.ready && !preferred ? <p>Para automatizar los ingresos, <a className="school-link" href="/gestion/camaras?vista=facial">configura el conector facial</a>.</p>
      : preferred ? <p>Deberás confirmar cada nuevo ingreso. Las marcas guardadas se conservarán.</p>
      : <><p>El modo automático registra sin confirmación hasta que lo desactives, incluso después de reiniciar o cambiar de día. Desactívalo si cambia el acceso. La cámara por sí sola no distingue entradas y salidas.</p>
        <label><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />
          Verifiqué que la cámara solo detecta a participantes autorizados después de entrar, sin tránsito de salida.</label></>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="school-actions">
      <button type="button" className="school-button secondary" disabled={busy} onClick={close}>Cancelar</button>
      <button type="button" className="school-button" disabled={busy || (!preferred && (!mode.ready || !verified))} onClick={toggle}>
        {preferred ? 'Desactivar' : 'Activar'}
      </button>
    </div>
    </div>
    </Dialog>}
  </>;
}

function ManualIngressDialog({ day, student, suggestion, onClose, onSaved }: {
  day: PilotDay;
  student: PilotStudent;
  suggestion?: ProtectSuggestion;
  onClose: () => void;
  onSaved: (student: PilotStudent, mark: PilotMark, created: boolean) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const verification = textValue(form, 'verification').trim();
    if (!verification) { setError('Indica cómo verificaste el ingreso.'); return; }
    setError('');
    setPending(true);
    try {
      const result = await savePilotIngress({
        school_date: day.school_date, student_code: student.code,
        arrival_time: textValue(form, 'time'), verification,
        ...(suggestion?.receipt_id && !suggestion.student_code ?
          { receipt_id: suggestion.receipt_id } : { protect_suggestion_id: suggestion?.id }),
      });
      onSaved(student, result.mark, result.created);
    } catch (cause) {
      setError(cause instanceof TypeError ? 'No se confirmó el registro. Consulta la jornada antes de volver a intentarlo.' :
        cause instanceof Error ? cause.message : 'No se confirmó el registro.');
      setPending(false);
    }
  }

  return <Dialog titleId="pilot-manual-title" onClose={() => { if (!pending) onClose(); }}>
    <h2 id="pilot-manual-title">Registrar ingreso verificado</h2>
    <p>{student.name} · {classroom(student)} · {day.school_date}</p>
    {suggestion && <p>Detección de Protect a las {limaTime.format(new Date(suggestion.detected_at))}. Verifica el ingreso e indica su hora.</p>}
    <form className="school-form" onSubmit={register} aria-busy={pending}>
      <Field label="Hora de ingreso (Lima)"><input type="time" name="time" step={1} required disabled={pending}
        defaultValue={suggestion?.receipt_id ? limaTime.format(new Date(suggestion.detected_at)) : undefined} /></Field>
      <Field label="Cómo se verificó"><textarea name="verification" required maxLength={180} disabled={pending} /></Field>
      {suggestion?.receipt_id && <label><input type="checkbox" required /> Confirmé la identidad, la hora y el ingreso efectivo.</label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="school-actions">
        <button type="button" className="school-button secondary" onClick={onClose} disabled={pending}>Cancelar</button>
        <button className="school-button" disabled={pending}>{pending ? 'Guardando…' : 'Guardar ingreso'}</button>
      </div>
    </form>
  </Dialog>;
}

function CloseAlertDialog({ day, suggestion, cancel, done }: {
  day: string; suggestion: ProtectSuggestion; cancel: () => void; done: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Dialog titleId="close-alert" onClose={() => { if (!busy) cancel(); }}>
    <h2 id="close-alert">Cerrar sin registrar asistencia</h2>
    <p>Aviso de las {limaTime.format(new Date(suggestion.detected_at))}. Se conservará en Resueltas.</p>
    <form className="school-form" onSubmit={async event => {
      event.preventDefault();
      const reason = textValue(new FormData(event.currentTarget), 'reason').trim();
      if (busy) return;
      setBusy(true);
      try { await closeAlert(suggestion.id, day, reason); done(); }
      catch (cause) { setBusy(false); setError(cause instanceof Error ? cause.message : 'Actualiza la jornada.'); }
    }}>
      <Field label="Motivo del cierre"><input required name="reason" minLength={3} maxLength={180}
        placeholder="Ej. Ingreso no verificable" /></Field>
      {error && <p role="alert">{error}</p>}
      <div className="school-actions">
        <button type="button" className="school-button secondary" disabled={busy} onClick={cancel}>Cancelar</button>
        <button className="school-button" disabled={busy}>Confirmar cierre</button>
      </div>
    </form>
  </Dialog>;
}

function ReviewDialog({ day, suggestion, close, choose, linked, dismiss }: {
  dismiss: () => void;
  day: PilotDay; suggestion: ProtectSuggestion; close: () => void; choose: (student: PilotStudent) => void; linked: () => void;
}) {
  const permanent = suggestion.review_reason === 'no_link';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get('student');
    const student = day.students.find(s => s.code === code);
    if (!student || busy) return;
    if (!permanent) return choose(student);
    setBusy(true);
    try {
      await linkProfile(suggestion.id, student.code, day.school_date);
      linked();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Revisa el perfil.');
      setBusy(false);
    }
  }
  return <Dialog titleId="review-title" onClose={() => { if (!busy) close(); }}>
    <h2 id="review-title">{permanent ? 'Vincular perfil facial' : 'Identificar participante'}</h2>
    <p>Protect · {suggestion.label || 'Sin nombre'} · {limaTime.format(new Date(suggestion.detected_at))}</p>
    {suggestion.review_reason === 'multiple_groups' && <p>Se detectaron varios perfiles. Selecciona a una persona solo si verificaste su ingreso.</p>}
    <Help>{permanent ? 'Este perfil se usará para sugerir a la persona en próximos avisos.' :
      'El nombre es orientativo. Comprueba quién ingresó. Esta selección solo se aplica a este aviso.'}</Help>
    <form className="school-form" onSubmit={submit}>
      <Field label="Participante"><select required name="student" defaultValue="">
        <option value="">Selecciona una ficha</option>
        {day.students.map(s => <option value={s.code} key={s.code} disabled={!permanent && !!s.mark}>
          {s.name} · {studentLabel(s)} · {classroom(s)}{s.mark ? ' · Ya ingresó' : ''}
        </option>)}
      </select></Field>
      {permanent && <label><input required type="checkbox" /> Verifiqué que el perfil corresponde a esta persona.</label>}
      {error && <p role="alert">{error}</p>}
      <div className="school-actions">
        <button type="button" className="school-button secondary" disabled={busy} onClick={close}>Cancelar</button>
        <button type="button" className="school-link" disabled={busy} onClick={dismiss}>Cerrar sin registrar</button>
        <button className="school-button" disabled={busy}>{permanent ? 'Guardar vínculo' : 'Revisar ingreso'}</button>
      </div>
    </form>
  </Dialog>;
}
