import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../../../app/fixtureRoutes';
import { storageKey } from '../../../shared/school/repository';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);
const open = () =>
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: ['/gestion/usuarios'] })}
    />,
  );
describe('gestión de usuarios y permisos', () => {
  it('activa la consulta necesaria al habilitar una acción y retira acciones al quitar la consulta', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: /Roles y permisos/ }));
    const card = screen.getByRole('heading', { name: 'Consulta' }).closest('article')!;
    await userEvent.click(within(card).getByRole('button', { name: 'Configurar permisos' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Resolver casos' }));
    expect(
      (within(dialog).getByRole('checkbox', { name: 'Ver casos pendientes' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Ver casos pendientes' }));
    expect(
      (within(dialog).getByRole('checkbox', { name: 'Resolver casos' }) as HTMLInputElement)
        .checked,
    ).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar permisos' }));
    expect(JSON.parse(localStorage.getItem(storageKey)!).rolePermissions.Consulta).not.toContain(
      'revision.resolver',
    );
  });
  it('crea un usuario con correo y rol', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Nombre completo'), 'Secretaría escolar');
    await userEvent.type(
      within(dialog).getByLabelText('Correo electrónico'),
      'secretaria@trener.example',
    );
    await userEvent.selectOptions(within(dialog).getByLabelText('Rol'), 'Operador');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar usuario' }));
    const row = screen.getByRole('row', { name: /Secretaría escolar/ });
    expect(within(row).getByText('Operador')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(storageKey)!).users).toHaveLength(4);
  });
  it('configura capacidades de un rol y las conserva al recargar', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: /Roles y permisos/ }));
    const card = screen.getByRole('heading', { name: 'Operador' }).closest('article')!;
    await userEvent.click(within(card).getByRole('button', { name: 'Configurar permisos' }));
    let dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Exportar registros' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar permisos' }));
    expect(JSON.parse(localStorage.getItem(storageKey)!).rolePermissions.Operador).toContain(
      'reportes.exportar',
    );
    cleanup();
    open();
    await userEvent.click(screen.getByRole('button', { name: /Roles y permisos/ }));
    await userEvent.click(
      within(screen.getByRole('heading', { name: 'Operador' }).closest('article')!).getByRole(
        'button',
        { name: 'Configurar permisos' },
      ),
    );
    dialog = screen.getByRole('dialog');
    expect(
      (within(dialog).getByRole('checkbox', { name: 'Exportar registros' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });
  it('no desactiva al último administrador activo', async () => {
    open();
    await userEvent.click(
      within(screen.getByRole('row', { name: /administracion@trener.example/ })).getByRole(
        'button',
        { name: 'Desactivar' },
      ),
    );
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Desactivar usuario' }),
    );
    expect(screen.getByText('Debe permanecer al menos un administrador activo.')).toBeTruthy();
    expect(
      within(screen.getByRole('row', { name: /administracion@trener.example/ })).getByText(
        'Activo',
      ),
    ).toBeTruthy();
  });
});
