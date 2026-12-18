export type PilotMark = {
  id: string;
  occurred_at: string;
  recorded_at: string;
  punctuality: 'on_time' | 'late';
  origin: 'manual' | 'automatic';
  actor: string;
  verification: string;
  protect_reviewed?: boolean;
};

export type PilotStudent = {
  code: string;
  name: string;
  section: string;
  mark: PilotMark | null;
};

export type PilotDay = {
  reset_at?: string | null;
  mode?: { automatic: boolean; preferred?: boolean; ready: boolean };
  school_date: string;
  today: string;
  timezone: string;
  gate: string;
  entry_time: string;
  tolerance_minutes: number;
  on_time_until: string;
  is_open: boolean;
  exception_reason: string | null;
  actor: string;
  students: PilotStudent[];
  protect_suggestions: ProtectSuggestion[];
};

export type ProtectSuggestion = {
  source?: 'webhook' | 'history';
  resolution?: string;
  retry_attempt?: number;
  receipt_id?: string;
  label?: string;
  id: string;
  detected_at: string;
  student_code: string | null;
  review_reason: 'multiple_groups' | 'unverified' | 'no_link' | 'not_enrolled' | 'closed_day' | null;
};

type ManualIngress = {
  school_date: string;
  student_code: string;
  arrival_time: string;
  verification: string;
  protect_suggestion_id?: string;
  receipt_id?: string;
};

const endpoint = '/api/pilot/ingress';

export function closeAlert(suggestion_id: string, school_date: string, reason: string) {
  return request<{ closed: boolean }>(endpoint + '/close-alert', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Trener-Local': '1' },
    body: JSON.stringify({ suggestion_id, school_date, reason }),
  }, 'No se pudo cerrar el aviso.');
}

export function resetDemo(day: PilotDay) {
  return request<{ reset_at: string; marks: number }>(endpoint + '/reset-demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Trener-Local': '1' },
    body: JSON.stringify({ school_date: day.school_date, reset_at: day.reset_at ?? null, confirm: true }),
  }, 'No se pudo reiniciar la demo. Actualiza la jornada.');
}

export function changeMode(automatic: boolean, school_date: string, entry_only: boolean) {
  return request<{ automatic: boolean; preferred?: boolean; ready: boolean }>(endpoint + '/mode', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Trener-Local': '1' },
    body: JSON.stringify({ automatic, school_date, entry_only }),
  }, 'No se pudo cambiar el modo de ingreso.');
}

export function linkProfile(suggestion_id: string, student_code: string, school_date: string) {
  return request<{ linked: boolean }>(endpoint + '/link', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ suggestion_id, student_code, school_date }),
  }, 'No se pudo vincular el perfil.');
}

async function request<T>(url: string, options: RequestInit, failure: string): Promise<T> {
  const response = await fetch(url, { ...options, headers: { Accept: 'application/json', ...options.headers } });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : failure);
  }
  return data as T;
}

export function getPilotDay(day: string, signal: AbortSignal) {
  const query = day ? `?${new URLSearchParams({ day })}` : '';
  return request<PilotDay>(`${endpoint}${query}`, { method: 'GET', signal }, 'No se pudo cargar la jornada.');
}

export function savePilotIngress(input: ManualIngress) {
  return request<{ created: boolean; mark: PilotMark }>(
    `${endpoint}/manual`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) },
    'No se confirmó el registro. Consulta la jornada antes de volver a intentarlo.',
  );
}
