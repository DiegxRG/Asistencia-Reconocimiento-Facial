import { useSchool } from '../../../app/providers/SchoolProvider';
import { Field, FormDialog, textValue as v } from '../../../shared/ui/SchoolUI';
import { localInstant } from '../../../shared/school/types';
import { attendanceRows } from '../domain/attendanceRows';
import { manualMark } from '../domain/ingress';

export function ManualEntryDialog({
  onClose,
  studentId,
}: {
  onClose: () => void;
  studentId?: string;
}) {
  const { data, yearId, day, run } = useSchool();
  const rows = attendanceRows(data, yearId, day);
  return (
    <FormDialog
      title="Registrar ingreso manual"
      onClose={onClose}
      submit="Registrar ingreso"
      onSubmit={(f) =>
        run(
          (d) => manualMark(d, v(f, 'student'), localInstant(day, v(f, 'time')), v(f, 'reason')),
          'Ingreso registrado.',
        )
      }
    >
      <Field label="Estudiante">
        <select name="student" required defaultValue={studentId || ''}>
          <option value="">Seleccionar estudiante</option>
          {rows.map((row) => (
            <option key={row.student.id} value={row.student.id}>
              {row.student.code} · {row.student.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Hora de ingreso">
        <input name="time" type="time" required defaultValue="08:00" />
      </Field>
      <Field label="Motivo del registro manual">
        <textarea name="reason" required maxLength={180} />
      </Field>
    </FormDialog>
  );
}
