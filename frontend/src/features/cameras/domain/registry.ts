import { audit, requireText, uid, type SchoolData } from '../../../shared/school/types';

export function addCamera(data: SchoolData, id: string, name: string, location: string) {
  const code = requireText(id, 'ID de cámara');
  if (data.cameras.some((c) => c.id === code)) throw new Error('Ese ID de cámara ya existe.');
  data.cameras.push({
    id: code,
    name: requireText(name, 'nombre'),
    location: requireText(location, 'ubicación'),
    enabled: true,
  });
  audit(data, 'Registrar cámara', code, location);
}
export function linkIdentity(
  data: SchoolData,
  externalRef: string,
  studentId: string,
  reason: string,
) {
  const ref = requireText(externalRef, 'referencia externa'),
    explanation = requireText(reason, 'motivo');
  if (!data.students.some((s) => s.id === studentId)) throw new Error('Alumno no encontrado.');
  if (data.identities.some((l) => l.externalRef === ref))
    throw new Error(
      'La referencia ya tiene una asociación. Revisa la existente antes de reutilizarla.',
    );
  data.identities.push({ id: uid(), externalRef: ref, studentId });
  audit(data, 'Asociar identidad', ref, `${studentId}. ${explanation}`);
}
export function unlinkIdentity(data: SchoolData, id: string, reason: string) {
  const explanation = requireText(reason, 'motivo');
  const link = data.identities.find((l) => l.id === id);
  if (!link) throw new Error('Asociación no encontrada.');
  data.identities = data.identities.filter((l) => l.id !== id);
  audit(
    data,
    'Retirar asociación',
    link.externalRef,
    `${link.studentId}. ${explanation}. No modifica marcas anteriores.`,
  );
}
