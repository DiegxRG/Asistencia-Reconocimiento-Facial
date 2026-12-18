import { useEffect, useRef, useState } from 'react';
import type { StudentSearchResult, StudentSearchSource } from '../data/studentSearch';

export function useStudentSearch(
  source: StudentSearchSource,
  query: string,
  yearId: string,
  enabled = true,
) {
  const [response, setResponse] = useState<{
    source: StudentSearchSource;
    query: string;
    yearId: string;
    result?: StudentSearchResult;
    error?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const sequence = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController(),
      request = ++sequence.current;
    const timer = window.setTimeout(
      () => {
        source
          .search({ query, yearId, limit: query.trim() ? 10 : 5, signal: controller.signal })
          .then((result) => {
            if (!controller.signal.aborted && request === sequence.current)
              setResponse({ source, query, yearId, result });
          })
          .catch((error) => {
            if (!controller.signal.aborted && request === sequence.current)
              setResponse({
                source,
                query,
                yearId,
                error: error instanceof Error ? error.message : 'No se pudo completar la búsqueda.',
              });
          });
      },
      query.trim() ? 250 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [source, query, yearId, attempt, enabled]);
  const current =
    response?.source === source && response.query === query && response.yearId === yearId
      ? response
      : null;
  return {
    result: enabled ? current?.result : undefined,
    pending: enabled && !current,
    error: enabled ? current?.error : undefined,
    retry: () => {
      setResponse(null);
      setAttempt((value) => value + 1);
    },
  };
}
