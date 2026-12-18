import { useState } from 'react';
import { useSchool } from '../../app/providers/SchoolProvider';
import { levels } from './types';
import { Field } from '../ui/SchoolUI';

export function useGroupFilter() {
  const { data, yearId } = useSchool();
  const [level, setLevel] = useState(''),
    [gradeId, setGradeId] = useState(''),
    [sectionId, setSectionId] = useState('');
  const grades = data.grades.filter((g) => !level || g.level === level);
  const sections = data.sections.filter(
    (s) =>
      s.yearId === yearId &&
      grades.some((g) => g.id === s.gradeId) &&
      (!gradeId || s.gradeId === gradeId),
  );
  const effectiveSection = sections.some((s) => s.id === sectionId) ? sectionId : '';
  const selected = sections.filter((s) => !effectiveSection || s.id === effectiveSection);
  return {
    sections: selected,
    controls: (
      <>
        <Field label="Nivel">
          <select
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              setGradeId('');
              setSectionId('');
            }}
          >
            <option value="">Todos los niveles</option>
            {levels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="Grado">
          <select
            value={gradeId}
            onChange={(e) => {
              setGradeId(e.target.value);
              setSectionId('');
            }}
          >
            <option value="">Todos los grados</option>
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.level} · {g.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sección">
          <select
            value={sections.some((s) => s.id === sectionId) ? sectionId : ''}
            onChange={(e) => setSectionId(e.target.value)}
          >
            <option value="">Todas las secciones</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {data.grades.find((g) => g.id === s.gradeId)?.name} {s.name}
              </option>
            ))}
          </select>
        </Field>
      </>
    ),
  };
}
