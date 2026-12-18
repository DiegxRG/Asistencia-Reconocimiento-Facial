import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../../../app/fixtureRoutes';
import { schoolRepository, storageKey } from '../../../shared/school/repository';
import { createDemoData } from '../../../shared/school/seed';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);
function openEnrollment() {
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: ['/gestion/matriculas'] })}
    />,
  );
}
const saved = () => JSON.parse(localStorage.getItem(storageKey)!);
describe('nueva matrícula', () => {
  it('registra un estudiante dentro del mismo diálogo y conserva salón y fecha al volver', async () => {
    openEnrollment();
    await userEvent.click(screen.getByRole('button', { name: 'Nueva matrícula' }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('radio', { name: 'Primaria' }));
    await userEvent.click(dialog.getByRole('radio', { name: '1.º grado' }));
    await userEvent.click(dialog.getByRole('radio', { name: /Salón B/ }));
    const date = `${createDemoData().years[0].name}-03-10`;
    fireEvent.change(dialog.getByLabelText('Vigente desde'), { target: { value: date } });
    await userEvent.click(dialog.getByRole('button', { name: 'Registrar estudiante' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await userEvent.click(dialog.getByRole('button', { name: 'Volver a matrícula' }));
    expect((dialog.getByRole('radio', { name: /Salón B/ }) as HTMLInputElement).checked).toBe(true);
    expect((dialog.getByLabelText('Vigente desde') as HTMLInputElement).value).toBe(date);
    await userEvent.click(dialog.getByRole('button', { name: 'Registrar estudiante' }));
    await userEvent.type(dialog.getByLabelText('Código institucional'), 'ALU-NUEVO');
    await userEvent.type(dialog.getByLabelText('Nombre completo'), 'Diego Álvarez');
    await userEvent.selectOptions(dialog.getByLabelText('Tipo de documento'), 'DNI');
    await userEvent.type(dialog.getByLabelText('Número de documento'), '01234567');
    fireEvent.change(dialog.getByLabelText('Fecha de nacimiento (opcional)'), {
      target: { value: '2015-02-01' },
    });
    await userEvent.click(dialog.getByRole('button', { name: 'Guardar estudiante' }));
    expect(dialog.getByText('Diego Álvarez')).toBeTruthy();
    expect(dialog.getByRole('button', { name: 'Cambiar estudiante' })).toBeTruthy();
    expect((dialog.getByRole('radio', { name: /Salón B/ }) as HTMLInputElement).checked).toBe(true);
    await userEvent.click(dialog.getByRole('button', { name: 'Guardar matrícula' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const data = saved(),
      student = data.students.find((item: { code: string }) => item.code === 'ALU-NUEVO');
    expect(student).toMatchObject({ documentNumber: '01234567', birthDate: '2015-02-01' });
    const enrollment = data.enrollments.find(
      (item: { studentId: string }) => item.studentId === student.id,
    );
    expect(enrollment.from).toBe(date);
    expect(
      data.placements.find((item: { enrollmentId: string }) => item.enrollmentId === enrollment.id)
        .sectionId,
    ).toBe('section-1-B');
  }, 15000);
  it('acota recientes, busca por prefijo y muestra las matrículas existentes sin permitir seleccionarlas', async () => {
    const data = createDemoData();
    for (let i = 0; i < 20; i++)
      data.students.push({ id: `new-${i}`, code: `N-${i}`, name: `Diego Nuevo ${i}` });
    schoolRepository.save(data);
    openEnrollment();
    await userEvent.click(screen.getByRole('button', { name: 'Nueva matrícula' }));
    const dialog = within(screen.getByRole('dialog'));
    await dialog.findByRole('button', { name: 'Seleccionar a Diego Nuevo 19, N-19' });
    expect(dialog.getAllByRole('button', { name: /^Seleccionar a/ })).toHaveLength(5);
    await userEvent.type(dialog.getByRole('searchbox', { name: 'Buscar estudiante' }), 'die');
    await dialog.findByText('10 resultados');
    expect(dialog.getAllByRole('button', { name: /^Seleccionar a/ })).toHaveLength(10);
    await userEvent.clear(dialog.getByRole('searchbox', { name: 'Buscar estudiante' }));
    await userEvent.type(dialog.getByRole('searchbox', { name: 'Buscar estudiante' }), 'DEMO-001');
    const enrolled = await dialog.findByRole('button', { name: /Seleccionar a Lucía Mendoza/ });
    expect((enrolled as HTMLButtonElement).disabled).toBe(true);
    expect(dialog.getByText(/Ya tiene matrícula/)).toBeTruthy();
  });
  it('limpia el salón al cambiar nivel o grado y solo muestra salones del contexto elegido', async () => {
    openEnrollment();
    await userEvent.click(screen.getByRole('button', { name: 'Nueva matrícula' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByRole('group', { name: 'Salón' })).toBeNull();
    await userEvent.click(dialog.getByRole('radio', { name: 'Inicial' }));
    await userEvent.click(dialog.getByRole('radio', { name: '5 años' }));
    expect(within(dialog.getByRole('group', { name: 'Salón' })).getAllByRole('radio')).toHaveLength(
      2,
    );
    await userEvent.click(dialog.getByRole('radio', { name: /Salón A/ }));
    await userEvent.click(dialog.getByRole('radio', { name: '4 años' }));
    expect(dialog.queryByRole('radio', { name: /Salón A/ })).toBeNull();
    expect(dialog.getByText('No hay salones registrados para este grado y año.')).toBeTruthy();
    await userEvent.click(dialog.getByRole('radio', { name: 'Primaria' }));
    expect(dialog.queryByRole('radio', { name: '5 años' })).toBeNull();
    await userEvent.click(dialog.getByRole('radio', { name: '1.º grado' }));
    expect((dialog.getByRole('radio', { name: /Salón A/ }) as HTMLInputElement).checked).toBe(
      false,
    );
  });
});
