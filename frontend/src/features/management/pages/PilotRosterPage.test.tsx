import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import PilotRosterPage from './PilotRosterPage';

const sample = new File(['codigo,nombre,grupo,vigente_desde,vigente_hasta\n'], 'prueba.csv', { type: 'text/csv' });
const row = { line: 2, code: '0001', name: 'Alumna de ensayo', section: 'Piloto', valid_from: '2026-01-01', valid_until: '2027-01-01' };

function reply(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200 });
}

async function preview() {
  render(<MemoryRouter><PilotRosterPage /></MemoryRouter>);
  const user = userEvent.setup();
  const input = screen.getByLabelText('Archivo CSV');
  const openPicker = vi.spyOn(input, 'click');
  await user.click(screen.getByRole('button', { name: 'Seleccionar archivo' }));
  expect(openPicker).toHaveBeenCalledOnce();
  openPicker.mockRestore();
  await user.upload(input, sample);
  const submit = screen.getByRole('button', { name: 'Ver vista previa' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(false);
  fireEvent.submit(submit.form!);
  return user;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('solo guarda tras confirmar el archivo que mostró en la vista previa', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(reply({ rows: [{ ...row, action: 'add_student' }], issues: [] }))
    .mockResolvedValueOnce(reply({ added_students: 1, added_enrollments: 1, unchanged: 0 }));
  vi.stubGlobal('fetch', fetch);
  const user = await preview();
  expect(await screen.findByRole('row', { name: /Alumna de ensayo/ })).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: 'Confirmar importación' }));
  expect((await screen.findByRole('status')).textContent).toContain('Alumnos nuevos: 1');
  expect(fetch).toHaveBeenLastCalledWith('/api/pilot/roster/import', expect.objectContaining({ body: sample }));
});

it('bloquea la confirmación cuando la vista previa detecta un conflicto', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(reply({
    rows: [{ ...row, action: 'conflict' }], issues: [{ line: 2, message: 'Código repetido.' }],
  }));
  vi.stubGlobal('fetch', fetch);
  await preview();
  expect((await screen.findByRole('alert')).textContent).toContain('Línea 2: Código repetido.');
  expect(screen.queryByRole('button', { name: 'Confirmar importación' })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('permite soltar un CSV y quitarlo junto con su vista previa', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(reply({ rows: [{ ...row, action: 'add_student' }], issues: [] }));
  vi.stubGlobal('fetch', fetch);
  render(<MemoryRouter><PilotRosterPage /></MemoryRouter>);
  const user = userEvent.setup();
  const zone = screen.getByRole('group', { name: 'Zona de carga CSV' });
  fireEvent.drop(zone, { dataTransfer: { files: [sample] } });
  expect(screen.getByText('prueba.csv')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Ver vista previa' }));
  expect(await screen.findByRole('row', { name: /Alumna de ensayo/ })).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith('/api/pilot/roster/preview', expect.objectContaining({ body: sample }));

  await user.click(screen.getByRole('button', { name: 'Quitar archivo' }));
  expect(screen.queryByText('prueba.csv')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Confirmar importación' })).toBeNull();
  expect((screen.getByRole('button', { name: 'Ver vista previa' }) as HTMLButtonElement).disabled).toBe(true);
});

it('rechaza un archivo de otro formato antes de consultar la API', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  render(<MemoryRouter><PilotRosterPage /></MemoryRouter>);
  fireEvent.drop(screen.getByRole('group', { name: 'Zona de carga CSV' }), {
    dataTransfer: { files: [new File(['datos'], 'padron.xlsx')] },
  });
  expect(screen.getByRole('alert').textContent).toContain('extensión .csv');
  expect(fetch).not.toHaveBeenCalled();
});
