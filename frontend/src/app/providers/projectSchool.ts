import type { PilotDay, ProtectSuggestion } from '../../features/attendance/data/pilotIngressApi';
import { inPeriod, type Level, type SchoolData } from '../../shared/school/types';

export type SchoolSnapshot = Omit<PilotDay, 'protect_suggestions'> & {
  enrollments: { code: string; name: string; section: string; from: string; until: string; linked: boolean }[];
  protect_suggestions: (ProtectSuggestion & { mark_id?: string; received_at?: string })[];
};

// Las claves de la vista se derivan del código estable y la vigencia de matrícula.
export function projectSchool(snapshot: SchoolSnapshot): SchoolData {
  const date = snapshot.school_date;
  const yearId = date.slice(0, 4);
  const start = yearId + '-01-01';
  const until = String(Number(yearId) + 1) + '-01-01';
  const scheduleId = 'gate-' + date;
  const school: SchoolData = {
    schemaVersion: 1, institution: { name: 'Trener', site: 'Sede única' },
    years: [{ id: yearId, name: yearId, start, until }],
    students: [], enrollments: [], grades: [], sections: [], placements: [], marks: [],
    schedules: [{ id: scheduleId, name: 'Ingreso ' + snapshot.entry_time, opens: '00:00',
      punctual: snapshot.on_time_until.slice(0, 5), closes: '23:59', weekdays: [0,1,2,3,4,5,6] }],
    scheduleAssignments: [], calendar: [], users: [], audit: [], identities: [], observations: [],
    cameras: [{ id: 'protect-g6', name: 'G6 Turret', location: snapshot.gate, enabled: true }],
  };
  for (const entry of snapshot.enrollments) {
    const { code, name, from, until: end } = entry;
    const id = code + '-' + from;
    if (!school.students.some(s => s.id === code)) {
      school.students.push({ id: code, code, name });
      if (entry.linked) school.identities.push({ id: code, externalRef: 'Protect · ' + code, studentId: code });
    }
    const enrollment = { id, studentId: code, yearId, from, until: end };
    school.enrollments.push(enrollment);
    const match = /^(.+?)\s+([^\s]+)\s*·\s*(Inicial|Primaria|Secundaria)$/.exec(entry.section);
    if (!match) continue;
    const [, grade, section, level] = match;
    const gradeId = level + '-' + grade;
    const sectionId = gradeId + '-' + section;
    if (!school.grades.some(item => item.id === gradeId))
      school.grades.push({ id: gradeId, level: level as Level, name: grade });
    if (!school.sections.some(item => item.id === sectionId)) {
      school.sections.push({ id: sectionId, name: section, gradeId, yearId });
      school.scheduleAssignments.push({ id: sectionId, sectionId, scheduleId, from: start, until });
      if (!snapshot.is_open) school.calendar.push({ id: sectionId, sectionId, date, scheduleId: null,
        reason: snapshot.exception_reason || 'Sin jornada' });
    }
    school.placements.push({ id, enrollmentId: id, sectionId, from, until: end });
    const mark = snapshot.students.find(s => s.code === code)?.mark;
    if (mark && inPeriod(date, enrollment)) {
      school.marks.push({ id: mark.id, enrollmentId: id, sectionId, date, scheduleId,
        occurredAt: new Date(mark.occurred_at).toISOString(), status: mark.punctuality === 'late' ? 'late' : 'punctual',
        origin: mark.origin === 'automatic' ? 'auto' : 'manual', voided: false,
        eventIds: snapshot.protect_suggestions.filter(s => s.mark_id === mark.id).map(s => s.id) });
      school.audit.push({ id: mark.id, target: mark.id, at: new Date(mark.recorded_at).toISOString(),
        actor: mark.actor, action: 'Ingreso registrado', detail: mark.verification });
    }
  }
  for (const s of snapshot.protect_suggestions) {
    const marked = snapshot.students.some(student => student.code === s.student_code && student.mark);
    const occurredAt = new Date(s.detected_at).toISOString();
    school.observations.push({ id: s.id, sourceId: s.id, occurredAt, cameraId: 'protect-g6',
      studentId: s.student_code || undefined, identityRef: s.student_code || '', crossed: !!s.mark_id,
      markId: s.mark_id || undefined, receivedAt: s.received_at ? new Date(s.received_at).toISOString() : occurredAt,
      receipts: 1, resolution: s.resolution || (s.mark_id ? 'Ingreso registrado' : undefined),
      review: s.resolution || (s.mark_id && snapshot.students.some(st => st.mark?.id === s.mark_id && st.mark?.origin === 'manual')) ? 'closed' : marked || s.retry_attempt ? 'none' : 'open',
      reason: s.mark_id ? 'Ingreso registrado' : marked ? 'Ya tiene ingreso' : s.retry_attempt ? 'Verificando identidad' :
        s.review_reason === 'multiple_groups' ? 'Varios perfiles' : s.student_code ? 'Confirmar ingreso' : 'Verificar identidad' });
  }
  return school;
}
