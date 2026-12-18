import type { SchoolData } from './types';

// Compatibilidad del catálogo inicial: conserva IDs, historial y nombres personalizados.
export function upgradePresentation(data: SchoolData) {
  const students = [
    'Lucía Mendoza',
    'Mateo Salazar',
    'Valeria Torres',
    'Nicolás Herrera',
    'Camila Rojas',
    'Gabriel Castro',
    'Sofía Vargas',
    'Andrés Flores',
    'Emma Ramírez',
  ];
  const original = [
    'Lucía Demo',
    'Mateo Demo',
    'Valeria Demo',
    'Nicolás Demo',
    'Camila Demo',
    'Gabriel Demo',
    'Sofía Demo',
    'Andrés Demo',
    'Emma Demo',
  ];
  data.students.forEach((student) => {
    const index = original.indexOf(student.name);
    if (index >= 0 && student.id === `student-${index}`) student.name = students[index];
  });
  if (data.institution.name === 'Trener · ensayo') data.institution.name = 'Trener';
  if (data.institution.site === 'Sede única · por confirmar nombre')
    data.institution.site = 'Sede única';
  data.schedules.forEach((schedule) => {
    if (schedule.id === 'schedule-1' && schedule.name === 'Ejemplo mañana A')
      schedule.name = 'Ingreso de primaria y secundaria';
    if (schedule.id === 'schedule-2' && schedule.name === 'Ejemplo mañana B')
      schedule.name = 'Ingreso de inicial';
  });
  data.cameras.forEach((camera) => {
    if (camera.id === 'DEMO-ENTRADA-01' && camera.name === 'Entrada principal · ficticia')
      camera.name = 'Acceso principal';
    if (camera.id === 'DEMO-ENTRADA-02' && camera.name === 'Entrada auxiliar · ficticia')
      camera.name = 'Acceso auxiliar';
    if (camera.location === 'Puerta de ensayo') camera.location = 'Acceso al colegio';
  });
  const users = [
    ['Administración · ejemplo', 'Administración', 'administracion@trener.example'],
    ['Portería · ejemplo', 'Portería', 'porteria@trener.example'],
    ['Dirección · ejemplo', 'Dirección', 'direccion@trener.example'],
  ];
  data.users.forEach((user) => {
    users.forEach(([oldName, name, email]) => {
      if (user.name === oldName) {
        user.name = name;
        user.email ??= email;
      }
    });
  });
  return data;
}
