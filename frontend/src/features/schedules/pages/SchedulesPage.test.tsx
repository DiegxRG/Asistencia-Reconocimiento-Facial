import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../../../app/fixtureRoutes';
import { schoolRepository, storageKey } from '../../../shared/school/repository';
import { createDemoData } from '../../../shared/school/seed';
import { localInstant } from '../../../shared/school/types';
import { manualMark } from '../../attendance/domain/ingress';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);
describe('reutilización de horarios', () => {
  it('duplica y ajusta una plantilla manteniendo la original, sus asignaciones y marcas', async () => {
    const data = createDemoData(),
      date = `${data.years[0].name}-03-02`;
    data.calendar.push({
      id: 'day',
      date,
      sectionId: 'section-1-A',
      scheduleId: 'schedule-1',
      reason: 'Calendario para prueba',
    });
    manualMark(data, 'student-2', localInstant(date, '08:00'), 'Ingreso verificado');
    schoolRepository.save(data);
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: ['/gestion/horarios'] })}
      />,
    );
    const source = screen
      .getByRole('heading', { name: 'Ingreso de primaria y secundaria' })
      .closest('article')!;
    await userEvent.click(within(source).getByRole('button', { name: /Duplicar y ajustar/ }));
    const dialog = screen.getByRole('dialog', { name: 'Duplicar y ajustar horario' });
    expect((within(dialog).getByLabelText('Apertura') as HTMLInputElement).value).toBe('07:00');
    fireEvent.change(within(dialog).getByLabelText('Puntual hasta'), {
      target: { value: '08:15' },
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar horario' }));
    const saved = JSON.parse(localStorage.getItem(storageKey)!);
    expect(saved.schedules).toHaveLength(3);
    expect(saved.schedules.find((s: { id: string }) => s.id === 'schedule-1').punctual).toBe(
      '08:00',
    );
    expect(saved.schedules.at(-1).punctual).toBe('08:15');
    expect(saved.scheduleAssignments).toEqual(data.scheduleAssignments);
    expect(saved.marks).toEqual(data.marks);
  });
});
