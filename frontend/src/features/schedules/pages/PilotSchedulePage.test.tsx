import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import PilotSchedulePage from './PilotSchedulePage';

const rules = {
  today: '2026-12-04',
  current_schedule: { valid_from: '2026-12-04', entry_time: '08:00', tolerance_minutes: 5, weekdays: [0, 1, 2, 3, 4] },
  schedules: [], exceptions: [],
};
const json = (data: unknown) => new Response(JSON.stringify(data));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('envía el horario con su fecha efectiva y permite cero minutos de tolerancia', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(json(rules)).mockResolvedValueOnce(json({})).mockResolvedValueOnce(json(rules));
  vi.stubGlobal('fetch', fetch);
  render(<MemoryRouter><PilotSchedulePage /></MemoryRouter>);
  const user = userEvent.setup();
  fireEvent.change(await screen.findByLabelText('Vigente desde'), { target: { value: '2026-12-07' } });
  fireEvent.change(screen.getByLabelText('Hora oficial de ingreso'), { target: { value: '08:30' } });
  fireEvent.change(screen.getByLabelText('Tolerancia semanal (minutos)'), { target: { value: '0' } });
  await user.click(screen.getByLabelText('Sábado'));
  await user.click(screen.getByRole('button', { name: 'Guardar horario' }));
  expect(await screen.findByText('Horario semanal guardado.')).toBeTruthy();
  expect(fetch.mock.calls[1][0]).toBe('/api/pilot/schedule/weekly');
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    valid_from: '2026-12-07', entry_time: '08:30', tolerance_minutes: 0, weekdays: [0, 1, 2, 3, 4, 5],
  });
});

it('pide confirmación antes de quitar una excepción y permite cancelar sin borrar', async () => {
  const exception = { school_date: '2026-12-09', kind: 'closed', reason: 'Feriado de prueba' };
  const fetch = vi.fn().mockResolvedValueOnce(json({ ...rules, exceptions: [exception] }))
    .mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(json(rules));
  vi.stubGlobal('fetch', fetch);
  render(<MemoryRouter><PilotSchedulePage /></MemoryRouter>);
  const user = userEvent.setup();
  const trigger = await screen.findByRole('button', { name: 'Quitar excepción' });
  await user.click(trigger);
  const dialog = screen.getByRole('dialog', { name: '¿Quitar esta excepción?' });
  expect(dialog.textContent).toContain('2026-12-09');
  expect(dialog.textContent).toContain('Feriado de prueba');
  await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();

  await user.click(trigger);
  await user.click(screen.getByRole('button', { name: 'Confirmar retiro' }));
  expect(await screen.findByText('Excepción retirada.')).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith('/api/pilot/schedule/exceptions/2026-12-09', { method: 'DELETE' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
