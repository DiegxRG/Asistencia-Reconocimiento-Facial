import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable } from './SchoolUI';
import { Person } from './SchoolPrimitives';

afterEach(cleanup);
describe('herramientas de una tabla', () => {
  it('pagina y busca entre todas las filas, sin perder la identidad del estudiante', async () => {
    render(
      <DataTable heads={['Estudiante', 'Número']}>
        {Array.from({ length: 27 }, (_, index) => (
          <tr key={index}>
            <td>
              <Person name={`Lucía ${index + 1}`} code={`DEMO-${index + 1}`} />
            </td>
            <td>{index + 1}</td>
          </tr>
        ))}
      </DataTable>,
    );
    expect(screen.getAllByRole('row')).toHaveLength(11);
    await userEvent.click(
      screen.getByRole('button', { name: 'Página siguiente, tabla Estudiante' }),
    );
    expect(screen.getByRole('row', { name: /Lucía 11/ })).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Buscar en tabla Estudiante'), 'lucia 27');
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByRole('row', { name: /Lucía 27/ })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda de tabla' }));
    expect(screen.getByRole('row', { name: /Lucía 1 DEMO-1 1$/ })).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText('Por página'), '50');
    expect(screen.getAllByRole('row')).toHaveLength(28);
  });
  it('ordena números como números, comunica el orden y conserva las acciones', async () => {
    render(
      <DataTable heads={['Alumno', 'Número', 'Acciones']}>
        {[2, 11, 1].map((value) => (
          <tr key={value}>
            <td>Alumno {value}</td>
            <td>{value}</td>
            <td>
              <button>Revisar {value}</button>
            </td>
          </tr>
        ))}
      </DataTable>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Número' }));
    expect(within(screen.getAllByRole('row')[1]).getByText('Alumno 1')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Número' }).getAttribute('aria-sort')).toBe(
      'ascending',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Número' }));
    expect(within(screen.getAllByRole('row')[1]).getByText('Alumno 11')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revisar 11' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Vista compacta' }));
    expect(
      screen.getByRole('button', { name: 'Vista compacta' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });
  it('permite recuperarse de una búsqueda sin coincidencias', async () => {
    render(
      <DataTable heads={['Alumno', 'Estado']}>
        <tr>
          <td>Lucía Demo</td>
          <td>Sin marca</td>
        </tr>
      </DataTable>,
    );
    await userEvent.type(screen.getByLabelText('Buscar en tabla Alumno'), 'sin coincidencia');
    expect(screen.getByText('No hay resultados para mostrar')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda de tabla' }));
    expect(screen.getByRole('row', { name: 'Lucía Demo Sin marca' })).toBeTruthy();
  });
});
