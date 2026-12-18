import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from './routes';
import { today } from '../shared/school/types';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(['/', '/reportes', '/gestion/estudiantes', '/gestion/matriculas'])('carga el padrón compartido en %s', async path => {
  const day = today();
  const entry = { code: 'T-11', name: 'Estudiante de integración', section: '5.º C · Secundaria' };
  const school = { school_date: day, today: day, is_open: true, gate: 'Portón', entry_time: '08:00',
    on_time_until: '08:05:00', enrollments: [{ ...entry, from: day, until: '2099-01-01', linked: true }],
    students: [{ ...entry, mark: null }], protect_suggestions: [] };
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(school))));
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
  expect((await screen.findAllByText(/Estudiante de integración/)).length).toBeGreaterThan(0);
  expect(screen.queryByText('Lucía Mendoza')).toBeNull();
});
