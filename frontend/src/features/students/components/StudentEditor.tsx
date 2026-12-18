import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, IdCard, UserRound } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { today, type DocumentType, type Student } from '../../../shared/school/types';
import { Field, textValue as v } from '../../../shared/ui/SchoolUI';
import { Dialog } from '../../../shared/ui/Dialog';
import { saveStudent } from '../../management/domain/registry';

export function StudentEditorForm({
  student,
  onSaved,
  onCancel,
}: {
  student?: Student;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const { run } = useSchool();
  const [documentType, setDocumentType] = useState<DocumentType | ''>(student?.documentType || ''),
    [documentNumber, setDocumentNumber] = useState(student?.documentNumber || ''),
    [error, setError] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    let id = '',
      failure = '';
    const saved = run(
      (d) => {
        try {
          id = saveStudent(d, student?.id, v(form, 'code'), v(form, 'name'), {
            documentType: documentType || undefined,
            documentNumber: documentNumber || undefined,
            birthDate: v(form, 'birthDate') || undefined,
          });
        } catch (cause) {
          failure = cause instanceof Error ? cause.message : 'Revisa los datos del estudiante.';
          throw cause;
        }
      },
      student ? 'Estudiante actualizado.' : 'Estudiante registrado.',
    );
    if (saved) onSaved(id);
    else setError(failure || 'No se pudo guardar. Revisa el aviso e inténtalo de nuevo.');
  }
  return (
    <form
      className="school-form student-editor-form"
      onSubmit={submit}
      autoComplete="off"
      onChange={() => setError('')}
    >
      <div className="student-form-section-title">
        <UserRound size={17} aria-hidden="true" />
        Datos del estudiante
      </div>
      <Field label="Código institucional">
        <input
          name="code"
          required
          maxLength={40}
          defaultValue={student?.code}
          spellCheck={false}
        />
      </Field>
      <Field label="Nombre completo">
        <input name="name" required maxLength={180} defaultValue={student?.name} />
      </Field>
      <div className="student-form-section-title">
        <IdCard size={17} aria-hidden="true" />
        Identificación
      </div>
      <div className="student-document-fields">
        <Field label="Tipo de documento">
          <select
            name="documentType"
            value={documentType}
            onChange={(event) => {
              setDocumentType(event.target.value as DocumentType | '');
              setDocumentNumber('');
            }}
          >
            <option value="">Sin documento registrado</option>
            <option value="DNI">DNI</option>
            <option value="CE">Carné de extranjería</option>
            <option value="PASAPORTE">Pasaporte</option>
          </select>
        </Field>
        <Field label="Número de documento">
          <input
            name="documentNumber"
            value={documentNumber}
            onChange={(event) => setDocumentNumber(event.target.value)}
            required={Boolean(documentType)}
            disabled={!documentType}
            inputMode={documentType === 'DNI' ? 'numeric' : 'text'}
            maxLength={documentType === 'DNI' ? 8 : 24}
            pattern={documentType === 'DNI' ? '[0-9]{8}' : undefined}
            title={documentType === 'DNI' ? '8 dígitos, sin espacios.' : undefined}
            spellCheck={false}
            placeholder={documentType ? 'Escribe el documento…' : 'Selecciona un tipo…'}
          />
        </Field>
      </div>
      <Field label="Fecha de nacimiento (opcional)">
        <input type="date" name="birthDate" max={today()} defaultValue={student?.birthDate} />
      </Field>
      {error && (
        <p ref={errorRef} role="alert" tabIndex={-1} className="form-error">
          {error}
        </p>
      )}
      <div className="school-actions">
        <button type="button" className="school-button secondary" onClick={onCancel}>
          Cancelar
        </button>
        <button className="school-button">
          <Check size={16} aria-hidden="true" />
          Guardar estudiante
        </button>
      </div>
    </form>
  );
}

export function StudentEditorDialog({
  student,
  onSaved,
  onClose,
}: {
  student?: Student;
  onSaved: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Dialog titleId="student-editor-title" onClose={onClose}>
      <span className="dialog-symbol">
        <UserRound size={23} aria-hidden="true" />
      </span>
      <h2 id="student-editor-title">{student ? 'Editar estudiante' : 'Registrar estudiante'}</h2>
      <StudentEditorForm student={student} onSaved={onSaved} onCancel={onClose} />
    </Dialog>
  );
}
