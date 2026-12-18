import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { FileSpreadsheet, FolderOpen, Upload, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, DataTable, Panel } from '../../../shared/ui/SchoolUI';
import './PilotRosterPage.css';

type RowAction = 'add_student' | 'add_enrollment' | 'unchanged' | 'conflict';
type Preview = {
  rows: {
    line: number; code: string; name: string; section: string;
    valid_from: string; valid_until: string; action: RowAction;
  }[];
  issues: { line: number; message: string }[];
};
type ImportResult = { added_students: number; added_enrollments: number; unchanged: number };

const labels: Record<RowAction, string> = {
  add_student: 'Nuevo alumno',
  add_enrollment: 'Nueva matrícula',
  unchanged: 'Sin cambios',
  conflict: 'Revisar',
};
const maxFileBytes = 512 * 1024;
const sizeFormatter = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });

function fileSize(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : `${sizeFormatter.format(bytes / 1024)} KiB`;
}

async function sendCsv<T>(operation: 'preview' | 'import', file: File): Promise<T> {
  const response = await fetch(`/api/pilot/roster/${operation}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv', Accept: 'application/json' },
    body: file,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(typeof result?.detail === 'string' ? result.detail : 'No se pudo procesar el CSV.');
  }
  return result as T;
}

export default function PilotRosterPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  function selectFile(files: ArrayLike<File>) {
    if (busy) return;
    setFile(null);
    setPreview(null);
    setResult(null);
    setError('');
    if (files.length === 0) return;
    if (files.length !== 1) {
      setError('Selecciona un solo archivo CSV.');
      return;
    }
    const next = files[0];
    if (!/\.csv$/i.test(next.name)) {
      setError('Selecciona un archivo con extensión .csv.');
    } else if (next.size === 0) {
      setError('El archivo CSV está vacío.');
    } else if (next.size > maxFileBytes) {
      setError('El CSV supera 512 KiB.');
    } else {
      setFile(next);
    }
  }

  function dragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!busy && event.dataTransfer.types.includes('Files')) {
      dragDepth.current += 1;
      setDragging(true);
    }
  }

  function dragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  }

  function dropFile(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (event.dataTransfer.files.length) selectFile(event.dataTransfer.files);
    else if (!busy) setError('Arrastra un archivo CSV desde tu equipo.');
  }

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setPreview(null);
    setResult(null);
    setError('');
    try {
      setPreview(await sendCsv<Preview>('preview', file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo revisar el archivo.');
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!file || busy || !preview || preview.issues.length || result) return;
    setBusy(true);
    setError('');
    try {
      setResult(await sendCsv<ImportResult>('import', file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se confirmó la importación.');
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  return <Panel title="Importar padrón" description="Estudiantes y matrículas del padrón escolar">
    <form className="pilot-roster-upload" onSubmit={check} aria-busy={busy}>
      <div
        className={`pilot-roster-dropzone${dragging ? ' is-dragging' : ''}`}
        role="group"
        aria-label="Zona de carga CSV"
        onDragEnter={dragEnter}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = !busy && event.dataTransfer.types.includes('Files') ? 'copy' : 'none';
        }}
        onDragLeave={dragLeave}
        onDrop={dropFile}
      >
        <span className="pilot-roster-drop-icon"><Upload size={25} aria-hidden="true" /></span>
        <strong>{dragging ? 'Suelta el archivo aquí' : 'Arrastra tu CSV hasta aquí'}</strong>
        <p id="pilot-roster-file-hint">Un archivo CSV UTF-8 · Máximo 512 KiB y 1000 filas</p>
        <input ref={inputRef} hidden type="file" aria-label="Archivo CSV" accept=".csv,text/csv" disabled={busy}
          onChange={(event) => {
            if (event.currentTarget.files?.length) selectFile(event.currentTarget.files);
            event.currentTarget.value = '';
          }} />
        <button type="button" className="school-button secondary" onClick={() => inputRef.current?.click()}
          aria-describedby="pilot-roster-file-hint" disabled={busy}>
          <FolderOpen size={16} aria-hidden="true" /> {file ? 'Cambiar archivo' : 'Seleccionar archivo'}
        </button>
      </div>
      <div aria-live="polite">
        {file && <div className="pilot-roster-file">
          <span className="pilot-roster-file-icon"><FileSpreadsheet size={20} aria-hidden="true" /></span>
          <div className="pilot-roster-file-info">
            <strong>{file.name}</strong>
            <span>{fileSize(file.size)} · Archivo seleccionado</span>
          </div>
          <button type="button" className="school-button secondary" disabled={busy}
            onClick={() => selectFile([])}>
            <X size={15} aria-hidden="true" /> Quitar archivo
          </button>
        </div>}
      </div>
      <div className="pilot-roster-actions">
        <p className="school-help">Columnas: codigo, nombre, grupo, vigente_desde, vigente_hasta.</p>
        <button className="school-button" disabled={!file || busy}>Ver vista previa</button>
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
    </form>
    {result && <p role="status" className="school-help">
      Importación guardada. Alumnos nuevos: {result.added_students} · Matrículas nuevas:{' '}
      {result.added_enrollments} · Sin cambios: {result.unchanged}. <Link to="/ingreso-hoy">Ver Ingreso de hoy</Link>
    </p>}
    {preview && <>
      {preview.issues.length > 0 && <div role="alert" className="form-error">
        <p>Corrige el CSV antes de importar.</p>
        <ul>{preview.issues.map((issue) => <li key={issue.line}>Línea {issue.line}: {issue.message}</li>)}</ul>
      </div>}
      {preview.rows.length > 0 && <DataTable heads={['Código', 'Nombre', 'Grupo', 'Desde', 'Hasta (no incluida)', 'Acción']}>
        {preview.rows.map((row) => <tr key={row.line}>
          <td>{row.code}</td><td>{row.name}</td><td>{row.section}</td>
          <td>{row.valid_from}</td><td>{row.valid_until}</td>
          <td><Badge tone={row.action === 'conflict' ? 'red' : 'neutral'}>{labels[row.action]}</Badge></td>
        </tr>)}
      </DataTable>}
      {preview.issues.length === 0 && !result && <div className="school-toolbar">
        <button type="button" className="school-button" disabled={busy} onClick={confirm}>Confirmar importación</button>
      </div>}
    </>}
  </Panel>;
}
