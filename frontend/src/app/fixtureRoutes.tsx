import { routes as applicationRoutes } from './routes';
import { AppShell } from './layout/AppLayout';
import { SchoolProvider } from './providers/SchoolProvider';

// El repositorio de ejemplos queda aislado en las pruebas del prototipo.
export const routes = applicationRoutes.map(route => ({
  ...route, element: <SchoolProvider><AppShell /></SchoolProvider>,
}));
