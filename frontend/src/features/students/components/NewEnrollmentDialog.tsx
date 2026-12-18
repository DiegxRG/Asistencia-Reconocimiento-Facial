import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, BookUser, Check, UserPlus } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { Dialog } from '../../../shared/ui/Dialog';
import { Field } from '../../../shared/ui/SchoolUI';
import { enroll } from '../../organization/domain/academic';
import { EnrollmentRoomPicker } from './EnrollmentRoomPicker';
import { StudentEditorForm } from './StudentEditor';
import { StudentLookup } from './StudentLookup';

export function NewEnrollmentDialog({ onClose }: { onClose: () => void }) {
  const { data, yearId, day, run } = useSchool();
  const year = data.years.find((item) => item.id === yearId)!;
  const [mode, setMode] = useState<'enrollment' | 'student'>('enrollment'),
    [studentId, setStudentId] = useState<string | null>(null),
    [sectionId, setSectionId] = useState(''),
    [query, setQuery] = useState(''),
    [from, setFrom] = useState(day >= year.start && day < year.until ? day : year.start),
    [error, setError] = useState('');
  const student = data.students.find((item) => item.id === studentId);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, [mode]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId) {
      setError('Selecciona un estudiante o registra uno nuevo.');
      return;
    }
    if (!sectionId) {
      setError('Selecciona el nivel, grado o edad y salón.');
      return;
    }
    let failure = '';
    const saved = run((d) => {
      try {
        if (!d.students.some((item) => item.id === studentId))
          throw new Error('El estudiante ya no está disponible. Vuelve a buscarlo.');
        if (d.sections.find((item) => item.id === sectionId)?.yearId !== yearId)
          throw new Error('Selecciona un salón del año lectivo actual.');
        enroll(d, { code: '', name: '', existingId: studentId }, sectionId, from);
      } catch (cause) {
        failure = cause instanceof Error ? cause.message : 'Revisa los datos de la matrícula.';
        throw cause;
      }
    }, 'Matrícula registrada.');
    if (saved) onClose();
    else setError(failure || 'No se pudo guardar. Revisa el aviso e inténtalo de nuevo.');
  }
  return (
    <Dialog titleId="new-enrollment-title" onClose={onClose} size="wide">
      <div className="enrollment-dialog-heading">
        <span className="dialog-symbol">
          {mode === 'student' ? (
            <UserPlus size={23} aria-hidden="true" />
          ) : (
            <BookUser size={23} aria-hidden="true" />
          )}
        </span>
        <div>
          <h2 id="new-enrollment-title" ref={headingRef} tabIndex={-1}>
            {mode === 'student' ? 'Registrar estudiante' : 'Nueva matrícula'}
          </h2>
          <span className="enrollment-year-label">Año lectivo {year.name}</span>
        </div>
      </div>
      {mode === 'student' ? (
        <div className="enrollment-inline-registration">
          <button
            type="button"
            className="school-link enrollment-back"
            onClick={() => setMode('enrollment')}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Volver a matrícula
          </button>
          <StudentEditorForm
            onCancel={() => setMode('enrollment')}
            onSaved={(id) => {
              setStudentId(id);
              setQuery('');
              setError('');
              setMode('enrollment');
            }}
          />
        </div>
      ) : (
        <form
          className="school-form enrollment-form"
          onSubmit={submit}
          autoComplete="off"
          onChange={() => setError('')}
        >
          <StudentLookup
            query={query}
            onQueryChange={setQuery}
            selected={student}
            onSelect={setStudentId}
            onRegister={() => setMode('student')}
          />
          <EnrollmentRoomPicker value={sectionId} onChange={setSectionId} date={from} />
          <div className="enrollment-effective-date">
            <Field label="Vigente desde">
              <input
                name="from"
                type="date"
                required
                min={year.start}
                max={`${year.name}-12-31`}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </Field>
          </div>
          {error && (
            <p ref={errorRef} className="form-error" role="alert" tabIndex={-1}>
              {error}
            </p>
          )}
          <div className="school-actions">
            <button type="button" className="school-button secondary" onClick={onClose}>
              Cancelar
            </button>
            <button className="school-button">
              <Check size={16} aria-hidden="true" />
              Guardar matrícula
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
