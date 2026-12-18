import { describe, expect, it } from 'vitest';
import { createLocalStudentSearchSource } from './studentSearch';
import type { Student } from '../../../shared/school/types';

const pupils: Student[] = [
  { id: '1', code: 'A001', name: 'Diego Álvarez', documentType: 'DNI', documentNumber: '01234567' },
  { id: '2', code: 'A002', name: 'Nadie Pérez' },
  { id: '3', code: 'A003', name: 'Diego Ramos' },
];
describe('búsqueda de estudiantes', () => {
  it('acota mil registros a cinco recientes y diez coincidencias', async () => {
    const students = Array.from({ length: 1000 }, (_, i) => ({
      id: String(i),
      code: `ALU-${i}`,
      name: `Diego ${i}`,
    }));
    const source = createLocalStudentSearchSource({ students, enrollments: [] });
    const recent = await source.search({ query: '', yearId: '2026', limit: 1000 });
    expect(recent.items.map((item) => item.student.id)).toEqual([
      '999',
      '998',
      '997',
      '996',
      '995',
    ]);
    expect(recent.hasMore).toBe(true);
    const matches = await source.search({ query: 'die', yearId: '2026', limit: 1000 });
    expect(matches.items).toHaveLength(10);
    expect(matches.hasMore).toBe(true);
  });
  it('busca comienzos de nombres sin tildes, códigos y documentos conservando ceros', async () => {
    const source = createLocalStudentSearchSource({ students: pupils, enrollments: [] });
    const ids = async (query: string) =>
      (await source.search({ query, yearId: '2026', limit: 10 })).items.map(
        (item) => item.student.id,
      );
    expect(await ids('die')).toEqual(['3', '1']);
    expect(await ids('alv die')).toEqual(['1']);
    expect(await ids('a002')).toEqual(['2']);
    expect(await ids('0123')).toEqual(['1']);
    expect(await ids('desconocido')).toEqual([]);
  });
  it('omite matriculados del año en recientes y los identifica al buscarlos, incluso si se retiraron', async () => {
    const source = createLocalStudentSearchSource({
      students: pupils,
      enrollments: [
        { id: 'enrolled', studentId: '1', yearId: '2026', from: '2026-01-01', until: '2026-02-01' },
        { id: 'old', studentId: '3', yearId: '2025', from: '2025-01-01', until: '2026-01-01' },
      ],
    });
    expect(
      (await source.search({ query: '', yearId: '2026', limit: 5 })).items.map(
        (item) => item.student.id,
      ),
    ).toEqual(['3', '2']);
    expect(
      (await source.search({ query: 'a001', yearId: '2026', limit: 10 })).items[0].enrollmentId,
    ).toBe('enrolled');
  });
  it('ordena por alta, sin convertir una edición en un registro reciente, y respeta cancelación', async () => {
    const source = createLocalStudentSearchSource({
      students: [
        { ...pupils[0], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-10-31T00:00:00Z' },
        { ...pupils[1], createdAt: '2026-02-01T00:00:00Z' },
      ],
      enrollments: [],
    });
    expect((await source.search({ query: '', yearId: '2026', limit: 5 })).items[0].student.id).toBe(
      '2',
    );
    const controller = new AbortController();
    controller.abort();
    await expect(
      source.search({ query: '', yearId: '2026', limit: 5, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
