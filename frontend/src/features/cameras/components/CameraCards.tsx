import { Camera as CameraIcon, MapPin, Power, Radio, ScanLine } from 'lucide-react';
import type { Camera, Observation } from '../../../shared/school/types';
import { Badge } from '../../../shared/ui/SchoolUI';

export function CameraCards({
  cameras,
  events,
  onToggle,
}: {
  cameras: Camera[];
  events: Observation[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="camera-cards">
      {cameras.map((camera) => {
        const observations = events.filter((event) => event.cameraId === camera.id);
        return (
          <article key={camera.id} className="camera-card">
            <div className="camera-illustration">
              <div className="camera-status">
                <span />
                Registro escolar
              </div>
              <span className="camera-device">
                <CameraIcon size={47} strokeWidth={1.3} aria-hidden="true" />
              </span>
              <span className="camera-frame top-left" />
              <span className="camera-frame top-right" />
              <span className="camera-frame bottom-left" />
              <span className="camera-frame bottom-right" />
              <span className="camera-preview-caption">
                <Radio size={12} aria-hidden="true" />
                Sin video conectado
              </span>
            </div>
            <div className="camera-card-body">
              <div className="camera-card-title">
                <h3>{camera.name}</h3>
                <Badge tone={camera.enabled ? 'green' : 'neutral'}>
                  {camera.enabled ? 'Habilitada' : 'Deshabilitada'}
                </Badge>
              </div>
              <p>
                <MapPin size={13} aria-hidden="true" />
                {camera.location}
              </p>
              <code>{camera.id}</code>
              <div className="camera-card-foot">
                <span>
                  <ScanLine size={15} aria-hidden="true" />
                  {observations.length} observaciones
                </span>
                <button className="school-link" onClick={() => onToggle(camera.id)}>
                  <Power size={13} aria-hidden="true" />
                  {camera.enabled ? 'Deshabilitar' : 'Habilitar'}
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
