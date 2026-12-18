// Contrato del prototipo local; no es todavía el contrato de la API productiva.
export type Level = 'Inicial' | 'Primaria' | 'Secundaria';
export type Year = { id: string; name: string; start: string; until: string };
export type Grade = { id: string; level: Level; name: string };
export type Section = { id: string; yearId: string; gradeId: string; name: string };
export type DocumentType = 'DNI' | 'CE' | 'PASAPORTE';
export type Student = {
  id: string;
  code: string;
  name: string;
  documentType?: DocumentType;
  documentNumber?: string;
  birthDate?: string;
  createdAt?: string;
  updatedAt?: string;
};
export type Enrollment = {
  id: string;
  studentId: string;
  yearId: string;
  from: string;
  until: string;
};
export type Placement = {
  id: string;
  enrollmentId: string;
  sectionId: string;
  from: string;
  until: string;
};
export type Schedule = {
  id: string;
  name: string;
  opens: string;
  punctual: string;
  closes: string;
  weekdays: number[];
};
export type ScheduleAssignment = {
  id: string;
  sectionId: string;
  scheduleId: string;
  from: string;
  until: string;
};
export type CalendarOverride = {
  id: string;
  date: string;
  sectionId: string;
  scheduleId: string | null;
  reason: string;
};
export type Camera = { id: string; name: string; location: string; enabled: boolean };
export type IdentityLink = { id: string; externalRef: string; studentId: string };
export type Mark = {
  id: string;
  enrollmentId: string;
  sectionId: string;
  date: string;
  occurredAt: string;
  scheduleId: string;
  status: 'punctual' | 'late';
  origin: 'auto' | 'manual';
  eventIds: string[];
  voided: boolean;
};
export type SourceInput = {
  sourceId: string;
  identityRef: string;
  cameraId: string;
  occurredAt: string;
  crossed: boolean;
};
export type Observation = SourceInput & {
  id: string;
  receivedAt: string;
  receipts: number;
  reason: string;
  studentId?: string;
  markId?: string;
  review: 'open' | 'closed' | 'none';
  resolution?: string;
};
export type Role = 'Administrador' | 'Operador' | 'Consulta';
export type Permission =
  | 'asistencia.ver'
  | 'asistencia.manual'
  | 'asistencia.corregir'
  | 'salones.ver'
  | 'revision.ver'
  | 'revision.resolver'
  | 'reportes.ver'
  | 'reportes.exportar'
  | 'estudiantes.gestionar'
  | 'matriculas.gestionar'
  | 'estructura.gestionar'
  | 'horarios.gestionar'
  | 'usuarios.gestionar'
  | 'camaras.gestionar';
export type DemoUser = { id: string; name: string; role: Role; active: boolean; email?: string };
export type Audit = {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
};
export type SchoolData = {
  schemaVersion: 1;
  institution: { name: string; site: string };
  years: Year[];
  grades: Grade[];
  sections: Section[];
  students: Student[];
  enrollments: Enrollment[];
  placements: Placement[];
  schedules: Schedule[];
  scheduleAssignments: ScheduleAssignment[];
  calendar: CalendarOverride[];
  cameras: Camera[];
  identities: IdentityLink[];
  marks: Mark[];
  observations: Observation[];
  users: DemoUser[];
  rolePermissions?: Partial<Record<Role, Permission[]>>;
  audit: Audit[];
};
export const levels: Level[] = ['Inicial', 'Primaria', 'Secundaria'];
export const roles: Role[] = ['Administrador', 'Operador', 'Consulta'];
export const uid = () => crypto.randomUUID();
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
export const inPeriod = (date: string, period: { from: string; until: string }) =>
  period.from <= date && date < period.until;
export function requireDate(value: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(`${value}T12:00:00Z`)) ||
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value
  )
    throw new Error('Usa una fecha válida.');
  return value;
}
export function limaParts(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(iso))
    throw new Error('La observación debe incluir fecha, hora y zona horaria.');
  requireDate(iso.slice(0, 10));
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) throw new Error('Fecha de observación inválida.');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (key: string) => parts.find((p) => p.type === key)?.value;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
    seconds:
      Number(get('hour')) * 3600 +
      Number(get('minute')) * 60 +
      Number(get('second')) +
      date.getUTCMilliseconds() / 1000,
  };
}
export const clockSeconds = (time: string) =>
  Number(time.slice(0, 2)) * 3600 + Number(time.slice(3, 5)) * 60;
export const localInstant = (date: string, time: string) => {
  requireDate(date);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Usa una hora válida.');
  return `${date}T${time}:00-05:00`;
};
export const sectionLabel = (data: SchoolData, id: string) => {
  const section = data.sections.find((s) => s.id === id);
  const grade = data.grades.find((g) => g.id === section?.gradeId);
  return section && grade ? `${grade.level} · ${grade.name} ${section.name}` : 'Sin sección';
};
export const studentName = (data: SchoolData, id?: string) =>
  data.students.find((s) => s.id === id)?.name || 'Sin alumno asignado';
export function audit(data: SchoolData, action: string, target: string, detail: string) {
  data.audit.unshift({
    id: uid(),
    at: new Date().toISOString(),
    actor: 'Sesión local',
    action,
    target,
    detail,
  });
}
export function requireText(value: string, label: string) {
  if (!value.trim()) throw new Error(`Completa ${label}.`);
  if (value.trim().length > 180) throw new Error(`${label}: máximo 180 caracteres.`);
  return value.trim();
}
