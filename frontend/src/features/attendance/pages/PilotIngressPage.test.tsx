import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../../../app/fixtureRoutes';
import type { PilotDay, PilotMark } from '../data/pilotIngressApi';

const day = '2026-12-03';
const mark: PilotMark = {
  id: 'stored-mark', occurred_at: `${day}T13:05:01Z`, recorded_at: `${day}T15:00:00Z`,
  punctuality: 'late', origin: 'manual', actor: 'Operador local del piloto', verification: 'Visto en portería',
};
const snapshot: PilotDay = {
  school_date: day, today: day, timezone: 'America/Lima', gate: 'Portón principal',
  entry_time: '08:00', tolerance_minutes: 5, on_time_until: '08:05:00', actor: mark.actor,
  is_open: true, exception_reason: null,
  students: [{ code: 'DEMO-001', name: 'Ana Prueba', section: '5.º A', mark: null }],
  protect_suggestions: [],
};

function open() {
  const router = createMemoryRouter(routes, { initialEntries: ['/ingreso-hoy'] });
  render(<RouterProvider router={router} />);
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status });
}

async function fillAndSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Registrar ingreso de Ana Prueba' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Registrar ingreso verificado' }));
  fireEvent.change(dialog.getByLabelText('Hora de ingreso (Lima)'), { target: { value: '08:05:01' } });
  await user.type(dialog.getByLabelText('Cómo se verificó'), 'Visto en portería');
  await user.click(dialog.getByRole('button', { name: 'Guardar ingreso' }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('exige elegir ficha y confirmar el aviso sin asociar por nombre', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(json({ ...snapshot, protect_suggestions: [{
    id: 'receipt', receipt_id: 'receipt', detected_at: mark.occurred_at, label: 'Ana Prueba',
    student_code: null, review_reason: 'unverified',
  }] })).mockResolvedValueOnce(json({ created: true, mark }, 201)).mockResolvedValueOnce(json(snapshot));
  vi.stubGlobal('fetch', fetch);
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Identificar participante' }));
  const select = screen.getByLabelText('Participante') as HTMLSelectElement;
  expect(select.value).toBe('');
  await user.selectOptions(select, 'DEMO-001');
  await user.click(screen.getByRole('button', { name: 'Revisar ingreso' }));
  expect((screen.getByLabelText('Hora de ingreso (Lima)') as HTMLInputElement).value).toBe('08:05:01');
  await user.type(screen.getByLabelText('Cómo se verificó'), 'Portería');
  await user.click(screen.getByRole('button', { name: 'Guardar ingreso' }));
  expect(fetch).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: 'Guardar ingreso' }));
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    school_date: day, student_code: 'DEMO-001', arrival_time: '08:05:01', verification: 'Portería', receipt_id: 'receipt',
  });
});

it('requiere verificar el acceso antes de activar el modo automático', async () => {
  const mode = { ready: true, automatic: true };
  const fetch = vi.fn().mockResolvedValueOnce(json({ ...snapshot, mode: { ...mode, automatic: false } }))
    .mockResolvedValueOnce(json(mode)).mockResolvedValueOnce(json({ ...snapshot, mode }));
  vi.stubGlobal('fetch', fetch);
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Activar automático' }));
  const activate = screen.getByRole('button', { name: 'Activar' }) as HTMLButtonElement;
  expect(activate.disabled).toBe(true);
  await user.click(screen.getByRole('checkbox'));
  await user.click(activate);
  const disable = await screen.findByRole('button', { name: 'Desactivar automático' });
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ automatic: true, school_date: day, entry_only: true });
  await user.click(disable);
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(fetch).toHaveBeenCalledTimes(3);
  fetch.mockResolvedValueOnce(json({ ...mode, automatic: false }))
    .mockResolvedValueOnce(json({ ...snapshot, mode: { ...mode, automatic: false } }));
  await user.click(disable);
  await user.click(screen.getByRole('button', { name: 'Desactivar' }));
  expect(await screen.findByRole('button', { name: 'Activar automático' })).toBeTruthy();
  expect(JSON.parse(fetch.mock.calls[3][1].body).automatic).toBe(false);
});

it('filtra los salones del padrón sin cambiar la hora original por la última detección', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({ ...snapshot, students: [
    { code: 'PILOTO-003', name: 'Ana Aula', section: '5.º C · Secundaria', mark },
    { code: 'PILOTO-002', name: 'Luis Aula', section: '4.º B · Secundaria', mark: null },
  ], protect_suggestions: [{ id: 'new', student_code: 'PILOTO-003', detected_at: day + 'T15:00:00Z', review_reason: null }] })));
  open();
  expect(await screen.findByText(/Última detección · 10:00:00/)).toBeTruthy();
  expect(screen.getByText('08:05:01 · Tardanza')).toBeTruthy();
  await userEvent.setup().selectOptions(screen.getByLabelText('Salón'), '5.º C · Secundaria');
  expect(screen.queryByText('Luis Aula')).toBeNull();
});

it('muestra el cierre por feriado y no ofrece registrar ingresos', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({
    ...snapshot, is_open: false, exception_reason: 'Feriado local', students: [],
  })));
  open();
  expect(await screen.findByText('Sin jornada.')).toBeTruthy();
  expect(screen.getByText(/Feriado local/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Registrar ingreso/ })).toBeNull();
});

it('registra por API y muestra hora, origen y verificación de la marca persistida', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(json(snapshot))
    .mockResolvedValueOnce(json({ created: true, mark }, 201));
  vi.stubGlobal('fetch', fetch);
  open();
  expect(screen.getByRole('heading', { level: 1, name: 'Ingreso de hoy' })).toBeTruthy();
  const user = userEvent.setup();
  expect(within(await screen.findByRole('row', { name: /Ana Prueba/ })).getByText('Sin marca')).toBeTruthy();
  await fillAndSave(user);
  const [url, request] = fetch.mock.calls[1];
  expect(url).toBe('/api/pilot/ingress/manual');
  expect(JSON.parse(request.body)).toEqual({
    school_date: day, student_code: 'DEMO-001', arrival_time: '08:05:01', verification: 'Visto en portería',
  });
  expect(await screen.findByText('Ingreso guardado para Ana Prueba.')).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /Ana Prueba/ })).getByText('Tardanza')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Detalle de Ana Prueba' }));
  const detail = within(screen.getByRole('dialog', { name: 'Detalle del ingreso' }));
  expect(detail.getByText(mark.actor)).toBeTruthy();
  expect(detail.getByText(mark.verification)).toBeTruthy();
  expect(detail.getByText(/08:05:01/)).toBeTruthy();
  expect(detail.getByText(/10:00:00/)).toBeTruthy();
});

it('muestra la marca preexistente cuando otro registro ganó el intento concurrente', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(snapshot)).mockResolvedValueOnce(json({
    created: false, mark: { ...mark, punctuality: 'on_time', occurred_at: `${day}T13:04:00Z` },
  })));
  open();
  await fillAndSave(userEvent.setup());
  expect(await screen.findByText(/La marca anterior se conserva/)).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /Ana Prueba/ })).getByText('08:04:00')).toBeTruthy();
});

it('mantiene el formulario y la jornada sin cambios si PostgreSQL no confirma el guardado', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(snapshot))
    .mockResolvedValueOnce(json({ detail: 'Base de datos no disponible.' }, 503)));
  open();
  await fillAndSave(userEvent.setup());
  expect((await screen.findByRole('alert')).textContent).toBe('Base de datos no disponible.');
  expect(screen.getByRole('button', { name: 'Guardar ingreso' })).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /Ana Prueba/ })).getByText('Sin marca')).toBeTruthy();
});

it('pide confirmación para una sugerencia y muestra los avisos ambiguos en revisión', async () => {
  const detected_at = `${day}T13:04:30Z`;
  const fetch = vi.fn().mockResolvedValueOnce(json({
    ...snapshot,
    protect_suggestions: [
      { id: 'matched', detected_at, student_code: 'DEMO-001', review_reason: null },
      { id: 'ambiguous', detected_at, student_code: null, review_reason: 'multiple_groups' },
    ],
  })).mockResolvedValueOnce(json({ created: true, mark: { ...mark, protect_reviewed: true } }, 201));
  vi.stubGlobal('fetch', fetch);
  open();
  const user = userEvent.setup();
  const suggestion = await screen.findByRole('button', { name: 'Revisar ingreso de Ana Prueba' });
  expect(screen.getByText('Revisar: Varios perfiles en el aviso. Consulta las capturas individuales')).toBeTruthy();
  await user.click(suggestion);
  const dialog = within(screen.getByRole('dialog', { name: 'Registrar ingreso verificado' }));
  const time = dialog.getByLabelText<HTMLInputElement>('Hora de ingreso (Lima)');
  expect(time.value).toBe('');
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.change(time, { target: { value: '08:05:01' } });
  await user.type(dialog.getByLabelText('Cómo se verificó'), 'Visto en portería');
  await user.click(dialog.getByRole('button', { name: 'Guardar ingreso' }));
  expect(JSON.parse(fetch.mock.calls[1][1].body).protect_suggestion_id).toBe('matched');
  expect(await screen.findByText('Ingreso registrado')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Revisar ingreso de Ana Prueba' })).toBeNull();
});

it('permite cancelar y confirmar el reinicio de la ronda de hoy', async () => {
  const user = userEvent.setup();
  const first = { ...snapshot, reset_at: null };
  const fetch = vi.fn().mockResolvedValueOnce(json(first))
    .mockResolvedValueOnce(json({ marks: 0, reset_at: day + 'T14:00:00Z' }))
    .mockResolvedValue(json({ ...first, reset_at: day + 'T14:00:00Z' }));
  vi.stubGlobal('fetch', fetch);
  open();
  await user.click(await screen.findByRole('button', { name: 'Reiniciar demo' }));
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(fetch).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: 'Reiniciar demo' }));
  await user.click(screen.getByRole('button', { name: 'Archivar y reiniciar' }));
  expect(await screen.findByText(/Ronda desde las/)).toBeTruthy();
  expect(fetch.mock.calls[1][0]).toContain('/reset-demo');
});

it('abre el aviso exacto de Revisión y permite cerrarlo sin una marca', async () => {
  const alert = { id: 'multi', receipt_id: 'receipt', detected_at: mark.occurred_at,
    student_code: null, review_reason: 'multiple_groups', label: 'Persona de prueba' };
  const fetch = vi.fn().mockResolvedValueOnce(json({ ...snapshot, protect_suggestions: [alert] }))
    .mockResolvedValueOnce(json({ closed: true })).mockResolvedValue(json({ ...snapshot,
      protect_suggestions: [{ ...alert, resolution: 'Sin evidencia' }] }));
  vi.stubGlobal('fetch', fetch);
  window.history.replaceState(null, '', '/ingreso-hoy?review=multi#arrival-review');
  try {
    open();
    const user = userEvent.setup();
    const dialog = within(await screen.findByRole('dialog', { name: 'Identificar participante' }));
    await user.click(dialog.getByRole('button', { name: 'Cerrar sin registrar' }));
    await user.type(screen.getByLabelText('Motivo del cierre'), 'Sin evidencia');
    await user.click(screen.getByRole('button', { name: 'Confirmar cierre' }));
    expect(await screen.findByText('Cerrado sin registro · Sin evidencia')).toBeTruthy();
    expect(fetch.mock.calls[1][0]).toContain('close-alert');
  } finally { window.history.replaceState(null, '', '/'); }
});
