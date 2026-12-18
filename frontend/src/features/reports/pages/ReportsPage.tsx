import { useState } from 'react';
import { Download, History, Table2 } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { attendanceRows } from '../../attendance/domain/attendanceRows';
import { limaParts, sectionLabel } from '../../../shared/school/types';
import { useGroupFilter } from '../../../shared/school/useGroupFilter';
import { Badge, DataTable, Empty, Field, Panel } from '../../../shared/ui/SchoolUI';
import { Person } from '../../../shared/ui/SchoolPrimitives';
import { downloadCsv } from '../lib/csv';
export default function ReportsPage() {
  const { data, yearId, day } = useSchool();
  const { sections, controls } = useGroupFilter();
  const [tab, setTab] = useState('daily'),
    [status, setStatus] = useState(''),
    [query, setQuery] = useState('');
  const normalized = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const rows = attendanceRows(data, yearId, day).filter(
    (row) =>
      (!row.placement || sections.some((s) => s.id === row.placement?.sectionId)) &&
      (!status || row.status === status) &&
      normalized(
        `${row.student.name} ${row.student.code} ${row.placement ? sectionLabel(data, row.placement.sectionId) : ''} ${row.status} ${row.mark ? limaParts(row.mark.occurredAt).time : ''}`,
      ).includes(normalized(query)),
  );
  return (
    <>
      <div className="module-tabs" role="group" aria-label="Tipo de reporte">
        <button aria-pressed={tab === 'daily'} onClick={() => setTab('daily')}>
          <Table2 size={17} aria-hidden="true" />
          Asistencia diaria
        </button>
        <button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>
          <History size={17} aria-hidden="true" />
          Historial de cambios
        </button>
      </div>
      {tab === 'daily' ? (
        <>
          <div className="school-toolbar">
            {controls}
            <Field label="Resultado">
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Todos los resultados</option>
                <option>Puntual</option>
                <option>Tardanza</option>
                <option>Sin marca</option>
              </select>
            </Field>
          </div>
          <Panel
            title="Reporte diario de asistencia"
            actions={
              <button
                className="school-button"
                disabled={!rows.length}
                onClick={() =>
                  downloadCsv(`asistencia-${day}.csv`, [
                    ['Origen', 'Fecha', 'Código', 'Estudiante', 'Salón', 'Resultado', 'Hora Lima'],
                    ...rows.map((row) => [
                      'Prototipo',
                      day,
                      row.student.code,
                      row.student.name,
                      row.placement ? sectionLabel(data, row.placement.sectionId) : 'Sin salón',
                      row.status,
                      row.mark ? limaParts(row.mark.occurredAt).time : '',
                    ]),
                  ])
                }
              >
                <Download size={16} aria-hidden="true" />
                Descargar CSV
              </button>
            }
          >
            <DataTable
              heads={['Estudiante', 'Salón', 'Resultado', 'Hora de ingreso']}
              searchValue={query}
              onSearchChange={setQuery}
            >
              {rows.map((row) => (
                <tr key={row.enrollment.id}>
                  <td>
                    <Person name={row.student.name} code={row.student.code} />
                  </td>
                  <td>
                    {row.placement ? sectionLabel(data, row.placement.sectionId) : 'Sin salón'}
                  </td>
                  <td>
                    <Badge
                      tone={
                        row.status === 'Puntual'
                          ? 'green'
                          : row.status === 'Tardanza'
                            ? 'amber'
                            : 'neutral'
                      }
                    >
                      {row.status}
                    </Badge>
                  </td>
                  <td>{row.mark ? limaParts(row.mark.occurredAt).time : '—'}</td>
                </tr>
              ))}
            </DataTable>
            {!rows.length && !query && (
              <Empty>No hay registros con los filtros seleccionados.</Empty>
            )}
          </Panel>
          <div className="integration-status">
            <span>Sistema escolar</span>
            <Badge tone="amber">Sin conectar</Badge>
          </div>
        </>
      ) : (
        <Panel title="Historial de cambios">
          <DataTable heads={['Acción', 'Detalle', 'Responsable', 'Fecha']}>
            {data.audit.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.action}</strong>
                </td>
                <td>{item.detail}</td>
                <td>{item.actor}</td>
                <td>
                  {new Intl.DateTimeFormat('es-PE', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                    timeZone: 'America/Lima',
                  }).format(new Date(item.at))}
                </td>
              </tr>
            ))}
          </DataTable>
          {!data.audit.length && <Empty>Los cambios realizados aparecerán aquí.</Empty>}
        </Panel>
      )}
    </>
  );
}
