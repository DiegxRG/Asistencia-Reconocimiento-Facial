import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchConnectivity, type ConnectivityOverview } from '../data/connectivityApi';

export function useConnectivity() {
  const [data, setData] = useState<ConnectivityOverview | null>(null),
    [error, setError] = useState(''),
    [pending, setPending] = useState<'read' | 'check' | null>(null);
  const request = useRef<AbortController | null>(null),
    busy = useRef(false);
  const load = useCallback(async (check = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    busy.current = true;
    setPending(check ? 'check' : 'read');
    try {
      const result = await fetchConnectivity(check, controller.signal);
      if (!controller.signal.aborted) {
        setData(result);
        setError('');
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo consultar el estado.');
    } finally {
      if (!controller.signal.aborted) {
        setPending(null);
        busy.current = false;
      }
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (!busy.current && document.visibilityState !== 'hidden') void load();
    }, 30000);
    return () => {
      window.clearInterval(timer);
      request.current?.abort();
    };
  }, [load]);
  return { data, error, pending, reload: () => load(), check: () => load(true) };
}
