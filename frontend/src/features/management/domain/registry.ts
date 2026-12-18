import {
  audit,
  requireText,
  requireDate,
  uid,
  today,
  type DocumentType,
  type Student,
  type SchoolData,
} from '../../../shared/school/types';

export type StudentDetails = Pick<Student, 'documentType' | 'documentNumber' | 'birthDate'>;
export function saveStudent(
  data: SchoolData,
  id: string | undefined,
  code: string,
  name: string,
  details?: StudentDetails,
) {
  const schoolCode = requireText(code, 'código institucional'),
    fullName = requireText(name, 'nombre');
  const existing = id ? data.students.find((student) => student.id === id) : undefined;
  if (id && !existing) throw new Error('Estudiante no encontrado.');
  const profile: StudentDetails = details ?? existing ?? {};
  const documentType = profile.documentType;
  const documentNumber =
    profile.documentNumber?.trim().replace(/\s+/g, '').toUpperCase() || undefined;
  const birthDate = profile.birthDate || undefined;
  if (documentType && !(['DNI', 'CE', 'PASAPORTE'] as DocumentType[]).includes(documentType))
    throw new Error('Selecciona un tipo de documento válido.');
  if (Boolean(documentType) !== Boolean(documentNumber))
    throw new Error('Completa el tipo y número de documento, o deja ambos sin registrar.');
  if (documentType === 'DNI' && !/^\d{8}$/.test(documentNumber!))
    throw new Error('El DNI debe contener 8 dígitos.');
  if (documentNumber && !/^[A-Z0-9-]{1,24}$/.test(documentNumber))
    throw new Error('El documento admite hasta 24 letras, números o guiones.');
  if (birthDate) {
    requireDate(birthDate);
    if (birthDate > today()) throw new Error('La fecha de nacimiento no puede ser futura.');
  }
  if (
    documentNumber &&
    data.students.some(
      (student) =>
        student.id !== id &&
        student.documentType === documentType &&
        student.documentNumber?.replace(/\s+/g, '').toUpperCase() === documentNumber,
    )
  )
    throw new Error(
      'Ya existe un estudiante con ese documento. Búscalo antes de crear otro registro.',
    );
  if (data.students.some((s) => s.id !== id && s.code.toLowerCase() === schoolCode.toLowerCase()))
    throw new Error('Ese código ya pertenece a otro estudiante.');
  const now = new Date().toISOString();
  const extra = { documentType, documentNumber, birthDate, updatedAt: now };
  if (id) {
    const student = existing!;
    const before = `${student.code}: ${student.name}`;
    student.code = schoolCode;
    student.name = fullName;
    Object.assign(student, extra);
    audit(data, 'Actualizar estudiante', id, `${before} → ${schoolCode}: ${fullName}`);
    return id;
  } else {
    const person: Student = {
      id: uid(),
      code: schoolCode,
      name: fullName,
      ...extra,
      createdAt: now,
    };
    data.students.push(person);
    audit(data, 'Registrar estudiante', person.id, `${schoolCode}: ${fullName}`);
    return person.id;
  }
}
export function removeStudent(data: SchoolData, id: string, reason: string) {
  const explanation = requireText(reason, 'motivo');
  if (
    data.enrollments.some((e) => e.studentId === id) ||
    data.identities.some((l) => l.studentId === id)
  )
    throw new Error(
      'El estudiante tiene matrículas o identidades asociadas. Conserva su historial y gestiona la vigencia de su matrícula.',
    );
  const student = data.students.find((s) => s.id === id);
  if (!student) throw new Error('Estudiante no encontrado.');
  data.students = data.students.filter((s) => s.id !== id);
  audit(data, 'Eliminar registro sin asociaciones', id, `${student.code}. ${explanation}`);
}
export function withdrawEnrollment(data: SchoolData, id: string, date: string, reason: string) {
  requireDate(date);
  const explanation = requireText(reason, 'motivo');
  const enrollment = data.enrollments.find((e) => e.id === id);
  if (!enrollment || date <= enrollment.from || date >= enrollment.until)
    throw new Error('El retiro debe ser posterior al alta y anterior al fin de vigencia.');
  if (data.marks.some((m) => m.enrollmentId === id && !m.voided && m.date >= date))
    throw new Error(
      'Hay marcas desde la fecha de retiro. Revisa esas marcas antes de cambiar la vigencia.',
    );
  const placements = data.placements.filter((p) => p.enrollmentId === id);
  if (placements.some((p) => p.from >= date))
    throw new Error(
      'Hay traslados desde esa fecha. Revisa las asignaciones antes de retirar la matrícula.',
    );
  enrollment.until = date;
  placements.forEach((p) => {
    if (p.until > date) p.until = date;
  });
  audit(data, 'Retirar matrícula', id, `Sin vigencia desde ${date}. ${explanation}`);
}
