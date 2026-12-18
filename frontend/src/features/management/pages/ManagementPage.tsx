import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookUser,
  Building2,
  CalendarDays,
  Clock3,
  GraduationCap,
  ScanFace,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';

export default function ManagementPage() {
  const { data, yearId } = useSchool();
  const items = [
    {
      to: '/gestion/jornada-piloto',
      title: 'Jornada escolar',
      text: 'Configura el horario semanal y las excepciones de Ingreso de hoy.',
      value: 'Horario y calendario',
      Icon: Clock3,
      tone: 'green',
    },
    {
      to: '/gestion/padron-piloto',
      title: 'Padrón escolar',
      text: 'Importa estudiantes y matrículas para Ingreso de hoy.',
      value: 'Importación CSV',
      Icon: BookUser,
      tone: 'blue',
    },
    {
      to: '/gestion/estudiantes',
      title: 'Estudiantes',
      text: 'Datos personales y códigos institucionales.',
      value: `${data.students.length} estudiantes`,
      Icon: Users,
      tone: 'violet',
    },
    {
      to: '/gestion/matriculas',
      title: 'Matrículas',
      text: 'Inscripción anual, sección, traslados y retiros.',
      value: `${data.enrollments.filter((e) => e.yearId === yearId).length} matrículas`,
      Icon: BookUser,
      tone: 'blue',
    },
    {
      to: '/gestion/estructura',
      title: 'Estructura académica',
      text: 'Años lectivos, grados y secciones del colegio.',
      value: `${data.sections.filter((s) => s.yearId === yearId).length} secciones`,
      Icon: GraduationCap,
      tone: 'amber',
    },
    {
      to: '/gestion/horarios',
      title: 'Horarios de ingreso',
      text: 'Plantillas y asignación a uno o varios salones.',
      value: `${data.schedules.length} horarios`,
      Icon: Clock3,
      tone: 'green',
    },
    {
      to: '/gestion/calendario',
      title: 'Calendario escolar',
      text: 'Días no lectivos y cambios de horario por fecha.',
      value: `${data.calendar.length} excepciones`,
      Icon: CalendarDays,
      tone: 'rose',
    },
    {
      to: '/gestion/usuarios',
      title: 'Usuarios y permisos',
      text: 'Usuarios, roles y capacidades por módulo.',
      value: `${data.users.length} usuarios`,
      Icon: ShieldCheck,
      tone: 'teal',
    },
    {
      to: '/gestion/camaras',
      title: 'Cámaras e identidades',
      text: 'Equipos, asociaciones y observaciones recibidas.',
      value: `${data.cameras.length} cámaras`,
      Icon: ScanFace,
      tone: 'blue',
    },
  ];
  return (
    <>
      <div className="management-heading">
        <span className="management-emblem">
          <Building2 size={32} aria-hidden="true" />
        </span>
        <div>
          <h2>Todo listo para el día a día</h2>
          <p>Administra aquí los registros y la configuración del colegio.</p>
        </div>
      </div>
      <div className="management-grid">
        {items.map(({ to, title, text, value, Icon, tone }) => (
          <Link className={`management-card tone-${tone}`} key={to} to={to}>
            <span className="management-card-top">
              <span className="management-icon">
                <Icon size={26} strokeWidth={1.6} aria-hidden="true" />
              </span>
              <ArrowUpRight size={19} aria-hidden="true" />
            </span>
            <h2>{title}</h2>
            <p>{text}</p>
            <span className="management-card-count">{value}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
