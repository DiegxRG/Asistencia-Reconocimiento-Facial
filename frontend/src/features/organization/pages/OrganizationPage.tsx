import { useState } from 'react';
import { AcademicMaintenance } from '../components/AcademicMaintenance';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { addGrade, addSection, addYear } from '../domain/academic';
import { levels, requireText, audit, type Level } from '../../../shared/school/types';
import { Field, FormDialog, textValue as v } from '../../../shared/ui/SchoolUI';

export default function OrganizationPage() {
  const { data, yearId, run } = useSchool();
  const [form, setForm] = useState<'year' | 'grade' | 'section' | 'school' | null>(null);
  const [level, setLevel] = useState<Level>('Primaria');
  return (
    <>
      <AcademicMaintenance
        onAction={(action, selectedLevel) => {
          if (selectedLevel) setLevel(selectedLevel);
          setForm(action);
        }}
      />
      {form && (
        <FormDialog
          title={
            {
              year: 'Crear año lectivo',
              grade: 'Crear grado o edad',
              section: 'Crear salón',
              school: 'Ficha de la institución',
            }[form]
          }
          submit="Guardar registro"
          onClose={() => setForm(null)}
          onSubmit={(f) =>
            run((d) => {
              if (form === 'year') addYear(d, v(f, 'year'));
              if (form === 'grade') addGrade(d, level, v(f, 'name'));
              if (form === 'section') addSection(d, yearId, v(f, 'grade'), v(f, 'name'));
              if (form === 'school') {
                d.institution = {
                  name: requireText(v(f, 'name'), 'nombre'),
                  site: requireText(v(f, 'site'), 'sede'),
                };
                audit(d, 'Editar institución', 'institución', 'Ficha del colegio');
              }
            })
          }
        >
          {form === 'year' ? (
            <Field label="Año (YYYY)">
              <input name="year" required pattern="20[0-9]{2}" placeholder="2027" />
            </Field>
          ) : (
            <>
              {(form === 'grade' || form === 'section') && (
                <Field label="Nivel">
                  <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                    {levels.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </Field>
              )}
              {form === 'section' && (
                <Field label="Grado">
                  <select name="grade" required>
                    {data.grades
                      .filter((g) => g.level === level)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.level} · {g.name}
                        </option>
                      ))}
                  </select>
                </Field>
              )}
              <Field
                label={
                  form === 'school'
                    ? 'Nombre de la institución'
                    : form === 'section'
                      ? 'Nombre del salón'
                      : 'Nombre del grado'
                }
              >
                <input
                  name="name"
                  required
                  maxLength={180}
                  defaultValue={form === 'school' ? data.institution.name : ''}
                />
              </Field>
              {form === 'school' && (
                <Field label="Nombre de la sede">
                  <input name="site" required defaultValue={data.institution.site} />
                </Field>
              )}
            </>
          )}
        </FormDialog>
      )}
    </>
  );
}
