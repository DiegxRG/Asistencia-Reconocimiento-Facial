import {
  audit,
  inPeriod,
  limaParts,
  clockSeconds,
  requireText,
  uid,
  type SchoolData,
  type SourceInput,
  type Observation,
} from '../../../shared/school/types';
import { scheduleFor } from '../../schedules/domain/scheduling';

export function resolveEnrollment(data: SchoolData, studentId: string, date: string) {
  const enrollments = data.enrollments.filter(
    (e) => e.studentId === studentId && inPeriod(date, e),
  );
  if (enrollments.length !== 1) return { reason: 'Matrícula no vigente o ambigua' };
  const enrollment = enrollments[0];
  const placements = data.placements.filter(
    (p) => p.enrollmentId === enrollment.id && inPeriod(date, p),
  );
  if (placements.length !== 1) return { reason: 'Sección sin resolver' };
  return { enrollment, placement: placements[0], reason: '' };
}
function evaluate(data: SchoolData, event: Observation) {
  const camera = data.cameras.find((c) => c.id === event.cameraId);
  if (!camera?.enabled) return 'Cámara no habilitada';
  if (!event.crossed) return 'Aparición sin ingreso comprobado';
  const links = data.identities.filter((l) => l.externalRef === event.identityRef);
  const unique = [...new Set(links.map((l) => l.studentId))];
  if (unique.length !== 1)
    return unique.length ? 'Asociación de identidad ambigua' : 'Identidad desconocida';
  event.studentId = unique[0];
  const { date, seconds } = limaParts(event.occurredAt);
  const { enrollment, placement, reason } = resolveEnrollment(data, unique[0], date);
  if (!enrollment || !placement) return reason;
  const result = scheduleFor(data, placement.sectionId, date);
  if (!result.schedule) return result.reason;
  const schedule = result.schedule;
  // Borrador del prototipo: extremos incluidos, con precisión de instante.
  if (seconds < clockSeconds(schedule.opens) || seconds > clockSeconds(schedule.closes))
    return 'Fuera de ventana de ingreso';
  const mark = data.marks.find(
    (m) => m.enrollmentId === enrollment.id && m.date === date && !m.voided,
  );
  if (mark) {
    if (mark.origin === 'manual') return 'Existe marca manual; requiere conciliación';
    event.markId = mark.id;
    mark.eventIds.push(event.id);
    if (new Date(event.occurredAt).getTime() < new Date(mark.occurredAt).getTime()) {
      const previous = mark.occurredAt;
      mark.occurredAt = event.occurredAt;
      mark.status = seconds <= clockSeconds(schedule.punctual) ? 'punctual' : 'late';
      audit(
        data,
        'Conciliar primera llegada',
        mark.id,
        `${previous} → ${event.occurredAt}. Evento ${event.id}`,
      );
      return 'Primera llegada reconciliada';
    }
    return 'Observación adicional; una sola marca';
  }
  const created = {
    id: uid(),
    enrollmentId: enrollment.id,
    sectionId: placement.sectionId,
    date,
    occurredAt: event.occurredAt,
    scheduleId: schedule.id,
    status: seconds <= clockSeconds(schedule.punctual) ? ('punctual' as const) : ('late' as const),
    origin: 'auto' as const,
    eventIds: [event.id],
    voided: false,
  };
  data.marks.push(created);
  event.markId = created.id;
  audit(data, 'Crear marca automática', created.id, `Evento ${event.id}. Horario ${schedule.id}`);
  return created.status === 'punctual' ? 'Ingreso puntual' : 'Ingreso con tardanza';
}
export function receive(data: SchoolData, input: SourceInput) {
  requireText(input.sourceId, 'ID de origen');
  limaParts(input.occurredAt);
  const old = data.observations.find((o) => o.sourceId === input.sourceId);
  if (old) {
    if (
      old.identityRef !== input.identityRef ||
      old.cameraId !== input.cameraId ||
      old.occurredAt !== input.occurredAt ||
      old.crossed !== input.crossed
    )
      throw new Error('El ID de origen ya existe con otro contenido.');
    old.receipts += 1;
    audit(data, 'Reenvío recibido', old.id, `Recepción ${old.receipts}`);
    return;
  }
  const event: Observation = {
    ...input,
    id: uid(),
    receivedAt: new Date().toISOString(),
    receipts: 1,
    reason: '',
    review: 'none',
  };
  event.reason = evaluate(data, event);
  if (!event.markId) event.review = 'open';
  data.observations.unshift(event);
}
export function manualMark(
  data: SchoolData,
  studentId: string,
  occurredAt: string,
  reason: string,
  eventId?: string,
) {
  const explanation = requireText(reason, 'motivo de verificación manual');
  const { date, seconds } = limaParts(occurredAt);
  const {
    enrollment,
    placement,
    reason: academicReason,
  } = resolveEnrollment(data, studentId, date);
  if (!enrollment || !placement) throw new Error(academicReason);
  const { schedule, reason: calendarReason } = scheduleFor(data, placement.sectionId, date);
  if (!schedule) throw new Error(calendarReason);
  if (data.marks.some((m) => m.enrollmentId === enrollment.id && m.date === date && !m.voided))
    throw new Error('Ya existe una marca. Revisa o anula la anterior antes de registrar otra.');
  const event = eventId
    ? data.observations.find((e) => e.id === eventId && e.review === 'open')
    : undefined;
  if (eventId && !event) throw new Error('La excepción ya no está abierta.');
  const mark = {
    id: uid(),
    enrollmentId: enrollment.id,
    sectionId: placement.sectionId,
    date,
    occurredAt,
    scheduleId: schedule.id,
    status: seconds <= clockSeconds(schedule.punctual) ? ('punctual' as const) : ('late' as const),
    origin: 'manual' as const,
    eventIds: eventId ? [eventId] : [],
    voided: false,
  };
  data.marks.push(mark);
  if (event) {
    event.review = 'closed';
    event.resolution = explanation;
    event.markId = mark.id;
  }
  audit(data, 'Registrar ingreso manual', mark.id, `${studentId} / ${occurredAt}. ${explanation}`);
}
export function voidMark(data: SchoolData, id: string, reason: string) {
  const explanation = requireText(reason, 'motivo de anulación');
  const mark = data.marks.find((m) => m.id === id && !m.voided);
  if (!mark) throw new Error('Marca no encontrada.');
  mark.voided = true;
  for (const event of data.observations.filter((e) => e.markId === id)) {
    event.review = 'open';
    event.resolution = undefined;
  }
  audit(data, 'Anular marca', id, `${mark.occurredAt} / ${mark.enrollmentId}. ${explanation}`);
}
export function closeReview(data: SchoolData, id: string, reason: string) {
  const explanation = requireText(reason, 'motivo de cierre');
  const event = data.observations.find((e) => e.id === id && e.review === 'open');
  if (!event) throw new Error('La excepción ya no está abierta.');
  if (event.markId && data.marks.some((m) => m.id === event.markId && !m.voided))
    throw new Error('Revisa la marca existente antes de cerrar.');
  event.review = 'closed';
  event.resolution = explanation;
  audit(data, 'Cerrar revisión sin marca', id, explanation);
}
