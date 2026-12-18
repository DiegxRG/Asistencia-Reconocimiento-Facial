import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { SchoolContext } from './SchoolProvider';
import { projectSchool, type SchoolSnapshot } from './projectSchool';
import { today, type SchoolData } from '../../shared/school/types';
import { Toast } from '../../shared/ui/Toast';

export function LiveSchoolProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    window.addEventListener("trener:review", update);
    return () => window.removeEventListener("trener:review", update);
  }, []);
  const [day, setDay] = useState(today);
  const [data, setData] = useState<SchoolData>();
  const [error, setError] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function load() {
      try {
        const res = await fetch('/api/pilot/ingress/school?day=' + encodeURIComponent(day), {
          signal: controller.signal, cache: 'no-store',
        });
        if (!res.ok) throw new Error();
        const snapshot: SchoolSnapshot = await res.json();
        if (!controller.signal.aborted) {
          setData(projectSchool(snapshot));
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(load, 5000);
      }
    }
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [day, pathname, revision]);
  if (!data) return <main className="storage-error" role="status">{error ?
    'No se pudo consultar el padrón. Reintentando la conexión con TRENER…' : 'Cargando padrón escolar…'}</main>;
  return <SchoolContext.Provider value={{
    live: true, data, day, yearId: day.slice(0, 4), setDay: date => {
      if (date !== day && date <= today()) { setData(undefined); setDay(date); }
    }, setYearId: year => setDay(year + '-01-01'),
    run: () => {
      setMessage('Vista de consulta. Usa Ingreso de hoy, Padrón o Jornada para registrar cambios en la base escolar.');
      return false;
    },
  }}>
    {error && <div role="alert" className="school-callout">Sin conexión. Se muestran los últimos datos recibidos.</div>}
    {children}
    {message && <Toast message={message} onClose={() => setMessage('')} />}
  </SchoolContext.Provider>;
}
