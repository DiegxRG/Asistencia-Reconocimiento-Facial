import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { transfer } from '../../organization/domain/academic';
import { withdrawEnrollment } from '../../management/domain/registry';
import { inPeriod, sectionLabel, studentName, type Enrollment } from '../../../shared/school/types';
import { useGroupFilter } from '../../../shared/school/useGroupFilter';
import {
  Badge,
  DataTable,
  Empty,
  Field,
  FormDialog,
  Panel,
  textValue as v,
} from '../../../shared/ui/SchoolUI';
import { Person } from '../../../shared/ui/SchoolPrimitives';
import { Dialog } from '../../../shared/ui/Dialog';
import { NewEnrollmentDialog } from '../components/NewEnrollmentDialog';

export default function EnrollmentPage() {
  const { data, yearId, day, run } = useSchool();
  const { sections, controls } = useGroupFilter();
  const [modal, setModal] = useState<'new' | 'transfer' | 'history' | 'withdraw' | null>(null),
    [selected, setSelected] = useState<Enrollment | null>(null);
  const year = data.years.find((y) => y.id === yearId)!;
  const rows = data.enrollments
    .filter((e) => e.yearId === yearId)
    .map((enrollment) => ({
      enrollment,
      student: data.students.find((s) => s.id === enrollment.studentId)!,
      placement: data.placements.find((p) => p.enrollmentId === enrollment.id && inPeriod(day, p)),
      latest: data.placements
        .filter((p) => p.enrollmentId === enrollment.id)
        .sort((a, b) => b.from.localeCompare(a.from))[0],
    }))
    .filter((row) => sections.some((s) => s.id === (row.placement || row.latest)?.sectionId));
  const latest = selected
    ? data.placements
        .filter((p) => p.enrollmentId === selected.id)
        .sort((a, b) => b.from.localeCompare(a.from))[0]
    : undefined;
  const gradeId = data.sections.find((s) => s.id === latest?.sectionId)?.gradeId;
  return (
    <>
      <div className="registry-summary">
        <span>
          <strong>{data.enrollments.filter((e) => e.yearId === yearId).length}</strong> matrículas
          en {year.name}
        </span>
        <Link to="/gestion/estudiantes" className="school-link">
          Registro de estudiantes <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className="school-toolbar">{controls}</div>
      <Panel
        title="Matrículas del año"
        actions={
          <button className="school-button" onClick={() => setModal('new')}>
            <Plus size={16} aria-hidden="true" />
            Nueva matrícula
          </button>
        }
      >
        <DataTable heads={['Estudiante', 'Salón', 'Vigencia', 'Acciones']}>
          {rows.map(({ enrollment: e, student, placement }) => (
            <tr key={e.id}>
              <td>
                <Person name={student.name} code={student.code} />
              </td>
              <td>
                {placement ? sectionLabel(data, placement.sectionId) : 'Sin asignación vigente'}
              </td>
              <td>
                <Badge tone={inPeriod(day, e) ? 'green' : 'neutral'}>
                  {inPeriod(day, e) ? 'Vigente' : 'No vigente'}
                </Badge>
                <small>Desde {e.from}</small>
              </td>
              <td>
                <div className="school-actions">
                  <button
                    className="school-link"
                    onClick={() => {
                      setSelected(e);
                      setModal('history');
                    }}
                  >
                    Historial
                  </button>
                  <button
                    className="school-link"
                    onClick={() => {
                      setSelected(e);
                      setModal('transfer');
                    }}
                  >
                    Trasladar
                  </button>
                  {inPeriod(day, e) && (
                    <button
                      className="school-link danger"
                      onClick={() => {
                        setSelected(e);
                        setModal('withdraw');
                      }}
                    >
                      Retirar
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
        {!rows.length && <Empty>No hay matrículas con los filtros seleccionados.</Empty>}
      </Panel>
      {modal === 'new' && <NewEnrollmentDialog onClose={() => setModal(null)} />}
      {modal === 'transfer' && selected && (
        <FormDialog
          title={`Trasladar a ${studentName(data, selected.studentId)}`}
          submit="Guardar traslado"
          onClose={() => setModal(null)}
          onSubmit={(f) =>
            run((d) => transfer(d, selected.id, v(f, 'section'), v(f, 'from'), v(f, 'reason')))
          }
        >
          <Field label="Nuevo salón">
            <select name="section" required>
              <option value="">Seleccionar</option>
              {data.sections
                .filter(
                  (s) =>
                    s.yearId === selected.yearId &&
                    s.gradeId === gradeId &&
                    s.id !== latest?.sectionId,
                )
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {sectionLabel(data, s.id)}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Cambio efectivo desde">
            <input name="from" type="date" required defaultValue={day} />
          </Field>
          <Field label="Motivo del traslado">
            <textarea name="reason" required maxLength={180} />
          </Field>
        </FormDialog>
      )}
      {modal === 'withdraw' && selected && (
        <FormDialog
          title="Retirar matrícula"
          submit="Confirmar retiro"
          onClose={() => setModal(null)}
          onSubmit={(f) =>
            run((d) => withdrawEnrollment(d, selected.id, v(f, 'date'), v(f, 'reason')))
          }
        >
          <p>{studentName(data, selected.studentId)}</p>
          <Field label="Sin vigencia desde">
            <input name="date" type="date" required defaultValue={day} />
          </Field>
          <Field label="Motivo del retiro">
            <textarea name="reason" required maxLength={180} />
          </Field>
        </FormDialog>
      )}
      {modal === 'history' && selected && (
        <Dialog titleId="enrollment-history" onClose={() => setModal(null)}>
          <h2 id="enrollment-history">Historial de {studentName(data, selected.studentId)}</h2>
          <div className="school-timeline">
            {data.placements
              .filter((p) => p.enrollmentId === selected.id)
              .map((p) => (
                <div key={p.id}>
                  <strong>{sectionLabel(data, p.sectionId)}</strong>
                  <p>
                    Desde {p.from} hasta {p.until} (fecha final excluida).
                  </p>
                </div>
              ))}
          </div>
        </Dialog>
      )}
    </>
  );
}
