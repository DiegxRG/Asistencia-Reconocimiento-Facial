import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from './fixtureRoutes';
import { schoolRepository, storageKey } from '../shared/school/repository';
import { today, localInstant } from '../shared/school/types';
import { createDemoData } from '../shared/school/seed';
import { receive } from '../features/attendance/domain/ingress';
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const year = () => today().slice(0, 4);
function date() {
  let d = `${year()}-03-02`;
  while ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()))
    d = new Date(new Date(`${d}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
  return d;
}
function chooseDay(value = date()) {
  fireEvent.change(screen.getByLabelText('Fecha de jornada'), { target: { value } });
}
function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}
function saved() {
  return JSON.parse(localStorage.getItem(storageKey)!);
}
describe('flujos del colegio', () => {
  it('abre el año actual y mantiene la fecha dentro del año al cambiar de contexto', () => {
    const data = createDemoData(),
      currentYear = data.years[0],
      next = String(Number(currentYear.name) + 1);
    data.years.push({
      id: 'future',
      name: next,
      start: `${next}-01-01`,
      until: `${Number(next) + 1}-01-01`,
    });
    schoolRepository.save(data);
    open('/salones');
    expect((screen.getByLabelText('Año lectivo') as HTMLSelectElement).value).toBe(currentYear.id);
    fireEvent.change(screen.getByLabelText('Año lectivo'), { target: { value: 'future' } });
    expect(
      (screen.getByLabelText('Fecha de jornada') as HTMLInputElement).value.startsWith(next),
    ).toBe(true);
    expect(screen.queryByText('La fecha está fuera del año lectivo seleccionado.')).toBeNull();
  });
  it('registra un estudiante, lo matricula y conserva el historial del traslado', async () => {
    open('/gestion/estudiantes');
    await userEvent.click(screen.getByRole('button', { name: 'Registrar estudiante' }));
    let dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Código institucional'), 'ALU-010');
    await userEvent.type(within(dialog).getByLabelText('Nombre completo'), 'Ana de prueba');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar estudiante' }));
    expect(screen.getByRole('row', { name: /Ana de prueba/ })).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: /Ir a matrículas/ }));
    chooseDay();
    await userEvent.click(screen.getByRole('button', { name: 'Nueva matrícula' }));
    dialog = screen.getByRole('dialog');
    await userEvent.click(
      await within(dialog).findByRole('button', { name: /Seleccionar a Ana de prueba/ }),
    );
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Primaria' }));
    await userEvent.click(within(dialog).getByRole('radio', { name: '1.º grado' }));
    await userEvent.click(within(dialog).getByRole('radio', { name: /Salón A/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar matrícula' }));
    await userEvent.click(
      within(screen.getByRole('row', { name: /Ana de prueba/ })).getByRole('button', {
        name: 'Trasladar',
      }),
    );
    dialog = screen.getByRole('dialog');
    await userEvent.selectOptions(within(dialog).getByLabelText('Nuevo salón'), 'section-1-B');
    fireEvent.change(within(dialog).getByLabelText('Cambio efectivo desde'), {
      target: { value: `${year()}-06-01` },
    });
    await userEvent.type(within(dialog).getByLabelText('Motivo del traslado'), 'Cambio solicitado');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar traslado' }));
    await userEvent.click(
      within(screen.getByRole('row', { name: /Ana de prueba/ })).getByRole('button', {
        name: 'Historial',
      }),
    );
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Primaria · 1.º A')).toBeTruthy();
    expect(within(dialog).getByText('Primaria · 1.º B')).toBeTruthy();
  }, 15000);
  it('consulta nivel, grado y salón, registra ingreso manual y lo conserva al recargar', async () => {
    open('/salones');
    chooseDay();
    await userEvent.click(
      within(screen.getByRole('group', { name: 'Niveles educativos' })).getByRole('button', {
        name: /Inicial/,
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: /5 años/ }));
    await userEvent.click(screen.getByRole('button', { name: /Salón A/ }));
    const row = screen.getByRole('row', { name: /Lucía Mendoza/ });
    await userEvent.click(within(row).getByRole('button', { name: 'Registrar ingreso' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText('Motivo del registro manual'),
      'Verificación en puerta',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar ingreso' }));
    expect(
      within(screen.getByRole('row', { name: /Lucía Mendoza/ })).getByText('Puntual'),
    ).toBeTruthy();
    expect(saved().marks).toHaveLength(1);
    cleanup();
    open('/');
    chooseDay();
    expect(
      within(screen.getByRole('row', { name: /Lucía Mendoza/ })).getByText('Puntual'),
    ).toBeTruthy();
  });
  it('revisa un desconocido sin pantallas de simulación', async () => {
    const data = createDemoData();
    receive(data, {
      sourceId: 'unknown-test',
      identityRef: 'unknown',
      cameraId: data.cameras[0].id,
      occurredAt: localInstant(date(), '08:00'),
      crossed: true,
    });
    schoolRepository.save(data);
    open('/revision');
    chooseDay();
    await userEvent.click(screen.getByRole('button', { name: 'Revisar caso' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.selectOptions(within(dialog).getByLabelText('Resolución'), 'visitor');
    await userEvent.type(
      within(dialog).getByLabelText('Motivo y evidencia de la decisión'),
      'Familiar confirmado',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar resolución' }));
    expect(saved().observations[0].review).toBe('closed');
    expect(saved().marks).toHaveLength(0);
  });
  it('guarda una excepción del calendario para varios salones', async () => {
    open('/gestion/calendario');
    chooseDay();
    await userEvent.click(screen.getByRole('button', { name: 'Configurar día' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Inicial · 5 años A' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Inicial · 5 años B' }));
    await userEvent.type(within(dialog).getByLabelText('Motivo'), 'Actividad institucional');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios del día' }));
    expect(saved().calendar).toHaveLength(2);
    expect(
      saved().calendar.every(
        (c: { date: string; scheduleId: null }) => c.date === date() && c.scheduleId === null,
      ),
    ).toBe(true);
  });
  it('conserva la vista si falla el guardado local', async () => {
    open('/gestion/estudiantes');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Espacio local no disponible');
    });
    await userEvent.click(screen.getByRole('button', { name: 'Registrar estudiante' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Código institucional'), 'ALU-X');
    await userEvent.type(within(dialog).getByLabelText('Nombre completo'), 'No guardada');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar estudiante' }));
    expect(screen.getByText('Espacio local no disponible')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('row', { name: /No guardada/ })).toBeNull();
  });
  it('no reemplaza datos incompatibles', () => {
    localStorage.setItem(storageKey, '{"schemaVersion":900}');
    open('/');
    expect(screen.getByRole('alert').textContent).toMatch(/incompatible/);
    expect(localStorage.getItem(storageKey)).toBe('{"schemaVersion":900}');
  });
  it('detecta cambios de otra pestaña antes de sobrescribir', async () => {
    open('/gestion/estructura');
    localStorage.setItem(storageKey, '{"otraPestaña":true}');
    await userEvent.click(screen.getByRole('button', { name: 'Años lectivos' }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear año lectivo' }));
    await userEvent.type(screen.getByLabelText('Año (YYYY)'), '2099');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar registro' }));
    expect(screen.getByText(/Los datos cambiaron en otra pestaña/)).toBeTruthy();
    expect(localStorage.getItem(storageKey)).toBe('{"otraPestaña":true}');
  });
});
