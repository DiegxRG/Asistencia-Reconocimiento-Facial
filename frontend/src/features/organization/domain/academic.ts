import {
  audit,
  inPeriod,
  requireText,
  requireDate,
  uid,
  type SchoolData,
  type Level,
} from '../../../shared/school/types';

export function addYear(data: SchoolData, name: string) {
  if (!/^20\d{2}$/.test(name)) throw new Error('Usa un año entre 2000 y 2099.');
  if (data.years.some((y) => y.name === name)) throw new Error('Ese año ya existe.');
  data.years.push({ id: uid(), name, start: `${name}-01-01`, until: `${Number(name) + 1}-01-01` });
  audit(data, 'Crear año', name, 'Catálogo académico');
}
export function addGrade(data: SchoolData, level: Level, name: string) {
  const label = requireText(name, 'grado');
  if (data.grades.some((g) => g.level === level && g.name.toLowerCase() === label.toLowerCase()))
    throw new Error('Ese grado ya existe en el nivel.');
  data.grades.push({ id: uid(), level, name: label });
  audit(data, 'Crear grado', label, level);
}
export function addSection(data: SchoolData, yearId: string, gradeId: string, name: string) {
  const label = requireText(name, 'sección');
  if (!data.years.some((y) => y.id === yearId) || !data.grades.some((g) => g.id === gradeId))
    throw new Error('Selecciona año y grado válidos.');
  if (
    data.sections.some(
      (s) =>
        s.yearId === yearId &&
        s.gradeId === gradeId &&
        s.name.toLowerCase() === label.toLowerCase(),
    )
  )
    throw new Error('La sección ya existe en ese grado y año.');
  data.sections.push({ id: uid(), yearId, gradeId, name: label });
  audit(data, 'Crear sección', label, `${yearId} / ${gradeId}`);
}
export function enroll(
  data: SchoolData,
  student: { code: string; name: string; existingId?: string },
  sectionId: string,
  from: string,
) {
  requireDate(from);
  const section = data.sections.find((s) => s.id === sectionId);
  const year = data.years.find((y) => y.id === section?.yearId);
  if (!section || !year || from < year.start || from >= year.until)
    throw new Error('La fecha debe estar dentro del año de la sección.');
  let person = data.students.find((s) => s.id === student.existingId);
  if (!student.existingId) {
    const code = requireText(student.code, 'código');
    if (data.students.some((s) => s.code.toLowerCase() === code.toLowerCase()))
      throw new Error('El código ya existe. Usa la opción de estudiante existente.');
    person = { id: uid(), code, name: requireText(student.name, 'nombre') };
    data.students.push(person);
  }
  if (!person) throw new Error('Estudiante no encontrado.');
  if (data.enrollments.some((e) => e.studentId === person!.id && e.yearId === year.id))
    throw new Error('El estudiante ya tiene una matrícula en ese año.');
  const enrollment = { id: uid(), studentId: person.id, yearId: year.id, from, until: year.until };
  data.enrollments.push(enrollment);
  data.placements.push({
    id: uid(),
    enrollmentId: enrollment.id,
    sectionId,
    from,
    until: year.until,
  });
  audit(data, 'Matricular', person.code, `Desde ${from} en sección ${sectionId}`);
}
export function transfer(
  data: SchoolData,
  enrollmentId: string,
  sectionId: string,
  from: string,
  reason: string,
) {
  requireDate(from);
  const explanation = requireText(reason, 'motivo');
  const enrollment = data.enrollments.find((e) => e.id === enrollmentId);
  const section = data.sections.find((s) => s.id === sectionId);
  if (
    !enrollment ||
    !section ||
    section.yearId !== enrollment.yearId ||
    !inPeriod(from, enrollment)
  )
    throw new Error('Selecciona una sección del mismo año y una fecha vigente.');
  const latest = data.placements
    .filter((p) => p.enrollmentId === enrollmentId)
    .sort((a, b) => b.from.localeCompare(a.from))[0];
  if (!latest || from <= latest.from || from >= latest.until || latest.sectionId === sectionId)
    throw new Error('El traslado debe ser posterior a la última asignación y hacia otra sección.');
  if (data.sections.find((s) => s.id === latest.sectionId)?.gradeId !== section.gradeId)
    throw new Error(
      'Este flujo permite cambiar de sección dentro del mismo grado. Un cambio de grado requiere otro procedimiento.',
    );
  if (data.marks.some((m) => m.enrollmentId === enrollmentId && !m.voided && m.date >= from))
    throw new Error(
      'Hay marcas desde esa fecha. Revisa y anula las afectadas antes de cambiar su contexto.',
    );
  const until = latest.until;
  latest.until = from;
  data.placements.push({ id: uid(), enrollmentId, sectionId, from, until });
  audit(
    data,
    'Trasladar sección',
    enrollmentId,
    `${latest.sectionId} → ${sectionId} desde ${from}. ${explanation}`,
  );
}
