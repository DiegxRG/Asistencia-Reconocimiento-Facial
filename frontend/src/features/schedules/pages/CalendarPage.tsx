import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { sectionLabel, audit } from '../../../shared/school/types';
import { setCalendar } from '../domain/scheduling';
import { Field, FormDialog, Empty, Badge, textValue as v } from '../../../shared/ui/SchoolUI';
import { SectionPicker } from '../components/SectionPicker';

export default function CalendarPage() {
  const { data, yearId, day, setDay, run } = useSchool();
  const year = data.years.find((y) => y.id === yearId)!;
  const [open, setOpen] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [type, setType] = useState('closed'),
    [removeId, setRemoveId] = useState('');
  const pickedDate = day.startsWith(year.name) ? day : `${year.name}-01-01`;
  const month = Number(pickedDate.slice(5, 7)) - 1;
  const setMonth = (value: number) =>
    setDay(`${year.name}-${String(value + 1).padStart(2, '0')}-01`);
  const first = new Date(Date.UTC(Number(year.name), month, 1, 12)),
    offset = (first.getUTCDay() + 6) % 7,
    daysInMonth = new Date(Date.UTC(Number(year.name), month + 1, 0)).getUTCDate();
  const monthTitle = new Intl.DateTimeFormat('es-PE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(first);
  const rooms = data.sections.filter((s) => s.yearId === yearId),
    entries = data.calendar.filter((c) => rooms.some((s) => s.id === c.sectionId));
  const onDate = entries.filter((entry) => entry.date === pickedDate);
  const launch = () => {
    setSelected([]);
    setType('closed');
    setOpen(true);
  };
  return (
    <>
      <div className="calendar-toolbar">
        <div>
          <CalendarDays size={23} aria-hidden="true" />
          <h2>{monthTitle}</h2>
        </div>
        <div className="school-actions">
          <button
            className="icon-button"
            aria-label="Mes anterior"
            disabled={month === 0}
            onClick={() => setMonth(month - 1)}
          >
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <button
            className="icon-button"
            aria-label="Mes siguiente"
            disabled={month === 11}
            onClick={() => setMonth(month + 1)}
          >
            <ChevronRight size={19} aria-hidden="true" />
          </button>
          <button className="school-button" onClick={launch}>
            <Plus size={16} aria-hidden="true" />
            Configurar día
          </button>
        </div>
      </div>
      <div className="calendar-layout">
        <section className="calendar-board" aria-label="Calendario del mes">
          <div className="calendar-weekdays">
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="calendar-grid">
            {Array.from({ length: offset }, (_, i) => (
              <span key={`space-${i}`} className="calendar-blank" />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const date = `${year.name}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`,
                items = entries.filter((c) => c.date === date);
              return (
                <button
                  key={date}
                  className={`calendar-day ${pickedDate === date ? 'selected' : ''} ${items.some((c) => !c.scheduleId) ? 'has-closure' : ''}`}
                  aria-label={`Consultar ${date}`}
                  aria-pressed={pickedDate === date}
                  onClick={() => setDay(date)}
                >
                  <strong>{i + 1}</strong>
                  {items.length > 0 && (
                    <span className="calendar-day-event">
                      {items.length} {items.length === 1 ? 'cambio' : 'cambios'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="calendar-legend">
            <span>
              <i />
              Día con cambio de horario
            </span>
            <span>
              <i className="closed" />
              Día no lectivo por salón
            </span>
          </div>
        </section>
        <aside className="calendar-day-details">
          <span className="calendar-selected-label">Día seleccionado</span>
          <h3>
            {new Intl.DateTimeFormat('es-PE', {
              day: 'numeric',
              month: 'long',
              timeZone: 'UTC',
            }).format(new Date(`${pickedDate}T12:00:00Z`))}
          </h3>
          {onDate.length ? (
            onDate.map((entry) => (
              <article className="calendar-entry" key={entry.id}>
                <Badge tone={entry.scheduleId ? 'green' : 'amber'}>
                  {entry.scheduleId ? 'Horario especial' : 'No lectivo'}
                </Badge>
                <strong>{sectionLabel(data, entry.sectionId)}</strong>
                <p>{entry.reason}</p>
                {entry.scheduleId && (
                  <small>{data.schedules.find((s) => s.id === entry.scheduleId)?.name}</small>
                )}
                <button className="school-link danger" onClick={() => setRemoveId(entry.id)}>
                  Quitar excepción
                </button>
              </article>
            ))
          ) : (
            <div className="calendar-no-changes">
              <CalendarDays size={30} aria-hidden="true" />
              <p>Sin cambios para este día.</p>
              <span>Se mantienen los horarios asignados.</span>
            </div>
          )}
          <button className="school-button secondary" onClick={launch}>
            <Plus size={15} aria-hidden="true" />
            Agregar cambio
          </button>
        </aside>
      </div>
      {open && (
        <FormDialog
          title="Configurar día escolar"
          submit="Guardar cambios del día"
          onClose={() => setOpen(false)}
          onSubmit={(f) =>
            run((d) => {
              if (!selected.length) throw new Error('Selecciona al menos un salón.');
              selected.forEach((id) =>
                setCalendar(
                  d,
                  id,
                  v(f, 'date'),
                  type === 'closed' ? null : v(f, 'schedule'),
                  v(f, 'reason'),
                ),
              );
            })
          }
        >
          <Field label="Fecha">
            <input
              name="date"
              type="date"
              min={year.start}
              max={`${year.name}-12-31`}
              required
              defaultValue={pickedDate}
            />
          </Field>
          <Field label="Tipo de cambio">
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="closed">Día no lectivo</option>
              <option value="special">Horario especial</option>
            </select>
          </Field>
          {type === 'special' && (
            <Field label="Horario especial">
              <select name="schedule" required>
                {data.schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <SectionPicker selected={selected} onChange={setSelected} />
          <Field label="Motivo">
            <textarea name="reason" required maxLength={180} />
          </Field>
        </FormDialog>
      )}
      {removeId && (
        <FormDialog
          title="Quitar excepción del calendario"
          submit="Quitar excepción"
          onClose={() => setRemoveId('')}
          onSubmit={() =>
            run((d) => {
              const entry = d.calendar.find((c) => c.id === removeId);
              if (!entry) throw new Error('Cambio no encontrado.');
              if (
                d.marks.some(
                  (m) => !m.voided && m.sectionId === entry.sectionId && m.date === entry.date,
                )
              )
                throw new Error('Existen marcas en esta fecha. Revisa las afectadas primero.');
              d.calendar = d.calendar.filter((c) => c.id !== removeId);
              audit(
                d,
                'Quitar excepción de calendario',
                removeId,
                `${entry.date}: ${entry.reason}`,
              );
            })
          }
        >
          <p>Se volverá a aplicar el horario regular del salón para este día.</p>
        </FormDialog>
      )}
    </>
  );
}
