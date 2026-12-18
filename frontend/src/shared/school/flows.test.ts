import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoData } from './seed';
import { inPeriod, localInstant, today, type SchoolData, type SourceInput } from './types';
import {
  manualMark,
  receive,
  voidMark,
  closeReview,
} from '../../features/attendance/domain/ingress';
import { attendanceRows } from '../../features/attendance/domain/attendanceRows';
import { transfer, enroll } from '../../features/organization/domain/academic';
import {
  setCalendar,
  assignSchedule,
  addSchedule,
} from '../../features/schedules/domain/scheduling';
import { csvCell, buildCsv } from '../../features/reports/lib/csv';

let data: SchoolData;
let date: string;
const message = (overrides: Partial<SourceInput> = {}): SourceInput => ({
  sourceId: crypto.randomUUID(),
  identityRef: 'demo-1',
  cameraId: 'DEMO-ENTRADA-01',
  occurredAt: localInstant(date, '08:05'),
  crossed: true,
  ...overrides,
});
beforeEach(() => {
  data = createDemoData();
  // Viernes dentro del año de los datos; las pruebas no dependen del día de ejecución.
  date = `${today().slice(0, 4)}-01-02`;
  while (![1, 2, 3, 4, 5].includes(new Date(`${date}T12:00:00Z`).getUTCDay())) {
    date = new Date(new Date(`${date}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
  }
});
describe('contrato funcional del prototipo', () => {
  it('varias apariciones y cámaras generan una marca; un reenvío solo suma recepción', () => {
    const first = message();
    receive(data, first);
    receive(data, first);
    for (let i = 0; i < 10; i++)
      receive(data, message({ cameraId: i % 2 ? 'DEMO-ENTRADA-01' : 'DEMO-ENTRADA-02' }));
    expect(data.observations).toHaveLength(11);
    expect(data.marks).toHaveLength(1);
    expect(data.observations.find((e) => e.sourceId === first.sourceId)?.receipts).toBe(2);
    expect(data.marks[0].eventIds).toHaveLength(11);
    expect(() => receive(data, { ...first, identityRef: 'demo-2' })).toThrow(/otro contenido/);
  });
  it('reconcilia una llegada anterior con auditoría sin perder observaciones', () => {
    receive(data, message({ identityRef: 'demo-3', occurredAt: localInstant(date, '08:05') }));
    expect(data.marks[0].status).toBe('late');
    receive(data, message({ identityRef: 'demo-3', occurredAt: localInstant(date, '07:55') }));
    expect(data.marks[0].status).toBe('punctual');
    expect(data.marks[0].eventIds).toHaveLength(2);
    expect(data.audit.some((a) => a.action === 'Conciliar primera llegada')).toBe(true);
  });
  it.each([
    ['desconocida', true, 'Identidad desconocida'],
    ['demo-ambigua', true, 'Asociación de identidad ambigua'],
    ['demo-9', true, 'Matrícula no vigente o ambigua'],
    ['demo-1', false, 'Aparición sin ingreso comprobado'],
  ])('envía %s a revisión sin inventar una marca', (identityRef, crossed, reason) => {
    const event = message({ identityRef, crossed });
    if (identityRef === 'demo-9')
      data.enrollments.find((e) => e.studentId === 'student-8')!.until = date;
    receive(data, event);
    expect(data.marks).toHaveLength(0);
    expect(data.observations[0]).toMatchObject({ reason, review: 'open' });
  });
  it('usa el horario del grupo, no uno global', () => {
    receive(data, message({ identityRef: 'demo-1' }));
    receive(data, message({ identityRef: 'demo-3' }));
    expect(data.marks.map((m) => m.status)).toEqual(['punctual', 'late']);
  });
  it.each([
    ['06:59:59', null],
    ['07:00:00', 'punctual'],
    ['08:00:00', 'punctual'],
    ['08:00:01', 'late'],
    ['10:00:00', 'late'],
    ['10:00:00.001', null],
  ])('respeta el límite de instante %s', (time, status) => {
    receive(data, message({ identityRef: 'demo-3', occurredAt: `${date}T${time}-05:00` }));
    expect(data.marks[0]?.status || null).toBe(status);
  });
  it('interpreta el día en Lima aunque el origen use UTC', () => {
    const utc = new Date(localInstant(date, '08:05')).toISOString();
    receive(data, message({ occurredAt: utc }));
    expect(data.marks[0].date).toBe(date);
    const nextDayUtc = new Date(localInstant(date, '23:55')).toISOString();
    receive(data, message({ occurredAt: nextDayUtc }));
    expect(data.observations[0].reason).toBe('Fuera de ventana de ingreso');
  });
  it('rechaza fechas imposibles o sin zona horaria', () => {
    expect(() => receive(data, message({ occurredAt: `${date}T08:00:00` }))).toThrow(
      /zona horaria/,
    );
    expect(() => receive(data, message({ occurredAt: '2026-02-31T08:00:00-05:00' }))).toThrow(
      /fecha válida/,
    );
  });
  it('respeta días no lectivos y una excepción de horario', () => {
    setCalendar(data, 'section-0-A', date, null, 'Suspensión de prueba');
    receive(data, message());
    expect(data.marks).toHaveLength(0);
    expect(data.observations[0].reason).toBe('Día no lectivo');
    setCalendar(data, 'section-0-A', date, 'schedule-1', 'Horario especial de prueba');
    receive(data, message());
    expect(data.marks[0].status).toBe('late');
    expect(() => setCalendar(data, 'section-0-A', date, null, 'No sobrescribir')).toThrow(
      /Existen marcas/,
    );
  });
  it('conserva la sección anterior al traslado para mensajes demorados', () => {
    const year = data.years[0].name;
    transfer(data, 'enrollment-0', 'section-0-B', `${year}-06-01`, 'Traslado ficticio');
    receive(data, message({ occurredAt: localInstant(`${year}-05-01`, '08:05') }));
    // Habilitar explícitamente esa fecha si cae fin de semana.
    if (!data.marks.length) {
      setCalendar(data, 'section-0-A', `${year}-05-01`, 'schedule-2', 'Ensayo');
      receive(data, message({ occurredAt: localInstant(`${year}-05-01`, '08:05') }));
    }
    expect(data.marks[0].sectionId).toBe('section-0-A');
    expect(
      data.placements.filter(
        (p) => p.enrollmentId === 'enrollment-0' && inPeriod(`${year}-06-01`, p),
      ),
    ).toHaveLength(1);
  });
  it('marca manual y anulación mantienen evidencia y vuelven a revisión', () => {
    receive(data, message({ identityRef: 'desconocida' }));
    const event = data.observations[0];
    manualMark(
      data,
      'student-0',
      event.occurredAt,
      'Identidad comprobada presencialmente',
      event.id,
    );
    expect(event.review).toBe('closed');
    const mark = data.marks[0];
    expect(() => manualMark(data, 'student-0', event.occurredAt, 'Duplicado')).toThrow(/Ya existe/);
    voidMark(data, mark.id, 'Alumno equivocado');
    expect(mark.voided).toBe(true);
    expect(event.review).toBe('open');
    closeReview(data, event.id, 'Visitante confirmado');
    expect(event.resolution).toBe('Visitante confirmado');
    expect(data.audit.filter((a) => a.target === mark.id)).toHaveLength(2);
  });
  it('no reemplaza automáticamente una marca manual por detecciones posteriores', () => {
    manualMark(data, 'student-0', localInstant(date, '08:05'), 'Comprobación presencial');
    receive(data, message({ occurredAt: localInstant(date, '07:55') }));
    expect(data.marks).toHaveLength(1);
    expect(data.observations[0].review).toBe('open');
  });
  it('sin marca no se convierte en ausencia', () => {
    expect(attendanceRows(data, data.years[0].id, date).some((r) => r.status === 'Sin marca')).toBe(
      true,
    );
    expect(attendanceRows(data, data.years[0].id, date).some((r) => /ausen/i.test(r.status))).toBe(
      false,
    );
  });
  it('rechaza matrícula duplicada, traslado superpuesto y horario incoherente', () => {
    expect(() =>
      enroll(data, { code: 'DEMO-001', name: 'Duplicado' }, 'section-0-A', date),
    ).toThrow(/código ya existe/);
    expect(() =>
      transfer(data, 'enrollment-0', 'section-0-B', data.enrollments[0].from, 'Motivo'),
    ).toThrow(/posterior/);
    expect(() => addSchedule(data, 'Erróneo', '09:00', '08:00', '10:00', [1])).toThrow(/apertura/);
    receive(data, message());
    expect(() => assignSchedule(data, 'section-0-A', 'schedule-1', date)).toThrow(/Hay marcas/);
  });
});
describe('exportación de ensayo', () => {
  it.each(['=SUM(1;1)', '  +2', '-1', '@x', '\ttexto'])('protege fórmulas: %s', (value) =>
    expect(csvCell(value)).toMatch(/^"'/),
  );
  it('escapa comillas, separadores y saltos y conserva UTF-8', () => {
    expect(buildCsv([['Lucía', 'a"b;c\nd']])).toBe('\uFEFF"Lucía";"a""b;c\nd"');
  });
});
