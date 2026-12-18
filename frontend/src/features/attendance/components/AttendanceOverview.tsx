import { ArrowUpRight, CheckCheck, Clock3, ScanFace, ShieldAlert, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Metric } from '../../../shared/ui/SchoolPrimitives';

type Props = { total: number; punctual: number; late: number; unmarked: number; review: number };
export function AttendanceOverview({ total, punctual, late, unmarked, review }: Props) {
  const marked = punctual + late,
    percent = total ? Math.round((marked / total) * 100) : 0;
  return (
    <>
      <div className="school-metrics">
        <Metric
          label="Estudiantes en vista"
          value={total}
          detail="Matrículas vigentes a la fecha"
          Icon={Users}
          tone="blue"
        />
        <Metric
          label="Llegadas puntuales"
          value={punctual}
          detail="Dentro del horario del grupo"
          Icon={CheckCheck}
        />
        <Metric
          label="Tardanzas"
          value={late}
          detail="Después del límite puntual"
          Icon={Clock3}
          tone="amber"
        />
        <Metric
          label="Sin marca de ingreso"
          value={unmarked}
          detail="Pendientes de registro de ingreso"
          Icon={ScanFace}
          tone="neutral"
        />
      </div>
      <section className="attendance-overview" aria-label="Resumen de ingresos">
        <div className="arrival-summary">
          <div className="arrival-summary-heading">
            <div>
              <h2>Así van los ingresos</h2>
              <p>
                {marked} de {total} estudiantes en la vista tienen una marca.
              </p>
            </div>
            <strong>
              {percent}
              <span>%</span>
            </strong>
          </div>
          <div
            className="arrival-distribution"
            role="img"
            aria-label={`${punctual} puntuales, ${late} tardanzas, ${unmarked} sin marca, de ${total} estudiantes`}
          >
            {punctual > 0 && (
              <span
                className="segment-punctual"
                style={{ width: `${(punctual / total) * 100}%` }}
              />
            )}
            {late > 0 && (
              <span className="segment-late" style={{ width: `${(late / total) * 100}%` }} />
            )}
          </div>
          <div className="arrival-legend">
            <span>
              <i className="green" />
              Puntuales {punctual}
            </span>
            <span>
              <i className="amber" />
              Tardanzas {late}
            </span>
            <span>
              <i className="gray" />
              Sin marca {unmarked}
            </span>
          </div>
        </div>
        <Link to="/revision" className="review-shortcut">
          <span className="review-shortcut-icon">
            <ShieldAlert size={21} aria-hidden="true" />
          </span>
          <div>
            <span>Revisión de la sede</span>
            <strong>
              {review} {review === 1 ? 'caso pendiente' : 'casos pendientes'}
            </strong>
            <small>Observaciones de la fecha consultada</small>
          </div>
          <ArrowUpRight size={20} aria-hidden="true" />
        </Link>
      </section>
    </>
  );
}
