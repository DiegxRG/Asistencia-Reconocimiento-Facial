import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from './fixtureRoutes';
import { today } from '../shared/school/types';
import * as csv from '../features/reports/lib/csv';
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}
function chooseDate() {
  fireEvent.change(screen.getByLabelText('Fecha de jornada'), {
    target: { value: `${today().slice(0, 4)}-03-02` },
  });
}
describe('navegación y experiencia del portal', () => {
  it('encuentra estudiantes en asistencia sin exigir tildes', async () => {
    open('/');
    chooseDate();
    await userEvent.type(screen.getByLabelText('Buscar en tabla Estudiante'), 'lucia');
    expect(screen.getByRole('row', { name: /Lucía Mendoza/ })).toBeTruthy();
    expect(screen.queryByRole('row', { name: /Mateo Salazar/ })).toBeNull();
  });
  it('busca un estudiante y abre su registro filtrado', async () => {
    const router = open('/salones');
    await userEvent.keyboard('{Control>}k{/Control}');
    const dialog = screen.getByRole('dialog', { name: 'Encuentra lo que necesitas' });
    await userEvent.type(within(dialog).getByRole('searchbox'), 'lucia');
    await userEvent.click(within(dialog).getByRole('link', { name: /Lucía Mendoza/ }));
    expect(router.state.location.pathname).toBe('/gestion/estudiantes');
    expect(router.state.location.search).toBe('?buscar=DEMO-001');
    expect(screen.getByRole('row', { name: /Lucía Mendoza/ })).toBeTruthy();
    expect(screen.queryByRole('row', { name: /Mateo Salazar/ })).toBeNull();
  });
  it('cierra búsqueda con Escape y devuelve foco', async () => {
    open('/');
    const trigger = screen.getByRole('button', { name: 'Buscar módulos o estudiantes' });
    await userEvent.click(trigger);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
  it('pliega realmente el contenido del menú y conserva iconos, enlaces y preferencia', async () => {
    open('/');
    expect(screen.getByAltText('Colegio Trener')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Plegar navegación' }));
    expect(screen.queryByAltText('Colegio Trener')).toBeNull();
    expect(screen.queryByText('Gestión del colegio')).toBeNull();
    expect(screen.getByRole('link', { name: 'Gestión del colegio' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Expandir navegación' })).toBeTruthy();
    expect(document.querySelector('.school-sidebar[data-compact="true"]')).toBeTruthy();
    expect(sessionStorage.getItem('trener.nav.collapsed')).toBe('true');
    cleanup();
    open('/');
    expect(screen.getByRole('button', { name: 'Expandir navegación' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Expandir navegación' }));
    expect(screen.getByAltText('Colegio Trener')).toBeTruthy();
  });
  it('abre y cierra las opciones administrativas sin salir de la tarea diaria', async () => {
    open('/');
    expect(screen.queryByRole('link', { name: 'Matrículas' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar opciones de gestión' }));
    expect(screen.getByRole('link', { name: 'Matrículas' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar opciones de gestión' }));
    expect(screen.queryByRole('link', { name: 'Matrículas' })).toBeNull();
  });
  it('exporta solo los resultados de la búsqueda del reporte', async () => {
    const download = vi.spyOn(csv, 'downloadCsv').mockImplementation(() => {});
    open('/reportes');
    chooseDate();
    await userEvent.type(screen.getByLabelText('Buscar en tabla Estudiante'), 'lucia');
    expect(screen.queryByRole('row', { name: /Mateo Salazar/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Descargar CSV' }));
    const rows = download.mock.calls[0][1];
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain('Lucía Mendoza');
    await userEvent.clear(screen.getByLabelText('Buscar en tabla Estudiante'));
    expect(screen.getByRole('row', { name: /Mateo Salazar/ })).toBeTruthy();
  });
  it('en móvil contiene el foco y permite cerrar con Escape', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    open('/');
    expect(screen.queryByRole('navigation', { name: 'Navegación principal' })).toBeNull();
    const trigger = screen.getByRole('button', { name: 'Abrir menú' });
    await userEvent.click(trigger);
    const menu = screen.getByRole('dialog', { name: 'Menú principal' });
    expect(document.body.style.overflow).toBe('hidden');
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(
      within(menu).getByRole('button', { name: 'Mostrar opciones de gestión' }),
    );
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(within(menu).getByRole('link', { name: 'Trener, inicio' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  });
});
