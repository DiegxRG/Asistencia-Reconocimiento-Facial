import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from './fixtureRoutes';
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw new Error('La UI no debe consultar el backend anterior.');
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}
describe('organización del portal', () => {
  it.each([
    ['/', 'Control de ingresos'],
    ['/salones', 'Salones'],
    ['/revision', 'Revisión de ingresos'],
    ['/reportes', 'Reportes de asistencia'],
    ['/gestion', 'Gestión del colegio'],
    ['/gestion/padron-piloto', 'Padrón escolar'],
    ['/gestion/estudiantes', 'Estudiantes'],
    ['/gestion/matriculas', 'Matrículas'],
    ['/gestion/estructura', 'Estructura académica'],
    ['/gestion/horarios', 'Horarios de ingreso'],
    ['/gestion/calendario', 'Calendario escolar'],
    ['/gestion/usuarios', 'Usuarios y permisos'],
    ['/gestion/camaras', 'Cámaras e identidades'],
  ])('abre %s', async (path, title) => {
    open(path);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
    if (path === '/gestion/camaras') {
      await waitFor(() =>
        expect(fetch).toHaveBeenCalledWith(
          '/api/integrations/unifi/status',
          expect.objectContaining({ method: 'GET' }),
        ),
      );
    } else expect(fetch).not.toHaveBeenCalled();
  });
  it.each(['/laboratorio', '/laboratorio/eventos', '/como-funciona'])(
    'retira la pantalla %s',
    async (path) => {
      const router = open(path);
      await waitFor(() => expect(router.state.location.pathname).toBe('/'));
      expect(screen.queryByRole('link', { name: 'Laboratorio técnico' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Cómo funciona' })).toBeNull();
    },
  );
  it('mantiene la consulta de salones sin controles de mantenimiento', () => {
    open('/salones');
    expect(screen.getByRole('group', { name: 'Niveles educativos' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Crear grado|Crear salón|Nuevo año/ })).toBeNull();
    expect(screen.queryByText('Datos de demostración')).toBeNull();
    expect(screen.queryByRole('button', { name: /Simular|Generar observación/ })).toBeNull();
  });
});
