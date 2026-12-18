import { useState } from 'react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { levels, sectionLabel } from '../../../shared/school/types';

export function SectionPicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const { data, yearId } = useSchool();
  const [level, setLevel] = useState('');
  const rooms = data.sections.filter(
    (s) =>
      s.yearId === yearId &&
      (!level || data.grades.find((g) => g.id === s.gradeId)?.level === level),
  );
  return (
    <fieldset className="section-picker">
      <legend>Salones</legend>
      <div className="section-picker-tools">
        <select
          aria-label="Filtrar salones por nivel"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">Todos los niveles</option>
          {levels.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <button
          type="button"
          className="school-link"
          onClick={() => onChange([...new Set([...selected, ...rooms.map((s) => s.id)])])}
        >
          Seleccionar visibles
        </button>
        <button type="button" className="school-link" onClick={() => onChange([])}>
          Limpiar
        </button>
      </div>
      <div className="section-picker-options">
        {rooms.map((room) => (
          <label key={room.id}>
            <input
              type="checkbox"
              checked={selected.includes(room.id)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...selected, room.id]
                    : selected.filter((id) => id !== room.id),
                )
              }
            />
            <span>{sectionLabel(data, room.id)}</span>
          </label>
        ))}
      </div>
      <small>{selected.length} salones seleccionados</small>
      {selected.map((id) => (
        <input key={id} type="hidden" name="section" value={id} />
      ))}
    </fieldset>
  );
}
