import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Inbox,
  Search,
  X,
} from 'lucide-react';
import { Dialog } from './Dialog';

export function Panel({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="school-panel">
      <header className="school-panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}
export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'amber' | 'red';
}) {
  return (
    <span className={`school-badge ${tone}`}>
      <span className="badge-dot" aria-hidden="true" />
      {children}
    </span>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="school-empty">
      <span className="empty-symbol">
        <Inbox size={25} aria-hidden="true" />
      </span>
      <strong>No hay resultados para mostrar</strong>
      <p>{children}</p>
    </div>
  );
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="school-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Help({ children }: { children: ReactNode }) {
  return <p className="school-help">{children}</p>;
}
export function FormDialog({
  title,
  onClose,
  onSubmit,
  children,
  submit = 'Guardar cambios',
}: {
  title: string;
  onClose: () => void;
  onSubmit: (form: FormData) => boolean;
  children: ReactNode;
  submit?: string;
}) {
  const [error, setError] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      if (onSubmit(new FormData(event.currentTarget))) onClose();
      else setError('No se guardó el cambio. Revisa el detalle en la notificación.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Revisa los datos.');
    }
  }
  return (
    <Dialog titleId="school-dialog-title" onClose={onClose}>
      <span className="dialog-symbol">
        <CheckCheck size={22} aria-hidden="true" />
      </span>
      <h2 id="school-dialog-title">{title}</h2>
      <form className="school-form" onSubmit={handle} autoComplete="off">
        {children}
        {error && (
          <p ref={errorRef} className="form-error" role="alert" tabIndex={-1}>
            {error}
          </p>
        )}
        <div className="school-actions">
          <button type="button" className="school-button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button className="school-button">
            <Check size={16} aria-hidden="true" />
            {submit}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export const textValue = (form: FormData, name: string) => String(form.get(name) || '');
function nodeText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(' ');
  if (isValidElement<{ children?: ReactNode; name?: string; code?: string }>(node)) {
    if (node.props.name) return `${node.props.name} ${node.props.code || ''}`;
    return nodeText(node.props.children);
  }
  return '';
}
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const tableCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
export function DataTable({
  heads,
  children,
  searchValue,
  onSearchChange,
}: {
  heads: string[];
  children: ReactNode;
  searchValue?: string;
  onSearchChange?: (query: string) => void;
}) {
  const id = useId();
  const [localQuery, setLocalQuery] = useState(''),
    [sort, setSort] = useState<{ column: number; descending: boolean } | null>(null),
    [page, setPage] = useState(0),
    [size, setSize] = useState(10),
    [compact, setCompact] = useState(false);
  const query = searchValue ?? localQuery;
  function setQuery(value: string) {
    setLocalQuery(value);
    onSearchChange?.(value);
    setPage(0);
  }
  const rows = Children.toArray(children);
  const filtered = useMemo(() => {
    const visible = rows.filter((row) => normalize(nodeText(row)).includes(normalize(query)));
    if (sort)
      visible.sort((a, b) => {
        const cells = (row: ReactNode) =>
          isValidElement<{ children: ReactNode }>(row) ? Children.toArray(row.props.children) : [];
        return (
          tableCollator.compare(nodeText(cells(a)[sort.column]), nodeText(cells(b)[sort.column])) *
          (sort.descending ? -1 : 1)
        );
      });
    return visible;
  }, [rows, query, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / size)),
    currentPage = Math.min(page, pages - 1);
  return (
    <div className={`data-table ${compact ? 'is-compact' : ''}`}>
      {(rows.length > 0 || query) && (
        <div className="table-command-bar">
          <div className="table-search">
            <Search size={16} aria-hidden="true" />
            <label className="sr-only" htmlFor={`table-search-${id}`}>
              Buscar en tabla {heads[0]}
            </label>
            <input
              type="search"
              id={`table-search-${id}`}
              placeholder="Buscar en esta tabla…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                className="icon-button"
                aria-label="Limpiar búsqueda de tabla"
                onClick={() => setQuery('')}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="table-command-options">
            <span>{filtered.length} registros</span>
            <button
              className="table-density"
              aria-pressed={compact}
              onClick={() => setCompact((value) => !value)}
            >
              Vista compacta
            </button>
          </div>
        </div>
      )}
      <div
        className="school-table-wrap"
        role="region"
        aria-label={`Tabla de ${heads[0]}`}
        tabIndex={0}
      >
        <table className="school-table">
          <thead>
            <tr>
              {heads.map((h, column) => (
                <th
                  key={h}
                  scope="col"
                  aria-sort={
                    sort?.column === column
                      ? sort.descending
                        ? 'descending'
                        : 'ascending'
                      : 'none'
                  }
                >
                  {column === heads.length - 1 && /acci|detalle|resoluci/i.test(h) ? (
                    h
                  ) : (
                    <button
                      className="table-sort"
                      onClick={() => {
                        setSort({
                          column,
                          descending: sort?.column === column && !sort.descending,
                        });
                        setPage(0);
                      }}
                    >
                      {h}
                      {sort?.column === column ? (
                        sort.descending ? (
                          <ArrowDown size={13} aria-hidden="true" />
                        ) : (
                          <ArrowUp size={13} aria-hidden="true" />
                        )
                      ) : (
                        <ChevronsUpDown size={13} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{filtered.slice(currentPage * size, (currentPage + 1) * size)}</tbody>
        </table>
      </div>
      {query && !filtered.length && (
        <Empty>No encontramos coincidencias con “{query}”. Cambia la búsqueda o los filtros.</Empty>
      )}
      {rows.length > 0 && (
        <div className="table-pagination">
          <span aria-live="polite">
            {filtered.length ? currentPage * size + 1 : 0}–
            {Math.min((currentPage + 1) * size, filtered.length)} de {filtered.length} registros
          </span>
          <div>
            <label htmlFor={`page-size-${id}`}>Por página</label>
            <select
              id={`page-size-${id}`}
              value={size}
              onChange={(e) => {
                setSize(Number(e.target.value));
                setPage(0);
              }}
            >
              {[10, 20, 50].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <button
              className="icon-button"
              aria-label={`Página anterior, tabla ${heads[0]}`}
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <span>
              {currentPage + 1} / {pages}
            </span>
            <button
              className="icon-button"
              aria-label={`Página siguiente, tabla ${heads[0]}`}
              disabled={currentPage >= pages - 1}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
