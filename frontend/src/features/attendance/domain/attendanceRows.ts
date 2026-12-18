import { inPeriod, type SchoolData } from '../../../shared/school/types';
import { scheduleFor } from '../../schedules/domain/scheduling';

export function attendanceRows(data: SchoolData, yearId: string, date: string) {
  return data.enrollments
    .filter((e) => e.yearId === yearId && inPeriod(date, e))
    .map((enrollment) => {
      const student = data.students.find((s) => s.id === enrollment.studentId)!;
      const placement = data.placements.find(
        (p) => p.enrollmentId === enrollment.id && inPeriod(date, p),
      );
      const mark = data.marks.find(
        (m) => m.enrollmentId === enrollment.id && m.date === date && !m.voided,
      );
      const context = placement
        ? scheduleFor(data, placement.sectionId, date)
        : { schedule: undefined, reason: 'Sección sin resolver' };
      const status = mark
        ? mark.status === 'punctual'
          ? 'Puntual'
          : 'Tardanza'
        : context.schedule
          ? 'Sin marca'
          : context.reason;
      return { enrollment, student, placement, mark, status };
    });
}
