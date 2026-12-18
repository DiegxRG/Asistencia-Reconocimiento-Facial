import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { attendanceRows } from '../domain/attendanceRows';
import { manualMark, voidMark } from '../domain/ingress';
import { localInstant, limaParts, sectionLabel, type Mark } from '../../../shared/school/types';
import { useGroupFilter } from '../../../shared/school/useGroupFilter';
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
import { MarkTrace } from '../components/MarkTrace';
import { AttendanceOverview } from '../components/AttendanceOverview';
import { Person } from '../../../shared/ui/SchoolPrimitives';

export default function SchoolAttendancePage() {
  const { data, yearId, day, run, live } = useSchool();
  const { sections, controls } = useGroupFilter();
  const [query, setQuery] = useState(''),
    [dialog, setDialog] = useState<'manual' | 'void' | null>(null),
    [target, setTarget] = useState<Mark | null>(null),
    [trace, setTrace] = useState<Mark | null>(null);
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const rows = attendanceRows(data, yearId, day).filter(
    (row) =>
      (!row.placement || sections.some((s) => s.id === row.placement?.sectionId)) &&
      normalize(`${row.student.name} ${row.student.code}`).includes(normalize(query)),
  );
  const reviewCount = data.observations.filter(
    (e) => e.review === 'open' && limaParts(e.occurredAt).date === day,
  ).length;
  return (
    <>
      <AttendanceOverview
        total={rows.length}
        punctual={rows.filter((r) => r.status === 'Puntual').length}
        late={rows.filter((r) => r.status === 'Tardanza').length}
        unmarked={rows.filter((r) => r.status === 'Sin marca').length}
        review={reviewCount}
      />
      <div className="school-toolbar">{controls}</div>
      <Panel
        title="Registro de ingresos"

        actions={live ? <a className="school-button" href={`/ingreso-hoy?day=${day}`}>Abrir Ingreso de hoy</a> :
          <button className="school-button" onClick={() => setDialog('manual')}>
            <Plus size={16} aria-hidden="true" />
            Registrar ingreso manual
          </button>
        }
      >
        <DataTable
          heads={['Estudiante', 'Grupo', 'Estado', 'Primera llegada', 'Origen', 'Acciones']}
          searchValue={query}
          onSearchChange={setQuery}
        >
          {rows.map((row) => (
            <tr key={row.enrollment.id}>
              <td>
                <Person name={row.student.name} code={row.student.code} />
              </td>
              <td>{row.placement ? sectionLabel(data, row.placement.sectionId) : 'Sin sección'}</td>
              <td>
                <Badge
                  tone={
                    row.status === 'Puntual'
                      ? 'green'
                      : row.status === 'Tardanza'
                        ? 'amber'
                        : 'neutral'
                  }
                >
                  {row.status}
                </Badge>
              </td>
              <td>{row.mark ? limaParts(row.mark.occurredAt).time : '—'}</td>
              <td>{row.mark ? (row.mark.origin === 'auto' ? 'Automática' : 'Manual') : '—'}</td>
              <td>
                {row.mark && (
                  <div className="school-actions">
                    <button className="school-link" onClick={() => setTrace(row.mark!)}>
                      Detalle
                    </button>
                    {!live && <button
                      className="school-link danger"
                      onClick={() => {
                        setTarget(row.mark!);
                        setDialog('void');
                      }}
                    >
                      Anular
                    </button>}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
        {!rows.length && <Empty>No hay matrículas vigentes con estos filtros y fecha.</Empty>}
      </Panel>
      {trace && <MarkTrace mark={trace} onClose={() => setTrace(null)} />}
      {dialog && (
        <FormDialog
          title={
            dialog === 'manual'
              ? 'Registrar ingreso verificado manualmente'
              : 'Anular marca de ingreso'
          }
          onClose={() => setDialog(null)}
          onSubmit={(f) =>
            run((d) => {
              if (dialog === 'manual')
                manualMark(d, v(f, 'student'), localInstant(day, v(f, 'time')), v(f, 'reason'));
              else if (target) voidMark(d, target.id, v(f, 'reason'));
            })
          }
        >
          {dialog === 'manual' ? (
            <>
              <Field label="Alumno verificado">
                <select name="student" required>
                  <option value="">Seleccionar</option>
                  {attendanceRows(data, yearId, day).map((row) => (
                    <option key={row.enrollment.id} value={row.student.id}>
                      {row.student.code} · {row.student.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Hora de ingreso (Lima)">
                <input type="time" name="time" required defaultValue="08:00" />
              </Field>
            </>
          ) : (
            <Help>
              La marca se conservará como anulada y las observaciones asociadas volverán a revisión.
            </Help>
          )}
          <Field label="Motivo y comprobación realizada">
            <textarea name="reason" required maxLength={180} />
          </Field>
        </FormDialog>
      )}
    </>
  );
}
