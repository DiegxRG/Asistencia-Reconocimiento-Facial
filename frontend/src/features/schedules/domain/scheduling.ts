import {
  audit,
  inPeriod,
  requireText,
  requireDate,
  uid,
  type SchoolData,
} from '../../../shared/school/types';

export function addSchedule(
  data: SchoolData,
  name: string,
  opens: string,
  punctual: string,
  closes: string,
  weekdays: number[],
) {
  if (
    ![opens, punctual, closes].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
    !(opens <= punctual && punctual < closes)
  )
    throw new Error('Usa apertura ≤ límite puntual < cierre, dentro del mismo día.');
  if (!weekdays.length || weekdays.some((d) => d < 0 || d > 6))
    throw new Error('Selecciona al menos un día de semana.');
  const label = requireText(name, 'nombre del horario');
  if (data.schedules.some((s) => s.name.toLowerCase() === label.toLowerCase()))
    throw new Error('El nombre del horario ya existe.');
  data.schedules.push({
    id: uid(),
    name: label,
    opens,
    punctual,
    closes,
    weekdays: [...new Set(weekdays)],
  });
  audit(data, 'Crear horario', label, `${opens} / ${punctual} / ${closes}`);
}
export function assignSchedule(
  data: SchoolData,
  sectionId: string,
  scheduleId: string,
  from: string,
) {
  requireDate(from);
  const section = data.sections.find((s) => s.id === sectionId),
    year = data.years.find((y) => y.id === section?.yearId);
  if (
    !section ||
    !year ||
    !data.schedules.some((s) => s.id === scheduleId) ||
    from < year.start ||
    from >= year.until
  )
    throw new Error('Sección, horario o fecha no válidos.');
  const latest = data.scheduleAssignments
    .filter((a) => a.sectionId === sectionId)
    .sort((a, b) => b.from.localeCompare(a.from))[0];
  if (latest && from <= latest.from)
    throw new Error('Usa una fecha posterior a la última asignación de horario.');
  if (data.marks.some((m) => m.sectionId === sectionId && !m.voided && m.date >= from))
    throw new Error('Hay marcas desde esa fecha; no se cambia su horario retroactivamente.');
  if (latest) latest.until = from;
  data.scheduleAssignments.push({ id: uid(), sectionId, scheduleId, from, until: year.until });
  audit(data, 'Asignar horario', sectionId, `${scheduleId} desde ${from}`);
}
export function setCalendar(
  data: SchoolData,
  sectionId: string,
  date: string,
  scheduleId: string | null,
  reason: string,
) {
  requireDate(date);
  const explanation = requireText(reason, 'motivo');
  const section = data.sections.find((s) => s.id === sectionId),
    year = data.years.find((y) => y.id === section?.yearId);
  if (
    !section ||
    !year ||
    date < year.start ||
    date >= year.until ||
    (scheduleId && !data.schedules.some((s) => s.id === scheduleId))
  )
    throw new Error('Revisa sección, fecha y horario.');
  if (data.marks.some((m) => m.sectionId === sectionId && m.date === date && !m.voided))
    throw new Error('Existen marcas ese día. Revisa las afectadas antes de cambiar el calendario.');
  data.calendar = data.calendar.filter((c) => c.sectionId !== sectionId || c.date !== date);
  data.calendar.push({ id: uid(), sectionId, date, scheduleId, reason: explanation });
  audit(
    data,
    'Excepción de calendario',
    sectionId,
    `${date}: ${scheduleId || 'No lectivo'}. ${explanation}`,
  );
}
export function scheduleFor(data: SchoolData, sectionId: string, date: string) {
  const override = data.calendar.find((c) => c.sectionId === sectionId && c.date === date);
  const assignment = data.scheduleAssignments.find(
    (a) => a.sectionId === sectionId && inPeriod(date, a),
  );
  const schedule = data.schedules.find(
    (s) => s.id === (override ? override.scheduleId : assignment?.scheduleId),
  );
  if (!schedule)
    return { schedule: undefined, reason: override ? 'Día no lectivo' : 'Horario sin configurar' };
  const weekday = new Date(`${date}T12:00:00-05:00`).getUTCDay();
  if (!override && !schedule.weekdays.includes(weekday))
    return { schedule: undefined, reason: 'Día no lectivo' };
  return { schedule, reason: '' };
}
