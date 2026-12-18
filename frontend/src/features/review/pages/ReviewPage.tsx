import { useState } from 'react';
import { CheckCheck, ClipboardList, ShieldAlert } from 'lucide-react';
import { Metric, Person } from '../../../shared/ui/SchoolPrimitives';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { closeReview, manualMark } from '../../attendance/domain/ingress';
import { limaParts, studentName, type Observation } from '../../../shared/school/types';
import {
  Badge,
  DataTable,
  Empty,
  Field,
  FormDialog,
  Help,
  Panel,
  textValue as v,
} from '../../../shared/ui/SchoolUI';

export default function ReviewPage() {
  const { data, day, run, live } = useSchool();
  const [status, setStatus] = useState('open'),
    [selected, setSelected] = useState<Observation | null>(null),
    [action, setAction] = useState('close');
  const events = data.observations.filter(
    (e) =>
      e.review !== 'none' &&
      limaParts(e.occurredAt).date === day &&
      (status === 'all' || e.review === status),
  );
  return (
    <>
      <div className="school-metrics three">
        <Metric
          label="Por revisar"
          value={
            data.observations.filter(
              (e) => e.review === 'open' && limaParts(e.occurredAt).date === day,
            ).length
          }
          detail="Observaciones de esta fecha"
          Icon={ShieldAlert}
          tone="amber"
        />
        <Metric
          label="Casos resueltos"
          value={
            data.observations.filter(
              (e) => e.review === 'closed' && limaParts(e.occurredAt).date === day,
            ).length
          }
          detail="Con una decisión conservada"
          Icon={CheckCheck}
        />
        <Metric
          label="Casos registrados"
          value={
            data.observations.filter(
              (e) => e.review !== 'none' && limaParts(e.occurredAt).date === day,
            ).length
          }
          detail="Toda la sede, en la fecha consultada"
          Icon={ClipboardList}
          tone="neutral"
        />
      </div>

      <Panel
        title="Bandeja de excepciones"
        actions={
          <Field label="Estado de revisión">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="open">Pendientes</option>
              <option value="closed">Resueltas</option>
              <option value="all">Todas</option>
            </select>
          </Field>
        }
      >
        <DataTable
          heads={['Hora / origen', 'Identidad propuesta', 'Motivo', 'Estado', 'Resolución']}
        >
          {events.map((e) => (
            <tr key={e.id}>
              <td>
                <strong>{limaParts(e.occurredAt).time}</strong>
                <small>{live ? 'Protect · G6 Turret' : e.sourceId}</small>
              </td>
              <td>
                <Person
                  name={studentName(data, e.studentId)}
                  code={e.identityRef || 'Sin identidad externa'}
                />
              </td>
              <td>
                {e.markId && data.marks.find((m) => m.id === e.markId)?.voided
                  ? 'Marca anulada; revisar observación'
                  : e.reason}
              </td>
              <td>
                <Badge tone={e.review === 'open' ? 'amber' : 'green'}>
                  {e.review === 'open' ? 'Pendiente' : 'Resuelta'}
                </Badge>
              </td>
              <td>
                {live && e.review === 'open' ? <a className="school-link" href={`/ingreso-hoy?day=${day}&review=${encodeURIComponent(e.id)}#arrival-review`}>Revisar ingreso</a> : e.review === 'open' ? (
                  <button
                    className="school-link"
                    onClick={() => {
                      setAction('close');
                      setSelected(e);
                    }}
                  >
                    Revisar caso
                  </button>
                ) : (
                  e.resolution
                )}
              </td>
            </tr>
          ))}
        </DataTable>
        {!events.length && <Empty>No hay casos pendientes con los filtros seleccionados.</Empty>}
      </Panel>
      {selected && (
        <FormDialog
          title="Revisar observación"
          onClose={() => setSelected(null)}
          onSubmit={(f) =>
            run((d) => {
              if (action === 'manual')
                manualMark(d, v(f, 'student'), selected.occurredAt, v(f, 'reason'), selected.id);
              else
                closeReview(
                  d,
                  selected.id,
                  `${action === 'visitor' ? 'No alumno / visitante. ' : ''}${v(f, 'reason')}`,
                );
            })
          }
          submit="Guardar resolución"
        >
          <div className="school-trace">
            <strong>{selected.reason}</strong>
            <p>
              Identidad: {selected.identityRef || 'No informada'}
              <br />
              Ocurrió: {selected.occurredAt}
              <br />
              Recibido: {selected.receivedAt}
            </p>
            <code>{selected.sourceId}</code>
          </div>
          <Field label="Resolución">
            <select value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="close">Cerrar sin asistencia</option>
              <option value="visitor">Clasificar como no alumno / visitante</option>
              <option value="manual">Registrar ingreso de alumno verificado</option>
            </select>
          </Field>
          {action === 'manual' && (
            <Field label="Alumno verificado por una persona">
              <select name="student" required>
                <option value="">Seleccionar</option>
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Motivo y evidencia de la decisión">
            <textarea name="reason" required maxLength={180} />
          </Field>
        </FormDialog>
      )}
    </>
  );
}
