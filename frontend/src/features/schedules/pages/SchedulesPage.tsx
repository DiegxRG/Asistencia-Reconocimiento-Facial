import { useState } from 'react';
import { Clock3, Layers3, Plus } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { addSchedule, assignSchedule, scheduleFor } from '../domain/scheduling';
import { sectionLabel, type Schedule } from '../../../shared/school/types';
import {
  Badge,
  DataTable,
  Empty,
  Field,
  FormDialog,
  Panel,
  textValue as v,
} from '../../../shared/ui/SchoolUI';
import { ScheduleCards } from '../components/ScheduleCards';
import { SectionPicker } from '../components/SectionPicker';
const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export default function SchedulesPage() {
  const { data, yearId, day, run } = useSchool();
  const [tab, setTab] = useState('templates'),
    [modal, setModal] = useState<'create' | 'assign' | null>(null),
    [sourceSchedule, setSourceSchedule] = useState<Schedule | null>(null),
    [selected, setSelected] = useState<string[]>([]);
  const sections = data.sections.filter((s) => s.yearId === yearId);
  let suggestedName = sourceSchedule ? `${sourceSchedule.name.slice(0, 155)} (copia)` : '';
  let copyNumber = 2;
  while (
    sourceSchedule &&
    data.schedules.some((schedule) => schedule.name.toLowerCase() === suggestedName.toLowerCase())
  )
    suggestedName = `${sourceSchedule.name.slice(0, 155)} (copia ${copyNumber++})`;
  return (
    <>
      <div className="module-tabs" role="group" aria-label="Gestión de horarios">
        <button aria-pressed={tab === 'templates'} onClick={() => setTab('templates')}>
          <Clock3 size={17} aria-hidden="true" />
          Plantillas de horario<span>{data.schedules.length}</span>
        </button>
        <button aria-pressed={tab === 'assignments'} onClick={() => setTab('assignments')}>
          <Layers3 size={17} aria-hidden="true" />
          Horarios por salón<span>{sections.length}</span>
        </button>
      </div>
      {tab === 'templates' ? (
        <Panel
          title="Horarios de ingreso"
          actions={
            <button
              className="school-button"
              onClick={() => {
                setSourceSchedule(null);
                setModal('create');
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Crear horario
            </button>
          }
        >
          <ScheduleCards
            schedules={data.schedules}
            onDuplicate={(schedule) => {
              setSourceSchedule(schedule);
              setModal('create');
            }}
          />
        </Panel>
      ) : (
        <Panel
          title="Horarios asignados"
          actions={
            <button
              className="school-button"
              onClick={() => {
                setSelected([]);
                setModal('assign');
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Asignar a salones
            </button>
          }
        >
          <DataTable heads={['Salón', 'Horario aplicable', 'Apertura', 'Puntual hasta', 'Cierre']}>
            {sections.map((section) => {
              const { schedule, reason } = scheduleFor(data, section.id, day);
              return (
                <tr key={section.id}>
                  <td>{sectionLabel(data, section.id)}</td>
                  <td>
                    {schedule ? (
                      <Badge tone="green">{schedule.name}</Badge>
                    ) : (
                      <Badge tone="amber">{reason}</Badge>
                    )}
                  </td>
                  <td>{schedule?.opens || '—'}</td>
                  <td>{schedule?.punctual || '—'}</td>
                  <td>{schedule?.closes || '—'}</td>
                </tr>
              );
            })}
          </DataTable>
          {!sections.length && <Empty>No hay salones registrados para este año.</Empty>}
        </Panel>
      )}
      {modal && (
        <FormDialog
          title={
            modal === 'create'
              ? sourceSchedule
                ? 'Duplicar y ajustar horario'
                : 'Crear horario de ingreso'
              : 'Asignar horario a salones'
          }
          submit={modal === 'create' ? 'Guardar horario' : 'Guardar asignación'}
          onClose={() => setModal(null)}
          onSubmit={(f) =>
            run((d) => {
              if (modal === 'create')
                addSchedule(
                  d,
                  v(f, 'name'),
                  v(f, 'opens'),
                  v(f, 'punctual'),
                  v(f, 'closes'),
                  f.getAll('weekday').map(Number),
                );
              else {
                if (!selected.length) throw new Error('Selecciona al menos un salón.');
                selected.forEach((id) => assignSchedule(d, id, v(f, 'schedule'), v(f, 'from')));
              }
            })
          }
        >
          {modal === 'create' ? (
            <>
              <Field label="Nombre del horario">
                <input
                  name="name"
                  required
                  maxLength={180}
                  defaultValue={suggestedName}
                  placeholder="Por ejemplo: Ingreso de primaria"
                />
              </Field>
              <div className="school-form-grid">
                {[
                  ['opens', 'Apertura', '07:00'],
                  ['punctual', 'Puntual hasta', '08:00'],
                  ['closes', 'Cierre', '10:00'],
                ].map(([name, label, time]) => (
                  <Field label={label} key={name}>
                    <input
                      type="time"
                      name={name}
                      required
                      defaultValue={
                        sourceSchedule
                          ? sourceSchedule[name as 'opens' | 'punctual' | 'closes']
                          : time
                      }
                    />
                  </Field>
                ))}
              </div>
              <fieldset className="school-weekdays">
                <legend>Días de aplicación</legend>
                {days.map((day, index) => (
                  <label key={day}>
                    <input
                      name="weekday"
                      type="checkbox"
                      value={index}
                      defaultChecked={
                        sourceSchedule
                          ? sourceSchedule.weekdays.includes(index)
                          : index > 0 && index < 6
                      }
                    />
                    {day}
                  </label>
                ))}
              </fieldset>
            </>
          ) : (
            <>
              <Field label="Horario">
                <select name="schedule" required>
                  {data.schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Vigente desde">
                <input type="date" name="from" required defaultValue={day} />
              </Field>
              <SectionPicker selected={selected} onChange={setSelected} />
            </>
          )}
        </FormDialog>
      )}
    </>
  );
}
