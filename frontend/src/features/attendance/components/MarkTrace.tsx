import { useSchool } from '../../../app/providers/SchoolProvider';
import { limaParts, sectionLabel, studentName, type Mark } from '../../../shared/school/types';
import { Dialog } from '../../../shared/ui/Dialog';
import { Badge } from '../../../shared/ui/SchoolUI';

export function MarkTrace({ mark, onClose }: { mark: Mark; onClose: () => void }) {
  const { data } = useSchool();
  const enrollment = data.enrollments.find((e) => e.id === mark.enrollmentId);
  return (
    <Dialog titleId="trace-title" onClose={onClose}>
      <h2 id="trace-title">Trazabilidad del ingreso</h2>
      <div className="school-trace">
        <strong>{studentName(data, enrollment?.studentId)}</strong>
        <p>
          {sectionLabel(data, mark.sectionId)} · {mark.date}
        </p>
        <Badge tone={mark.voided ? 'red' : 'green'}>
          {mark.voided ? 'Anulada' : 'Marca vigente'} ·{' '}
          {mark.origin === 'auto' ? 'Automática' : 'Manual'}
        </Badge>
        <p>Primera llegada: {limaParts(mark.occurredAt).time} · America/Lima</p>
        <p>Horario conservado: {data.schedules.find((s) => s.id === mark.scheduleId)?.name}</p>
        <code>{mark.id}</code>
      </div>
      <h3>Observaciones asociadas</h3>
      <div className="school-timeline">
        {data.observations
          .filter((e) => mark.eventIds.includes(e.id))
          .map((e) => (
            <div key={e.id}>
              <strong>{e.sourceId}</strong>
              <p>
                Ocurrió: {e.occurredAt}
                <br />
                Recibido: {e.receivedAt}
              </p>
              <p>
                {e.reason} · {e.receipts} recepciones
              </p>
            </div>
          ))}
        {!mark.eventIds.length && <p>Ingreso registrado manualmente.</p>}
      </div>
      <h3>Historial de decisiones</h3>
      <div className="school-timeline">
        {data.audit
          .filter((a) => a.target === mark.id)
          .map((a) => (
            <div key={a.id}>
              <strong>{a.action}</strong>
              <p>{a.detail}</p>
              <small>
                {a.actor} · {a.at}
              </small>
            </div>
          ))}
      </div>
    </Dialog>
  );
}
