import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import {
  DataTable,
  Empty,
  Field,
  FormDialog,
  Panel,
  textValue as v,
} from '../../../shared/ui/SchoolUI';
import { Person } from '../../../shared/ui/SchoolPrimitives';
import { removeStudent } from '../../management/domain/registry';
import type { Student } from '../../../shared/school/types';
import { StudentEditorDialog } from '../components/StudentEditor';

export default function StudentsRegistryPage() {
  const { data, run } = useSchool();
  const [params, setParams] = useSearchParams(),
    [modal, setModal] = useState<'save' | 'remove' | null>(null),
    [selected, setSelected] = useState<Student | null>(null);
  const query = params.get('buscar') || '';
  const normalized = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const students = data.students.filter((s) =>
    normalized(`${s.name} ${s.code} ${s.documentNumber || ''}`).includes(normalized(query)),
  );
  return (
    <>
      <div className="registry-summary">
        <span>
          <Users size={21} aria-hidden="true" />
          <strong>{data.students.length}</strong> estudiantes registrados
        </span>
        <Link to="/gestion/matriculas" className="school-link">
          Ir a matrículas <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <Panel
        title="Registro de estudiantes"
        actions={
          <button
            className="school-button"
            onClick={() => {
              setSelected(null);
              setModal('save');
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Registrar estudiante
          </button>
        }
      >
        <DataTable
          heads={['Estudiante', 'Código institucional', 'Documento', 'Matrículas', 'Acciones']}
          searchValue={query}
          onSearchChange={(value) => setParams(value ? { buscar: value } : {}, { replace: true })}
        >
          {students.map((s) => (
            <tr key={s.id}>
              <td>
                <Person name={s.name} />
              </td>
              <td>{s.code}</td>
              <td>
                {s.documentNumber ? (
                  <>
                    <strong>{s.documentNumber}</strong>
                    <small>{s.documentType}</small>
                  </>
                ) : (
                  '—'
                )}
              </td>
              <td>
                {data.enrollments
                  .filter((e) => e.studentId === s.id)
                  .map((e) => data.years.find((y) => y.id === e.yearId)?.name)
                  .join(', ') || 'Sin matrícula'}
              </td>
              <td>
                <div className="school-actions">
                  <button
                    className="school-link"
                    onClick={() => {
                      setSelected(s);
                      setModal('save');
                    }}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    Editar
                  </button>
                  {!data.enrollments.some((e) => e.studentId === s.id) &&
                    !data.identities.some((l) => l.studentId === s.id) && (
                      <button
                        className="school-link danger"
                        onClick={() => {
                          setSelected(s);
                          setModal('remove');
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        Eliminar
                      </button>
                    )}
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
        {!students.length && !query && (
          <Empty>Registra el primer estudiante para continuar con su matrícula.</Empty>
        )}
      </Panel>
      {modal === 'save' && (
        <StudentEditorDialog
          student={selected || undefined}
          onClose={() => setModal(null)}
          onSaved={() => setModal(null)}
        />
      )}
      {modal === 'remove' && selected && (
        <FormDialog
          title="Eliminar registro de estudiante"
          submit="Eliminar registro"
          onClose={() => setModal(null)}
          onSubmit={(f) => run((d) => removeStudent(d, selected.id, v(f, 'reason')))}
        >
          <p>
            Se eliminará el registro de {selected.name}, que no tiene matrículas ni identidades
            asociadas.
          </p>
          <Field label="Motivo">
            <textarea name="reason" required maxLength={180} />
          </Field>
        </FormDialog>
      )}
    </>
  );
}
