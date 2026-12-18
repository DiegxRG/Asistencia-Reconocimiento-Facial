import { useId, useState } from 'react';
import { BookOpen, DoorOpen, GraduationCap, Sprout, Users } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { inPeriod, levels, type Level } from '../../../shared/school/types';

const icons = { Inicial: Sprout, Primaria: BookOpen, Secundaria: GraduationCap };
const tones = { Inicial: 'violet', Primaria: 'amber', Secundaria: 'blue' };
export function EnrollmentRoomPicker({
  value,
  onChange,
  date,
}: {
  value: string;
  onChange: (id: string) => void;
  date: string;
}) {
  const { data, yearId } = useSchool(),
    id = useId();
  const initial = data.sections.find(
    (section) => section.id === value && section.yearId === yearId,
  );
  const [level, setLevel] = useState<Level | ''>(
      data.grades.find((grade) => grade.id === initial?.gradeId)?.level || '',
    ),
    [gradeId, setGradeId] = useState(initial?.gradeId || '');
  const grades = data.grades
    .filter((grade) => grade.level === level)
    .sort((a, b) => new Intl.Collator('es', { numeric: true }).compare(a.name, b.name));
  const rooms = data.sections
    .filter((section) => section.yearId === yearId && section.gradeId === gradeId)
    .sort((a, b) => new Intl.Collator('es', { numeric: true }).compare(a.name, b.name));
  const activeEnrollments = new Set(
    data.enrollments
      .filter((enrollment) => enrollment.yearId === yearId && inPeriod(date, enrollment))
      .map((enrollment) => enrollment.id),
  );
  const counts = new Map<string, number>();
  data.placements.forEach((placement) => {
    if (activeEnrollments.has(placement.enrollmentId) && inPeriod(date, placement))
      counts.set(placement.sectionId, (counts.get(placement.sectionId) || 0) + 1);
  });
  return (
    <section className="enrollment-room-picker" aria-label="Seleccionar salón">
      <div className="enrollment-section-heading">
        <span>
          <DoorOpen size={18} aria-hidden="true" />
          Ubicación académica
        </span>
      </div>
      <fieldset className="enrollment-choice-fieldset">
        <legend>Nivel educativo</legend>
        <div className="enrollment-level-options">
          {levels.map((item) => {
            const Icon = icons[item];
            return (
              <label
                key={item}
                className={`enrollment-choice enrollment-level-choice tone-${tones[item]} ${level === item ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name={`${id}-level`}
                  value={item}
                  checked={level === item}
                  onChange={() => {
                    setLevel(item);
                    setGradeId('');
                    onChange('');
                  }}
                />
                <Icon size={21} aria-hidden="true" />
                <span>{item}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {level && (
        <fieldset className="enrollment-choice-fieldset">
          <legend>{level === 'Inicial' ? 'Edad' : 'Grado'}</legend>
          <div className="enrollment-grade-options">
            {grades.map((grade) => (
              <label
                key={grade.id}
                className={`enrollment-choice tone-${tones[level]} ${gradeId === grade.id ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name={`${id}-grade`}
                  value={grade.id}
                  checked={gradeId === grade.id}
                  onChange={() => {
                    setGradeId(grade.id);
                    onChange('');
                  }}
                />
                <span>
                  {grade.name}
                  {level !== 'Inicial' ? ' grado' : ''}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {level && gradeId && (
        <fieldset className="enrollment-choice-fieldset">
          <legend>Salón</legend>
          <div className="enrollment-room-options">
            {rooms.map((room) => (
              <label
                key={room.id}
                className={`enrollment-choice enrollment-room-choice tone-${tones[level]} ${value === room.id ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="section"
                  value={room.id}
                  checked={value === room.id}
                  onChange={() => onChange(room.id)}
                />
                <span className="enrollment-room-letter">{room.name}</span>
                <span>
                  <strong>Salón {room.name}</strong>
                  <small>
                    <Users size={12} aria-hidden="true" />
                    {counts.get(room.id) || 0} matriculados
                  </small>
                </span>
              </label>
            ))}
          </div>
          {!rooms.length && (
            <p className="enrollment-room-empty">
              No hay salones registrados para este grado y año.
            </p>
          )}
        </fieldset>
      )}
    </section>
  );
}
