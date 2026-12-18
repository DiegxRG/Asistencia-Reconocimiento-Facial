import { useMemo, useRef, type KeyboardEvent } from 'react';
import { Check, ChevronRight, LoaderCircle, Search, UserPlus, Users, X } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import type { Student } from '../../../shared/school/types';
import { Person } from '../../../shared/ui/SchoolPrimitives';
import { Badge } from '../../../shared/ui/SchoolUI';
import { createLocalStudentSearchSource } from '../data/studentSearch';
import { useStudentSearch } from '../hooks/useStudentSearch';

export function StudentLookup({
  query,
  onQueryChange,
  selected,
  onSelect,
  onRegister,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  selected?: Student;
  onSelect: (id: string | null) => void;
  onRegister: () => void;
}) {
  const { data, yearId } = useSchool();
  const source = useMemo(() => createLocalStudentSearchSource(data), [data]);
  const { result, pending, error, retry } = useStudentSearch(source, query, yearId, !selected);
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLUListElement>(null);
  const year = data.years.find((item) => item.id === yearId)?.name;
  const available = result?.items.filter((item) => !item.enrollmentId) || [];
  function inputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      list.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!pending && available.length) onSelect(available[0].student.id);
    }
  }
  return (
    <section className="enrollment-student-picker" aria-label="Seleccionar estudiante">
      <div className="enrollment-section-heading">
        <span>
          <Users size={18} aria-hidden="true" />
          Estudiante
        </span>
        <button type="button" className="school-link" onClick={onRegister}>
          <UserPlus size={15} aria-hidden="true" />
          Registrar estudiante
        </button>
      </div>
      {selected ? (
        <div className="selected-student-card">
          <span className="selected-student-check">
            <Check size={18} aria-hidden="true" />
          </span>
          <Person name={selected.name} code={selected.code} />
          {selected.documentNumber && (
            <span className="selected-document">
              {selected.documentType} {selected.documentNumber}
            </span>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label="Cambiar estudiante"
            onClick={() => {
              onSelect(null);
              onQueryChange('');
            }}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <label className="student-lookup-input">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Buscar estudiante</span>
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={inputKey}
              placeholder="Nombre, código o documento…"
              autoComplete="off"
            />
            {pending && <LoaderCircle className="spin" size={17} aria-hidden="true" />}
          </label>
          <div className="student-lookup-caption">
            <span>{query.trim() ? 'Coincidencias' : 'Últimos registros disponibles'}</span>
            <span role="status" aria-live="polite">
              {pending ? 'Buscando…' : result ? `${result.items.length} resultados` : ''}
            </span>
          </div>
          {error ? (
            <div className="student-lookup-empty" role="alert">
              <p>{error}</p>
              <button type="button" className="school-link" onClick={retry}>
                Volver a buscar
              </button>
            </div>
          ) : (
            <ul
              className="student-lookup-results"
              ref={list}
              aria-busy={pending}
              aria-label="Resultados de estudiantes"
            >
              {result?.items.map(({ student, enrollmentId }) => (
                <li key={student.id}>
                  <button
                    type="button"
                    className="student-lookup-result"
                    disabled={Boolean(enrollmentId)}
                    aria-label={`Seleccionar a ${student.name}, ${student.code}`}
                    onClick={() => onSelect(student.id)}
                    onKeyDown={(event) => {
                      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
                      event.preventDefault();
                      const buttons = Array.from(
                          list.current?.querySelectorAll<HTMLButtonElement>(
                            'button:not(:disabled)',
                          ) || [],
                        ),
                        position = buttons.indexOf(event.currentTarget),
                        next =
                          event.key === 'ArrowDown' ? buttons[position + 1] : buttons[position - 1];
                      if (next) next.focus();
                      else if (event.key === 'ArrowUp') input.current?.focus();
                    }}
                  >
                    <Person name={student.name} code={student.code} />
                    <span className="lookup-result-detail">
                      {enrollmentId ? (
                        <Badge>Ya tiene matrícula en {year}</Badge>
                      ) : student.documentNumber ? (
                        `${student.documentType} ${student.documentNumber}`
                      ) : (
                        ''
                      )}
                    </span>
                    {!enrollmentId && <ChevronRight size={17} aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!pending && !error && !result?.items.length && (
            <div className="student-lookup-empty">
              <Users size={23} aria-hidden="true" />
              <p>
                {query.trim()
                  ? 'No encontramos coincidencias. Prueba otro nombre, código o documento.'
                  : `No hay estudiantes pendientes de matrícula en ${year}.`}
              </p>
              <button type="button" className="school-link" onClick={onRegister}>
                Registrar un nuevo estudiante
              </button>
            </div>
          )}
          {result?.hasMore && (
            <p className="student-lookup-more">
              {query.trim()
                ? 'Hay más coincidencias. Completa el nombre o código para precisar.'
                : 'Busca por nombre, código o documento para encontrar otros estudiantes.'}
            </p>
          )}
        </>
      )}
    </section>
  );
}
