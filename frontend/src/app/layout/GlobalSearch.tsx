import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Search, Users, CornerDownLeft } from 'lucide-react';
import { navigationItems } from '../navigation';
import { useSchool } from '../providers/SchoolProvider';
import { Dialog } from '../../shared/ui/Dialog';

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export function GlobalSearch() {
  const { data } = useSchool();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuery('');
        setOpen((value) => !value);
      }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, []);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  const results = useMemo(() => {
    const term = normalize(query.trim());
    const modules = navigationItems
      .filter((item) => normalize(item.label).includes(term))
      .map((item) => ({ ...item, key: item.to, kind: 'Módulo' }));
    const students = term
      ? data.students
          .filter((student) => normalize(`${student.name} ${student.code}`).includes(term))
          .map((student) => ({
            key: student.id,
            to: `/gestion/estudiantes?buscar=${encodeURIComponent(student.code)}`,
            label: student.name,
            description: student.code,
            Icon: Users,
            kind: 'Estudiante',
          }))
      : [];
    return [...modules, ...students].slice(0, 14);
  }, [query, data.students]);
  return (
    <>
      <button
        className="global-search-trigger"
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
        aria-label="Buscar módulos o estudiantes"
      >
        <Search size={17} aria-hidden="true" />
        <span>Buscar en Trener…</span>
        <kbd>Ctrl K</kbd>
      </button>
      {open && (
        <Dialog titleId="global-search-title" onClose={() => setOpen(false)}>
          <div className="command-heading">
            <Search size={21} aria-hidden="true" />
            <h2 id="global-search-title">Encuentra lo que necesitas</h2>
          </div>
          <label className="command-input">
            <span className="sr-only">Buscar módulos o estudiantes</span>
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Un módulo, nombre o código…"
              autoComplete="off"
            />
          </label>
          <div className="command-results" aria-live="polite">
            {results.map(({ key, to, label, description, Icon, kind }) => (
              <Link key={key} to={to} className="command-result" onClick={() => setOpen(false)}>
                <span className="command-result-icon">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <span>
                  <small>{kind}</small>
                  <strong>{label}</strong>
                  <p>{description}</p>
                </span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            ))}
            {!results.length && (
              <p className="command-no-results">
                No encontramos resultados. Prueba un nombre, código o módulo diferente.
              </p>
            )}
          </div>
          <div className="command-footer">
            <span>
              <kbd>Tab</kbd> recorrer resultados
            </span>
            <span>
              <CornerDownLeft size={13} aria-hidden="true" /> abrir <kbd>Esc</kbd> cerrar
            </span>
          </div>
        </Dialog>
      )}
    </>
  );
}
