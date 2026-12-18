import { expect, it } from 'vitest';
import { attendanceRows } from '../../features/attendance/domain/attendanceRows';
import { projectSchool } from './projectSchool';
import { sectionLabel } from '../../shared/school/types';

it('comparte la matrícula, el salón, la marca y su evidencia sin cargar fichas de ejemplo', () => {
  const day = '2026-12-17';
  const student = { code: 'A1', name: 'Prueba', section: '5.º C · Secundaria' };
  const time = day + 'T13:20:00.123456Z';
  const school = projectSchool({
    today: day, school_date: day, is_open: true, gate: 'Puerta', timezone: 'America/Lima',
    exception_reason: null, entry_time: '08:00', tolerance_minutes: 5, on_time_until: '08:05:00', actor: 'local',
    enrollments: [{ ...student, from: day, until: '2027-01-01', linked: true }],
    students: [{ ...student, mark: { id: 'm', occurred_at: time, recorded_at: time, origin: 'automatic',
      punctuality: 'late', verification: 'Entrada', actor: 'local' } }],
    protect_suggestions: [{ id: 's', detected_at: time, mark_id: 'm', student_code: 'A1', review_reason: null }],
  });
  const rows = attendanceRows(school, '2026', day);
  expect(rows).toHaveLength(1);
  expect(rows[0].status).toBe('Tardanza');
  expect(rows[0].mark?.eventIds).toEqual(['s']);
  expect(sectionLabel(school, rows[0].placement!.sectionId)).toBe('Secundaria · 5.º C');
  expect(school.identities).toHaveLength(1);
});

it('quita del contador el aviso cerrado sin crear una marca', () => {
  const day = '2026-12-18';
  const alert = { id: 'multi', detected_at: day + 'T18:53:40Z', student_code: null,
    review_reason: 'multiple_groups' as const };
  const snapshot = { today: day, school_date: day, is_open: true, gate: 'Entrada', timezone: 'America/Lima',
    exception_reason: null, entry_time: '08:00', tolerance_minutes: 5, on_time_until: '08:05:00', actor: 'local',
    students: [], enrollments: [], protect_suggestions: [alert] };
  expect(projectSchool(snapshot).observations[0].review).toBe('open');
  const result = projectSchool({ ...snapshot, protect_suggestions: [{ ...alert, resolution: 'No verificable' }] });
  expect(result.observations.filter(e => e.review === 'open')).toHaveLength(0);
  expect(result.observations[0]).toMatchObject({ review: 'closed', resolution: 'No verificable' });
  expect(result.marks).toHaveLength(0);
});
