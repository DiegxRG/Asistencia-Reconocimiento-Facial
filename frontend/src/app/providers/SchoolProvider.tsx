import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { schoolRepository, storageKey } from '../../shared/school/repository';
import { today, type SchoolData } from '../../shared/school/types';
import { dateForYear, initialYearId } from '../../shared/school/academicContext';
import { Toast } from '../../shared/ui/Toast';

type Mutation = (draft: SchoolData) => void;
type SchoolContextValue = {
  live?: boolean;
  data: SchoolData;
  day: string;
  setDay: (day: string) => void;
  yearId: string;
  setYearId: (id: string) => void;
  run: (change: Mutation, message?: string) => boolean;
};
export const SchoolContext = createContext<SchoolContextValue | null>(null);
export function SchoolProvider({ children }: { children: ReactNode }) {
  const [loaded] = useState(() => {
    try {
      return { data: schoolRepository.load(), error: '' };
    } catch (error) {
      return {
        data: null,
        error: error instanceof Error ? error.message : 'No se puede leer el almacenamiento local.',
      };
    }
  });
  const [data, setData] = useState(loaded.data);
  const current = useRef(data);
  const baseline = useRef<string | null | undefined>(undefined);
  if (baseline.current === undefined && loaded.data) {
    try {
      baseline.current = localStorage.getItem(storageKey);
    } catch {
      baseline.current = null;
    }
  }
  const [day, setDay] = useState(today);
  const [yearId, setYearId] = useState(() =>
    loaded.data ? initialYearId(loaded.data, today()) : '',
  );
  const [message, setMessage] = useState('');
  function changeYear(id: string) {
    const year = current.current?.years.find((item) => item.id === id);
    if (!year) return;
    setYearId(id);
    setDay((date) => dateForYear(date, year));
  }
  function run(change: Mutation, success = 'Los cambios se guardaron correctamente.') {
    try {
      if (!current.current) throw new Error('No se pueden modificar los datos.');
      if (localStorage.getItem(storageKey) !== baseline.current)
        throw new Error(
          'Los datos cambiaron en otra pestaña. Recarga antes de guardar para no sobrescribirlos.',
        );
      const draft = structuredClone(current.current);
      change(draft);
      schoolRepository.save(draft); // Si falla la escritura, no presentar el cambio como guardado.
      baseline.current = JSON.stringify(draft);
      current.current = draft;
      setData(draft);
      setMessage(success);
      return true;
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo guardar. Revisa el espacio disponible del navegador.',
      );
      return false;
    }
  }
  if (!data)
    return (
      <main className="storage-error">
        <h1>No se pudieron cargar los datos</h1>
        <p role="alert">{loaded.error}</p>
        <p>
          Revisa el almacenamiento del sitio antes de continuar. No usamos los registros del backend
          como sustituto.
        </p>
      </main>
    );
  return (
    <SchoolContext.Provider value={{ data, day, setDay, yearId, setYearId: changeYear, run }}>
      {children}
      {message && <Toast message={message} onClose={() => setMessage('')} />}
    </SchoolContext.Provider>
  );
}
export function useSchool() {
  const value = useContext(SchoolContext);
  if (!value) throw new Error('Falta SchoolProvider.');
  return value;
}
