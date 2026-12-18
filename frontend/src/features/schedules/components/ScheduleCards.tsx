import { Clock3, Copy, Sunrise } from 'lucide-react';
import type { Schedule } from '../../../shared/school/types';

export function ScheduleCards({
  schedules,
  onDuplicate,
}: {
  schedules: Schedule[];
  onDuplicate?: (schedule: Schedule) => void;
}) {
  const days = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const minute = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return (
    <div className="schedule-cards">
      {schedules.map((schedule) => {
        const start = minute(schedule.opens),
          limit = minute(schedule.punctual),
          end = minute(schedule.closes),
          range = end - start;
        const punctualWidth = range ? ((limit - start) / range) * 100 : 0;
        return (
          <article key={schedule.id} className="schedule-card">
            <div className="schedule-card-heading">
              <span className="schedule-icon">
                <Sunrise size={23} aria-hidden="true" />
              </span>
              <div>
                <h3>{schedule.name}</h3>
                <span>
                  <Clock3 size={12} aria-hidden="true" />
                  Ingreso regular
                </span>
              </div>
            </div>
            <div className="schedule-window-labels">
              <div>
                <span>Apertura</span>
                <strong>{schedule.opens}</strong>
              </div>
              <div>
                <span>Puntual hasta</span>
                <strong>{schedule.punctual}</strong>
              </div>
              <div>
                <span>Cierre</span>
                <strong>{schedule.closes}</strong>
              </div>
            </div>
            <div
              className="schedule-window"
              role="img"
              aria-label={`Ventana desde ${schedule.opens} hasta ${schedule.closes}, puntual hasta ${schedule.punctual}`}
            >
              <span style={{ width: `${punctualWidth}%` }} />
              <i style={{ left: `${punctualWidth}%` }} />
            </div>
            <div className="schedule-days" aria-label="Días aplicables">
              {days.map((day, index) => (
                <span
                  key={index}
                  className={schedule.weekdays.includes(index) ? 'applies' : ''}
                  title={
                    ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][
                      index
                    ]
                  }
                >
                  {day}
                </span>
              ))}
              <small>{schedule.weekdays.length} días por semana</small>
            </div>
            {onDuplicate && (
              <div className="schedule-card-actions">
                <button
                  className="school-link"
                  aria-label={`Duplicar y ajustar ${schedule.name}`}
                  onClick={() => onDuplicate(schedule)}
                >
                  <Copy size={14} aria-hidden="true" />
                  Duplicar y ajustar
                </button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
