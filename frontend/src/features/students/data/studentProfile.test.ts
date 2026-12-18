import { describe, expect, it } from 'vitest';
import { createDemoData } from '../../../shared/school/seed';
import { saveStudent } from '../../management/domain/registry';

describe('ficha de estudiante', () => {
  it('admite estudiantes sin documento y mantiene separados código y documento', () => {
    const data = createDemoData();
    const id = saveStudent(data, undefined, 'ALU-100', 'Diego Ramos');
    expect(data.students.find((student) => student.id === id)).toMatchObject({
      code: 'ALU-100',
      name: 'Diego Ramos',
    });
    expect(data.students.find((student) => student.id === id)?.documentNumber).toBeUndefined();
    const documented = saveStudent(data, undefined, 'ALU-101', 'Ana Ramos', {
      documentType: 'DNI',
      documentNumber: '01234567',
      birthDate: '2015-02-01',
    });
    saveStudent(data, documented, 'ALU-101', 'Ana María Ramos');
    expect(data.students.find((student) => student.id === documented)).toMatchObject({
      documentNumber: '01234567',
      birthDate: '2015-02-01',
    });
  });
  it('rechaza documentos incompletos, DNI inválido y fecha de nacimiento futura', () => {
    const data = createDemoData();
    expect(() => saveStudent(data, undefined, 'A1', 'Ana', { documentType: 'DNI' })).toThrow(
      /tipo y número/,
    );
    expect(() =>
      saveStudent(data, undefined, 'A1', 'Ana', { documentType: 'DNI', documentNumber: '1234567' }),
    ).toThrow(/8 dígitos/);
    expect(() => saveStudent(data, undefined, 'A1', 'Ana', { birthDate: '2099-01-01' })).toThrow(
      /futura/,
    );
    expect(data.students).toHaveLength(9);
  });
  it('rechaza documentos duplicados normalizados, permite editar el mismo y retirar datos opcionales', () => {
    const data = createDemoData();
    const id = saveStudent(data, undefined, 'A1', 'Ana', {
      documentType: 'CE',
      documentNumber: 'ab-001',
    });
    expect(() =>
      saveStudent(data, undefined, 'A2', 'Otra', {
        documentType: 'CE',
        documentNumber: ' AB-001 ',
      }),
    ).toThrow(/ese documento/);
    saveStudent(data, id, 'A1', 'Ana María', { documentType: 'CE', documentNumber: 'AB-001' });
    expect(data.students.find((student) => student.id === id)?.documentNumber).toBe('AB-001');
    saveStudent(data, id, 'A1', 'Ana María', {});
    expect(data.students.find((student) => student.id === id)?.documentNumber).toBeUndefined();
  });
});
