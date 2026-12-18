import { Navigate, type RouteObject } from 'react-router-dom';
import { AppLayout } from './layout/AppLayout';
import SchoolAttendancePage from '../features/attendance/pages/SchoolAttendancePage';
import PilotIngressPage from '../features/attendance/pages/PilotIngressPage';
import ClassroomsPage from '../features/classrooms/pages/ClassroomsPage';
import ManagementPage from '../features/management/pages/ManagementPage';
import PilotRosterPage from '../features/management/pages/PilotRosterPage';
import StudentsRegistryPage from '../features/students/pages/StudentsRegistryPage';
import EnrollmentPage from '../features/students/pages/EnrollmentPage';
import OrganizationPage from '../features/organization/pages/OrganizationPage';
import SchedulesPage from '../features/schedules/pages/SchedulesPage';
import CalendarPage from '../features/schedules/pages/CalendarPage';
import PilotSchedulePage from '../features/schedules/pages/PilotSchedulePage';
import ReviewPage from '../features/review/pages/ReviewPage';
import CamerasPage from '../features/cameras/pages/CamerasPage';
import UsersPage from '../features/users/pages/UsersPage';
import ReportsPage from '../features/reports/pages/ReportsPage';
export type PageMetadata = { breadcrumb: string; title: string; description?: string };
const page = (title: string) => ({ breadcrumb: title, title });
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <SchoolAttendancePage />, handle: page('Control de ingresos') },
      { path: 'ingreso-hoy', element: <PilotIngressPage />, handle: page('Ingreso de hoy') },
      { path: 'salones', element: <ClassroomsPage />, handle: page('Salones') },
      { path: 'revision', element: <ReviewPage />, handle: page('Revisión de ingresos') },
      { path: 'reportes', element: <ReportsPage />, handle: page('Reportes de asistencia') },
      { path: 'gestion', element: <ManagementPage />, handle: page('Gestión del colegio') },
      { path: 'gestion/padron-piloto', element: <PilotRosterPage />, handle: page('Padrón escolar') },
      { path: 'gestion/jornada-piloto', element: <PilotSchedulePage />, handle: page('Jornada escolar') },
      {
        path: 'gestion/estudiantes',
        element: <StudentsRegistryPage />,
        handle: page('Estudiantes'),
      },
      { path: 'gestion/matriculas', element: <EnrollmentPage />, handle: page('Matrículas') },
      {
        path: 'gestion/estructura',
        element: <OrganizationPage />,
        handle: page('Estructura académica'),
      },
      { path: 'gestion/horarios', element: <SchedulesPage />, handle: page('Horarios de ingreso') },
      { path: 'gestion/calendario', element: <CalendarPage />, handle: page('Calendario escolar') },
      { path: 'gestion/usuarios', element: <UsersPage />, handle: page('Usuarios y permisos') },
      { path: 'gestion/camaras', element: <CamerasPage />, handle: page('Cámaras e identidades') },
      { path: 'organizacion', element: <Navigate to="/salones" replace /> },
      { path: 'estudiantes', element: <Navigate to="/gestion/estudiantes" replace /> },
      { path: 'horarios', element: <Navigate to="/gestion/horarios" replace /> },
      { path: 'usuarios', element: <Navigate to="/gestion/usuarios" replace /> },
      { path: 'camaras', element: <Navigate to="/gestion/camaras" replace /> },
      { path: 'eventos', element: <Navigate to="/gestion/camaras" replace /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
