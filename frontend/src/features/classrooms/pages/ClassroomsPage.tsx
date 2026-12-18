import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCheck,
  ChevronRight,
  DoorOpen,
  GraduationCap,
  Plus,
  Sprout,
  Users,
} from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { levels, limaParts, type Level, type Mark } from '../../../shared/school/types';
import { attendanceRows } from '../../attendance/domain/attendanceRows';
import { DataTable, Badge, Empty, Panel } from '../../../shared/ui/SchoolUI';
import { Person } from '../../../shared/ui/SchoolPrimitives';
import { ManualEntryDialog } from '../../attendance/components/ManualEntryDialog';
import { MarkTrace } from '../../attendance/components/MarkTrace';

const levelMeta = {
  Inicial: { Icon: Sprout, subtitle: 'Primeros pasos, grandes descubrimientos', tone: 'violet' },
  Primaria: { Icon: BookOpen, subtitle: 'Aprender y crecer cada día', tone: 'amber' },
  Secundaria: { Icon: GraduationCap, subtitle: 'Un camino lleno de posibilidades', tone: 'blue' },
};
export default function ClassroomsPage() {
  const { data, yearId, day } = useSchool();
  const [params, setParams] = useSearchParams(),
    [status, setStatus] = useState('Todos'),
    [manualStudent, setManualStudent] = useState<string | null>(null),
    [trace, setTrace] = useState<Mark | null>(null);
  const raw = params.get('nivel') || '',
    level = levels.includes(raw as Level) ? (raw as Level) : undefined;
  const grade = data.grades.find((g) => g.id === params.get('grado') && g.level === level);
  const section = data.sections.find(
    (s) => s.id === params.get('salon') && s.gradeId === grade?.id && s.yearId === yearId,
  );
  const allRows = attendanceRows(data, yearId, day);
  const groups = data.sections.filter((s) => s.yearId === yearId);
  const members = (id: string) => allRows.filter((row) => row.placement?.sectionId === id);
  const navigate = (nextLevel?: Level, nextGrade?: string, nextSection?: string) => {
    const query = new URLSearchParams();
    if (nextLevel) query.set('nivel', nextLevel);
    if (nextGrade) query.set('grado', nextGrade);
    if (nextSection) query.set('salon', nextSection);
    setStatus('Todos');
    setParams(query);
  };
  const roomRows = section ? members(section.id) : [];
  const visibleRows = roomRows.filter((row) => status === 'Todos' || row.status === status);
  const Meta = level ? levelMeta[level] : undefined;
  const StageIcon = Meta?.Icon || GraduationCap;
  return (
    <div className="classrooms-page">
      {(level || grade) && (
        <div className="academic-breadcrumb">
          <button onClick={() => navigate()}>Todos los niveles</button>
          <ChevronRight size={14} aria-hidden="true" />
          {level && <button onClick={() => navigate(level)}>{level}</button>}
          {grade && (
            <>
              <ChevronRight size={14} aria-hidden="true" />
              <button onClick={() => navigate(level, grade.id)}>{grade.name}</button>
            </>
          )}
          {section && (
            <>
              <ChevronRight size={14} aria-hidden="true" />
              <span>Salón {section.name}</span>
            </>
          )}
        </div>
      )}
      {!level && (
        <>
          <div className="classrooms-welcome">
            <div>
              <h2>Un colegio, muchas historias.</h2>
              <p>Elige un nivel para consultar sus salones y la asistencia de sus estudiantes.</p>
            </div>
            <span className="classrooms-year">
              <GraduationCap size={19} aria-hidden="true" />
              {data.years.find((y) => y.id === yearId)?.name}
            </span>
          </div>
          <div className="level-portals" role="group" aria-label="Niveles educativos">
            {levels.map((item) => {
              const { Icon, subtitle, tone } = levelMeta[item],
                grades = data.grades.filter((g) => g.level === item),
                rooms = groups.filter((s) => grades.some((g) => g.id === s.gradeId));
              const pupils = allRows.filter((row) =>
                rooms.some((s) => s.id === row.placement?.sectionId),
              );
              return (
                <button
                  key={item}
                  className={`level-portal tone-${tone}`}
                  onClick={() => navigate(item)}
                >
                  <span className="level-portal-top">
                    <span className="level-portal-icon">
                      <Icon size={36} strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <ArrowUpRight size={22} aria-hidden="true" />
                  </span>
                  <strong>{item}</strong>
                  <span className="level-portal-description">{subtitle}</span>
                  <span className="level-portal-stats">
                    <span>
                      <DoorOpen size={15} aria-hidden="true" />
                      {rooms.length} salones
                    </span>
                    <span>
                      <Users size={15} aria-hidden="true" />
                      {pupils.length} estudiantes
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {level && !section && (
        <>
          <div className={`academic-stage-heading tone-${Meta!.tone}`}>
            <span className="stage-icon">
              <StageIcon size={28} aria-hidden="true" />
            </span>
            <div>
              <h2>{grade ? `${level} · ${grade.name}` : level}</h2>
              <p>
                {grade
                  ? 'Selecciona el salón que quieres consultar.'
                  : 'Selecciona una edad o grado para ver sus salones.'}
              </p>
            </div>
            <button
              className="school-button secondary"
              onClick={() => (grade ? navigate(level) : navigate())}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Volver
            </button>
          </div>
          {!grade ? (
            <div className="grade-grid">
              {data.grades
                .filter((g) => g.level === level)
                .map((g) => {
                  const rooms = groups.filter((s) => s.gradeId === g.id),
                    pupils = allRows.filter((row) =>
                      rooms.some((s) => s.id === row.placement?.sectionId),
                    );
                  return (
                    <button
                      key={g.id}
                      className={`grade-card tone-${Meta!.tone}`}
                      onClick={() => navigate(level, g.id)}
                    >
                      <span className="grade-card-title">
                        {g.name}
                        {level !== 'Inicial' && <small>grado</small>}
                      </span>
                      <span className="grade-card-counts">
                        <span>{rooms.length} salones</span>
                        <span>{pupils.length} estudiantes</span>
                      </span>
                      <ChevronRight size={20} aria-hidden="true" />
                    </button>
                  );
                })}
            </div>
          ) : (
            <>
              <div className="classroom-grid">
                {groups
                  .filter((s) => s.gradeId === grade.id)
                  .map((s) => {
                    const pupils = members(s.id),
                      marked = pupils.filter((row) => row.mark).length,
                      percent = pupils.length ? Math.round((marked / pupils.length) * 100) : 0;
                    return (
                      <button
                        key={s.id}
                        className={`classroom-card tone-${Meta!.tone}`}
                        onClick={() => navigate(level, grade.id, s.id)}
                      >
                        <span className="classroom-card-top">
                          <span className="classroom-letter">{s.name}</span>
                          <ArrowUpRight size={19} aria-hidden="true" />
                        </span>
                        <h3>
                          {level === 'Inicial' ? grade.name : `${grade.name} grado`} · Salón{' '}
                          {s.name}
                        </h3>
                        <span className="classroom-population">
                          <Users size={15} aria-hidden="true" />
                          {pupils.length} estudiantes
                        </span>
                        <span className="classroom-progress">
                          <span style={{ width: `${percent}%` }} />
                        </span>
                        <span className="classroom-card-foot">
                          <span>
                            <CheckCheck size={14} aria-hidden="true" />
                            {marked} con ingreso
                          </span>
                          <span>{percent}%</span>
                        </span>
                      </button>
                    );
                  })}
              </div>
              {!groups.some((s) => s.gradeId === grade.id) && (
                <Empty>No hay salones registrados para este grado en el año seleccionado.</Empty>
              )}
            </>
          )}
        </>
      )}
      {section && grade && (
        <>
          <div className={`room-roster-heading tone-${Meta!.tone}`}>
            <span className="classroom-letter">{section.name}</span>
            <div>
              <h2>
                {level} · {grade.name} · Salón {section.name}
              </h2>
              <p>
                {roomRows.length} estudiantes · {roomRows.filter((row) => row.mark).length} con
                ingreso
              </p>
            </div>
            <button className="school-button secondary" onClick={() => navigate(level, grade.id)}>
              <ArrowLeft size={15} aria-hidden="true" />
              Ver salones
            </button>
          </div>
          <Panel title="Asistencia del salón">
            <div className="segmented-tabs" role="group" aria-label="Estado de asistencia">
              {['Todos', 'Puntual', 'Tardanza', 'Sin marca'].map((value) => (
                <button
                  key={value}
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                >
                  {value}
                  <span>
                    {value === 'Todos'
                      ? roomRows.length
                      : roomRows.filter((row) => row.status === value).length}
                  </span>
                </button>
              ))}
            </div>
            <DataTable heads={['Estudiante', 'Estado', 'Hora de ingreso', 'Acciones']}>
              {visibleRows.map((row) => (
                <tr key={row.enrollment.id}>
                  <td>
                    <Person name={row.student.name} code={row.student.code} />
                  </td>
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
                  <td>
                    {row.mark ? (
                      <button className="school-link" onClick={() => setTrace(row.mark!)}>
                        Ver ingreso
                      </button>
                    ) : (
                      <button
                        className="school-link"
                        onClick={() => setManualStudent(row.student.id)}
                      >
                        <Plus size={14} aria-hidden="true" />
                        Registrar ingreso
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
            {!visibleRows.length && (
              <Empty>No hay estudiantes con este estado en la fecha seleccionada.</Empty>
            )}
          </Panel>
        </>
      )}
      {manualStudent && (
        <ManualEntryDialog studentId={manualStudent} onClose={() => setManualStudent(null)} />
      )}
      {trace && <MarkTrace mark={trace} onClose={() => setTrace(null)} />}
    </div>
  );
}
