import {
  Activity,
  BookUser,
  Building2,
  CalendarDays,
  Camera,
  ClipboardCheck,
  Clock3,
  GraduationCap,
  School,
  ShieldCheck,
  Users,
} from 'lucide-react';
export const dailyNavigation = [
  {
    to: '/ingreso-hoy',
    label: 'Ingreso de hoy',
    description: 'Consulta la asistencia por salón y revisa los ingresos pendientes.',
    Icon: ClipboardCheck,
  },
  {
    to: '/',
    label: 'Asistencia',
    description: 'Asistencia de la jornada por nivel, grado y sección.',
    Icon: ClipboardCheck,
  },
  {
    to: '/salones',
    label: 'Salones',
    description: 'Niveles, grados y asistencia de cada salón.',
    Icon: School,
  },
  {
    to: '/revision',
    label: 'Revisión',
    description: 'Casos pendientes y decisiones de ingreso.',
    Icon: ShieldCheck,
  },
  {
    to: '/reportes',
    label: 'Reportes',
    description: 'Resultados y exportaciones de asistencia.',
    Icon: Activity,
  },
];
export const managementNavigation = [
  {
    to: '/gestion/jornada-piloto',
    label: 'Jornada escolar',
    description: 'Configura horario, tolerancia y excepciones para Ingreso de hoy.',
    Icon: Clock3,
  },
  {
    to: '/gestion/padron-piloto',
    label: 'Padrón escolar',
    description: 'Revisa e importa el padrón escolar desde un CSV.',
    Icon: BookUser,
  },
  {
    to: '/gestion/estudiantes',
    label: 'Estudiantes',
    description: 'Registro y datos de los estudiantes.',
    Icon: Users,
  },
  {
    to: '/gestion/matriculas',
    label: 'Matrículas',
    description: 'Matrículas, traslados y vigencias.',
    Icon: BookUser,
  },
  {
    to: '/gestion/estructura',
    label: 'Estructura académica',
    description: 'Años lectivos, niveles, grados y secciones.',
    Icon: GraduationCap,
  },
  {
    to: '/gestion/horarios',
    label: 'Horarios de ingreso',
    description: 'Plantillas y asignaciones por salón.',
    Icon: Clock3,
  },
  {
    to: '/gestion/calendario',
    label: 'Calendario escolar',
    description: 'Días especiales y cambios de horario.',
    Icon: CalendarDays,
  },
  {
    to: '/gestion/usuarios',
    label: 'Usuarios y permisos',
    description: 'Usuarios, roles y capacidades de acceso.',
    Icon: ShieldCheck,
  },
  {
    to: '/gestion/camaras',
    label: 'Cámaras e identidades',
    description: 'Equipos, identidades y observaciones.',
    Icon: Camera,
  },
];
export const managementRoot = {
  to: '/gestion',
  label: 'Gestión del colegio',
  description: 'Registros y configuración del colegio.',
  Icon: Building2,
};
export const navigationGroups = [
  { label: 'Día a día', items: dailyNavigation },
  { label: 'Administración', items: [managementRoot] },
];
export const navigationItems = [...dailyNavigation, managementRoot, ...managementNavigation];
