import { describe, expect, it } from 'vitest';
import { dateForYear, initialYearId } from './academicContext';
import { createDemoData } from './seed';

const year = { id: '2027', name: '2027', start: '2027-01-01', until: '2028-01-01' };
describe('contexto académico de consulta', () => {
  it('prioriza el año que contiene la fecha sobre un año futuro recién creado', () => {
    const data = createDemoData();
    data.years = [{ id: '2026', name: '2026', start: '2026-01-01', until: '2027-01-01' }, year];
    expect(initialYearId(data, '2026-10-31')).toBe('2026');
    expect(initialYearId(data, '2027-01-01')).toBe('2027');
  });
  it.each([
    ['2026-10-31', '2027-10-31'],
    ['2024-02-29', '2027-02-28'],
    ['2027-06-10', '2027-06-10'],
  ])('alinea %s al año de consulta sin generar fechas imposibles', (date, expected) => {
    expect(dateForYear(date, year)).toBe(expected);
  });
  it('respeta periodos académicos más acotados al cambiar el contexto', () => {
    const period = { ...year, start: '2027-03-01', until: '2027-12-20' };
    expect(dateForYear('2026-01-10', period)).toBe('2027-03-01');
    expect(dateForYear('2026-12-30', period)).toBe('2027-12-19');
  });
});
