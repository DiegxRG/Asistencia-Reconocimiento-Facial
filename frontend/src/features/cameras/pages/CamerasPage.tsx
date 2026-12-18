import { useState } from 'react';
import { CameraCards } from '../components/CameraCards';
import { Plus } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { addCamera, linkIdentity, unlinkIdentity } from '../domain/registry';
import { audit, limaParts, studentName } from '../../../shared/school/types';
import {
  Badge,
  DataTable,
  Empty,
  Field,
  FormDialog,
  Help,
  Panel,
  textValue as v,
} from '../../../shared/ui/SchoolUI';
import { Dialog } from '../../../shared/ui/Dialog';
import type { Observation } from '../../../shared/school/types';
import { ConnectivityPanel } from '../components/ConnectivityPanel';
import { FaceConnectorPanel } from '../components/FaceConnectorPanel';

export default function CamerasPage() {
  const { data, day, run, live } = useSchool();
  const [modal, setModal] = useState<'camera' | 'identity' | 'unlink' | null>(null),
    [linkId, setLinkId] = useState(''),
    [selected, setSelected] = useState<Observation | null>(null);
  const events = data.observations.filter((e) => limaParts(e.occurredAt).date === day);
  const [view, setView] = useState<'connection' | 'school' | 'faces'>(() =>
    new URLSearchParams(window.location.search).get('vista') === 'facial' ? 'faces' : 'connection');
  return (
    <>
      <div className="connectivity-tabs" role="group" aria-label="Vista de cámaras">
        <button
          className={view === 'connection' ? 'active' : ''}
          aria-pressed={view === 'connection'}
          onClick={() => setView('connection')}
        >
          Conectividad real
        </button>
        <button className={view === 'faces' ? 'active' : ''} aria-pressed={view === 'faces'}
          onClick={() => setView('faces')}>Conector facial</button>
        <button
          className={view === 'school' ? 'active' : ''}
          aria-pressed={view === 'school'}
          onClick={() => setView('school')}
        >
          Configuración escolar
        </button>
      </div>
      {view === 'faces' ? <FaceConnectorPanel /> : view === 'connection' ? (
        <ConnectivityPanel />
      ) : live ? (
        <Panel title="Perfiles de Protect" description="Vínculos activos del padrón escolar">
          <DataTable heads={['Estudiante', 'Grado y sección', 'Perfil facial']}>
            {data.students.map(student => {
              const enrollment = data.enrollments.find(e => e.studentId === student.id && e.from <= day && day < e.until);
              const room = data.placements.find(p => p.enrollmentId === enrollment?.id);
              const section = data.sections.find(s => s.id === room?.sectionId);
              const grade = data.grades.find(g => g.id === section?.gradeId);
              const linked = data.identities.some(link => link.studentId === student.id);
              return <tr key={student.id}><td>{student.name}</td>
                <td>{grade && section ? `${grade.name} ${section.name} · ${grade.level}` : 'Sin sección'}</td>
                <td><Badge tone={linked ? 'green' : 'amber'}>{linked ? 'Vinculado' : 'Pendiente'}</Badge></td></tr>;
            })}
          </DataTable>
        </Panel>
      ) : (
        <>
          <Panel
            title="Cámaras registradas"
            actions={
              <button className="school-button secondary" onClick={() => setModal('camera')}>
                <Plus size={16} aria-hidden="true" />
                Registrar cámara
              </button>
            }
          >
            <CameraCards
              cameras={data.cameras}
              events={events}
              onToggle={(id) =>
                run((d) => {
                  const camera = d.cameras.find((item) => item.id === id)!;
                  camera.enabled = !camera.enabled;
                  audit(d, 'Cambiar estado de cámara', id, String(camera.enabled));
                })
              }
            />
          </Panel>

          <Panel
            title="Observaciones recibidas"
            description={`Fecha de ocurrencia: ${day}. Se conserva la recepción por separado.`}
          >
            <DataTable
              heads={[
                'Ocurrió (Lima)',
                'Origen',
                'Identidad',
                'Decisión original',
                'Recepciones',
                'Detalle',
              ]}
            >
              {events.map((e) => (
                <tr key={e.id}>
                  <td>{limaParts(e.occurredAt).time}</td>
                  <td>{e.cameraId}</td>
                  <td>{e.identityRef || 'No informada'}</td>
                  <td>{e.reason}</td>
                  <td>{e.receipts}</td>
                  <td>
                    <button className="school-link" onClick={() => setSelected(e)}>
                      Ver mensaje
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
            {!events.length && <Empty>No hay observaciones para la fecha seleccionada.</Empty>}
          </Panel>
          <Panel
            title="Asociaciones de identidad"

            actions={
              <button className="school-button secondary" onClick={() => setModal('identity')}>
                Asociar referencia
              </button>
            }
          >
            <DataTable heads={['Referencia externa', 'Alumno', 'Estado', 'Acción']}>
              {data.identities.map((l) => (
                <tr key={l.id}>
                  <td>{l.externalRef}</td>
                  <td>{studentName(data, l.studentId)}</td>
                  <td>
                    {new Set(
                      data.identities
                        .filter((x) => x.externalRef === l.externalRef)
                        .map((x) => x.studentId),
                    ).size > 1 ? (
                      <Badge tone="red">Asociación ambigua</Badge>
                    ) : (
                      <Badge>Única</Badge>
                    )}
                  </td>
                  <td>
                    <button
                      className="school-link danger"
                      onClick={() => {
                        setLinkId(l.id);
                        setModal('unlink');
                      }}
                    >
                      Retirar asociación
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
          </Panel>
        </>
      )}
      {modal && (
        <FormDialog
          title={
            {
              camera: 'Registrar cámara',
              identity: 'Asociar identidad verificada',
              unlink: 'Retirar asociación de identidad',
            }[modal]
          }
          onClose={() => setModal(null)}
          onSubmit={(f) =>
            run((d) => {
              if (modal === 'camera') addCamera(d, v(f, 'id'), v(f, 'name'), v(f, 'location'));
              if (modal === 'identity')
                linkIdentity(d, v(f, 'ref'), v(f, 'student'), v(f, 'reason'));
              if (modal === 'unlink') unlinkIdentity(d, linkId, v(f, 'reason'));
            })
          }
        >
          {modal === 'camera' ? (
            <>
              <Field label="ID externo de cámara">
                <input name="id" required maxLength={180} />
              </Field>
              <Field label="Nombre del equipo">
                <input name="name" required maxLength={180} />
              </Field>
              <Field label="Ubicación">
                <input name="location" required maxLength={180} />
              </Field>
            </>
          ) : (
            <>
              {modal === 'identity' && (
                <>
                  <Field label="Referencia externa">
                    <input name="ref" required maxLength={180} />
                  </Field>
                  <Field label="Alumno">
                    <select name="student" required>
                      {data.students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} · {s.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              )}
              <Field label="Motivo y comprobación">
                <textarea name="reason" required maxLength={180} />
              </Field>
            </>
          )}
        </FormDialog>
      )}
      {selected && (
        <Dialog titleId="observation-title" onClose={() => setSelected(null)}>
          <h2 id="observation-title">Detalle de la observación</h2>
          <dl className="institution-fields">
            <div>
              <dt>Cámara</dt>
              <dd>
                {data.cameras.find((c) => c.id === selected.cameraId)?.name || selected.cameraId}
              </dd>
            </div>
            <div>
              <dt>Identificación</dt>
              <dd>{selected.identityRef || 'Sin identificar'}</dd>
            </div>
            <div>
              <dt>Ocurrió</dt>
              <dd>
                {new Intl.DateTimeFormat('es-PE', {
                  dateStyle: 'short',
                  timeStyle: 'medium',
                  timeZone: 'America/Lima',
                }).format(new Date(selected.occurredAt))}
              </dd>
            </div>
            <div>
              <dt>Decisión</dt>
              <dd>{selected.reason}</dd>
            </div>
            <div>
              <dt>Recepciones</dt>
              <dd>{selected.receipts}</dd>
            </div>
          </dl>
        </Dialog>
      )}
    </>
  );
}
