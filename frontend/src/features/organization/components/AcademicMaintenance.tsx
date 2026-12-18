import { useState } from 'react';
import {
  Building2,
  CalendarDays,
  DoorOpen,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { audit, levels, requireText, sectionLabel, type Level } from '../../../shared/school/types';
import {
  DataTable,
  Empty,
  Field,
  FormDialog,
  Panel,
  textValue as v,
} from '../../../shared/ui/SchoolUI';

export function AcademicMaintenance({
  onAction,
}: {
  onAction: (action: 'year' | 'grade' | 'section' | 'school', level?: Level) => void;
}) {
  const { data, yearId, run } = useSchool();
  const [tab, setTab] = useState('sections'),
    [level, setLevel] = useState<Level>('Inicial'),
    [edit, setEdit] = useState<{ type: 'grade' | 'section'; id: string; remove?: boolean } | null>(
      null,
    );
  const tabs = [
    { id: 'sections', label: 'Salones', Icon: DoorOpen },
    { id: 'grades', label: 'Grados y edades', Icon: GraduationCap },
    { id: 'years', label: 'Años lectivos', Icon: CalendarDays },
    { id: 'school', label: 'Datos del colegio', Icon: Building2 },
  ];
  const sections = data.sections.filter(
    (s) => s.yearId === yearId && data.grades.some((g) => g.id === s.gradeId && g.level === level),
  );
  const record =
    edit?.type === 'grade'
      ? data.grades.find((g) => g.id === edit.id)
      : data.sections.find((s) => s.id === edit?.id);
  return (
    <>
      <div className="module-tabs" role="group" aria-label="Configuración académica">
        {tabs.map(({ id, label, Icon }) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon size={17} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {(tab === 'sections' || tab === 'grades') && (
        <div className="level-filter-chips" role="group" aria-label="Nivel educativo">
          {levels.map((item) => (
            <button
              key={item}
              className={`level-filter ${item.toLowerCase()}`}
              aria-pressed={level === item}
              onClick={() => setLevel(item)}
            >
              {item}
            </button>
          ))}
        </div>
      )}
      {tab === 'sections' && (
        <Panel
          title={`Salones de ${level.toLowerCase()}`}
          actions={
            <button className="school-button" onClick={() => onAction('section', level)}>
              <Plus size={16} aria-hidden="true" />
              Crear salón
            </button>
          }
        >
          <DataTable heads={['Grado o edad', 'Salón', 'Matrículas con historial', 'Acciones']}>
            {sections.map((s) => (
              <tr key={s.id}>
                <td>{data.grades.find((g) => g.id === s.gradeId)?.name}</td>
                <td>
                  <span className="section-chip">{s.name}</span>
                </td>
                <td>
                  {
                    new Set(
                      data.placements
                        .filter((p) => p.sectionId === s.id)
                        .map((p) => p.enrollmentId),
                    ).size
                  }
                </td>
                <td>
                  <div className="school-actions">
                    <button
                      className="school-link"
                      onClick={() => setEdit({ type: 'section', id: s.id })}
                    >
                      <Pencil size={13} aria-hidden="true" />
                      Editar nombre
                    </button>
                    {!data.placements.some((p) => p.sectionId === s.id) &&
                      !data.scheduleAssignments.some((a) => a.sectionId === s.id) &&
                      !data.calendar.some((c) => c.sectionId === s.id) && (
                        <button
                          className="school-link danger"
                          onClick={() => setEdit({ type: 'section', id: s.id, remove: true })}
                        >
                          Eliminar
                        </button>
                      )}
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
          {!sections.length && <Empty>Crea un salón para este nivel en el año seleccionado.</Empty>}
        </Panel>
      )}
      {tab === 'grades' && (
        <Panel
          title={`Grados y edades de ${level.toLowerCase()}`}
          actions={
            <button className="school-button" onClick={() => onAction('grade', level)}>
              <Plus size={16} aria-hidden="true" />
              Crear grado o edad
            </button>
          }
        >
          <DataTable heads={['Nombre', 'Nivel', 'Salones del año', 'Acciones']}>
            {data.grades
              .filter((g) => g.level === level)
              .map((g) => (
                <tr key={g.id}>
                  <td>
                    <strong>{g.name}</strong>
                  </td>
                  <td>{g.level}</td>
                  <td>
                    {data.sections.filter((s) => s.gradeId === g.id && s.yearId === yearId).length}
                  </td>
                  <td>
                    <div className="school-actions">
                      <button
                        className="school-link"
                        onClick={() => setEdit({ type: 'grade', id: g.id })}
                      >
                        Editar nombre
                      </button>
                      {!data.sections.some((s) => s.gradeId === g.id) && (
                        <button
                          className="school-link danger"
                          onClick={() => setEdit({ type: 'grade', id: g.id, remove: true })}
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
          </DataTable>
        </Panel>
      )}
      {tab === 'years' && (
        <Panel
          title="Años lectivos"
          actions={
            <button className="school-button" onClick={() => onAction('year')}>
              <Plus size={16} aria-hidden="true" />
              Crear año lectivo
            </button>
          }
        >
          <DataTable heads={['Año', 'Desde', 'Hasta', 'Salones']}>
            {data.years.map((y) => (
              <tr key={y.id}>
                <td>
                  <strong>{y.name}</strong>
                </td>
                <td>{y.start}</td>
                <td>{`${y.name}-12-31`}</td>
                <td>{data.sections.filter((s) => s.yearId === y.id).length}</td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}
      {tab === 'school' && (
        <Panel
          title="Información del colegio"
          actions={
            <button className="school-button secondary" onClick={() => onAction('school')}>
              <Pencil size={15} aria-hidden="true" />
              Editar datos
            </button>
          }
        >
          <dl className="institution-fields">
            <div>
              <dt>Colegio</dt>
              <dd>{data.institution.name}</dd>
            </div>
            <div>
              <dt>Sede</dt>
              <dd>{data.institution.site}</dd>
            </div>
            <div>
              <dt>Niveles</dt>
              <dd>Inicial, primaria y secundaria</dd>
            </div>
          </dl>
        </Panel>
      )}
      {edit && record && (
        <FormDialog
          title={edit.remove ? 'Eliminar registro sin uso' : 'Editar nombre'}
          onClose={() => setEdit(null)}
          submit={edit.remove ? 'Eliminar registro' : 'Guardar nombre'}
          onSubmit={(f) =>
            run((d) => {
              if (edit.remove) {
                if (edit.type === 'grade') {
                  if (d.sections.some((s) => s.gradeId === edit.id))
                    throw new Error('Este grado tiene salones asociados.');
                  d.grades = d.grades.filter((g) => g.id !== edit.id);
                } else {
                  if (
                    d.placements.some((p) => p.sectionId === edit.id) ||
                    d.scheduleAssignments.some((a) => a.sectionId === edit.id) ||
                    d.calendar.some((c) => c.sectionId === edit.id)
                  )
                    throw new Error('El salón tiene datos asociados.');
                  d.sections = d.sections.filter((s) => s.id !== edit.id);
                }
                audit(d, 'Eliminar registro académico', edit.id, record.name);
                return;
              }
              const name = requireText(v(f, 'name'), 'nombre');
              if (edit.type === 'grade') {
                const grade = d.grades.find((g) => g.id === edit.id)!;
                if (
                  d.grades.some(
                    (g) =>
                      g.id !== grade.id &&
                      g.level === grade.level &&
                      g.name.toLowerCase() === name.toLowerCase(),
                  )
                )
                  throw new Error('Ese nombre ya existe en el nivel.');
                grade.name = name;
              } else {
                const room = d.sections.find((s) => s.id === edit.id)!;
                if (
                  d.sections.some(
                    (s) =>
                      s.id !== room.id &&
                      s.yearId === room.yearId &&
                      s.gradeId === room.gradeId &&
                      s.name.toLowerCase() === name.toLowerCase(),
                  )
                )
                  throw new Error('Ese salón ya existe en el grado.');
                room.name = name;
              }
              audit(d, 'Renombrar registro académico', edit.id, `${record.name} → ${name}`);
            })
          }
        >
          {edit.remove ? (
            <p>Se eliminará {record.name}. Solo se permite eliminar registros sin asociaciones.</p>
          ) : (
            <Field label="Nombre">
              <input name="name" required maxLength={180} defaultValue={record.name} />
            </Field>
          )}
        </FormDialog>
      )}
    </>
  );
}
