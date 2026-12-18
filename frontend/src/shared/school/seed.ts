import { today, type SchoolData } from './types';

export function createDemoData(): SchoolData {
  const year = today().slice(0, 4),
    start = `${year}-01-01`,
    until = `${Number(year) + 1}-01-01`;
  const grades: SchoolData['grades'] = [
    ...['3 años', '4 años', '5 años'].map((name, i) => ({
      id: `i${i}`,
      level: 'Inicial' as const,
      name,
    })),
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `p${i}`,
      level: 'Primaria' as const,
      name: `${i + 1}.º`,
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `s${i}`,
      level: 'Secundaria' as const,
      name: `${i + 1}.º`,
    })),
  ];
  const sections = ['i2', 'p0', 's0'].flatMap((gradeId, i) =>
    ['A', 'B'].map((name) => ({ id: `section-${i}-${name}`, yearId: year, gradeId, name })),
  );
  const names = [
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
  const students = names.map((name, i) => ({
    id: `student-${i}`,
    code: `DEMO-${String(i + 1).padStart(3, '0')}`,
    name,
  }));
  const enrollments = students.map((s, i) => ({
    id: `enrollment-${i}`,
    studentId: s.id,
    yearId: year,
    from: start,
    until: i === 8 ? `${year}-02-01` : until,
  }));
  return {
    schemaVersion: 1,
    institution: { name: 'Trener · ensayo', site: 'Sede única · por confirmar nombre' },
    years: [{ id: year, name: year, start, until }],
    grades,
    sections,
    students,
    enrollments,
    placements: enrollments.map((e, i) => ({
      id: `placement-${i}`,
      enrollmentId: e.id,
      sectionId: sections[i % sections.length].id,
      from: e.from,
      until: e.until,
    })),
    schedules: [
      {
        id: 'schedule-1',
        name: 'Ejemplo mañana A',
        opens: '07:00',
        punctual: '08:00',
        closes: '10:00',
        weekdays: [1, 2, 3, 4, 5],
      },
      {
        id: 'schedule-2',
        name: 'Ejemplo mañana B',
        opens: '07:30',
        punctual: '08:30',
        closes: '10:30',
        weekdays: [1, 2, 3, 4, 5],
      },
    ],
    scheduleAssignments: sections.map((s, i) => ({
      id: `schedule-assignment-${i}`,
      sectionId: s.id,
      scheduleId: i < 2 ? 'schedule-2' : 'schedule-1',
      from: start,
      until,
    })),
    calendar: [],
    cameras: [
      {
        id: 'DEMO-ENTRADA-01',
        name: 'Entrada principal · ficticia',
        location: 'Puerta de ensayo',
        enabled: true,
      },
      {
        id: 'DEMO-ENTRADA-02',
        name: 'Entrada auxiliar · ficticia',
        location: 'Puerta de ensayo',
        enabled: true,
      },
    ],
    identities: [
      ...students.map((s, i) => ({
        id: `link-${i}`,
        externalRef: `demo-${i + 1}`,
        studentId: s.id,
      })),
      { id: 'ambiguous-1', externalRef: 'demo-ambigua', studentId: students[0].id },
      { id: 'ambiguous-2', externalRef: 'demo-ambigua', studentId: students[1].id },
    ],
    marks: [],
    observations: [],
    users: [
      { id: 'user-1', name: 'Administración · ejemplo', role: 'Administrador', active: true },
      { id: 'user-2', name: 'Portería · ejemplo', role: 'Operador', active: true },
      { id: 'user-3', name: 'Dirección · ejemplo', role: 'Consulta', active: true },
    ],
    audit: [],
  };
}
