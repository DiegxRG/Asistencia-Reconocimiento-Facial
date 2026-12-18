import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoData } from '../../../shared/school/seed';
import { upgradePresentation } from '../../../shared/school/upgrade';
import {
  allPermissions,
  permissionsFor,
  savePermissions,
  saveUser,
  togglePermission,
} from './access';
import { saveStudent, removeStudent, withdrawEnrollment } from '../../management/domain/registry';
import { localInstant, type SchoolData } from '../../../shared/school/types';
import { manualMark } from '../../attendance/domain/ingress';

let data: SchoolData;
beforeEach(() => {
  data = upgradePresentation(createDemoData());
});
describe('administración del colegio', () => {
  it('crea y edita estudiantes sin permitir códigos duplicados', () => {
    saveStudent(data, undefined, 'ALU-1', 'Ana');
    const student = data.students.at(-1)!;
    saveStudent(data, student.id, 'ALU-2', 'Ana María');
    expect(student.code).toBe('ALU-2');
    expect(() => saveStudent(data, undefined, 'alu-2', 'Otra alumna')).toThrow(/ya pertenece/);
    removeStudent(data, student.id, 'Registro duplicado');
    expect(data.students.some((s) => s.id === student.id)).toBe(false);
    expect(() => removeStudent(data, 'student-0', 'No borrar historial')).toThrow(/historial/);
  });
  it('retira una matrícula conservando los intervalos previos', () => {
    const date = `${data.years[0].name}-06-01`;
    withdrawEnrollment(data, 'enrollment-0', date, 'Retiro solicitado');
    expect(data.enrollments[0].until).toBe(date);
    expect(data.placements.find((p) => p.enrollmentId === 'enrollment-0')?.until).toBe(date);
    expect(data.enrollments).toHaveLength(9);
    expect(data.audit[0].action).toBe('Retirar matrícula');
  });
  it('rechaza un retiro con marcas posteriores', () => {
    const year = data.years[0].name;
    const date = `${year}-06-03`;
    data.calendar.push({
      id: 'test',
      sectionId: 'section-0-A',
      date,
      scheduleId: 'schedule-2',
      reason: 'Prueba',
    });
    manualMark(data, 'student-0', localInstant(date, '08:00'), 'Verificado');
    expect(() => withdrawEnrollment(data, 'enrollment-0', `${year}-06-01`, 'Retiro')).toThrow(
      /Hay marcas/,
    );
  });
});
describe('usuarios y capacidades', () => {
  it('rechaza registro y exportación sin sus permisos de consulta', () => {
    expect(() => savePermissions(data, 'Operador', ['asistencia.manual'])).toThrow(
      /consultar asistencia/,
    );
    expect(() => savePermissions(data, 'Consulta', ['reportes.exportar'])).toThrow(
      /consultar reportes/,
    );
  });
  it('ajusta permisos relacionados sin modificar la selección anterior', () => {
    const original: ['salones.ver'] = ['salones.ver'];
    const enabled = togglePermission(original, 'revision.resolver', true);
    expect(enabled).toEqual(
      expect.arrayContaining(['salones.ver', 'revision.ver', 'revision.resolver']),
    );
    expect(original).toEqual(['salones.ver']);
    const removed = togglePermission(enabled, 'revision.ver', false);
    expect(removed).not.toContain('revision.resolver');
    expect(removed).not.toContain('revision.ver');
  });
  it('valida correo único y conserva al menos un administrador activo', () => {
    saveUser(data, {
      name: 'Secretaría',
      email: 'secretaria@trener.example',
      role: 'Operador',
      active: true,
    });
    expect(data.users).toHaveLength(4);
    expect(() =>
      saveUser(data, {
        name: 'Otra',
        email: 'SECRETARIA@trener.example',
        role: 'Consulta',
        active: true,
      }),
    ).toThrow(/ya está registrado/);
    const admin = data.users.find((user) => user.role === 'Administrador')!;
    expect(() => saveUser(data, { ...admin, active: false })).toThrow(/administrador activo/);
    expect(() => saveUser(data, { ...admin, role: 'Consulta' })).toThrow(/administrador activo/);
  });
  it('permite reemplazar al administrador si existe otro activo', () => {
    saveUser(data, {
      name: 'Dirección',
      email: 'director@trener.example',
      role: 'Administrador',
      active: true,
    });
    const admin = data.users[0];
    saveUser(data, { ...admin, active: false });
    expect(data.users.filter((u) => u.active && u.role === 'Administrador')).toHaveLength(1);
  });
  it('persiste permisos por rol sin modificar el rol administrador', () => {
    savePermissions(data, 'Consulta', [
      'asistencia.ver',
      'salones.ver',
      'reportes.ver',
      'reportes.exportar',
    ]);
    expect(permissionsFor(data, 'Consulta')).toContain('reportes.exportar');
    expect(permissionsFor(data, 'Administrador')).toHaveLength(allPermissions.length);
    expect(() => savePermissions(data, 'Administrador', [])).toThrow(/todos los permisos/);
    expect(() => savePermissions(data, 'Operador', ['revision.resolver'])).toThrow(
      /consultar revisión/,
    );
  });
  it('actualiza solo las etiquetas conocidas del catálogo inicial', () => {
    const person = data.students[0];
    person.name = 'Nombre personalizado';
    const initial = data.students.map((s) => s.id);
    upgradePresentation(data);
    expect(data.students[0].name).toBe('Nombre personalizado');
    expect(data.students.map((s) => s.id)).toEqual(initial);
  });
});
