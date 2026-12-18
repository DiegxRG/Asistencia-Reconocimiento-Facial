import {
  audit,
  requireText,
  roles,
  uid,
  type DemoUser,
  type Permission,
  type Role,
  type SchoolData,
} from '../../../shared/school/types';

export const permissionGroups: [string, { id: Permission; label: string }[]][] = [
  [
    'Asistencia',
    [
      { id: 'asistencia.ver', label: 'Consultar ingresos' },
      { id: 'asistencia.manual', label: 'Registrar ingreso manual' },
      { id: 'asistencia.corregir', label: 'Anular y corregir marcas' },
    ],
  ],
  [
    'Salones y revisión',
    [
      { id: 'salones.ver', label: 'Consultar salones' },
      { id: 'revision.ver', label: 'Ver casos pendientes' },
      { id: 'revision.resolver', label: 'Resolver casos' },
    ],
  ],
  [
    'Reportes',
    [
      { id: 'reportes.ver', label: 'Consultar reportes' },
      { id: 'reportes.exportar', label: 'Exportar registros' },
    ],
  ],
  [
    'Gestión del colegio',
    [
      { id: 'estudiantes.gestionar', label: 'Gestionar estudiantes' },
      { id: 'matriculas.gestionar', label: 'Gestionar matrículas' },
      { id: 'estructura.gestionar', label: 'Configurar estructura académica' },
      { id: 'horarios.gestionar', label: 'Configurar horarios y calendario' },
    ],
  ],
  [
    'Administración',
    [
      { id: 'usuarios.gestionar', label: 'Administrar usuarios y permisos' },
      { id: 'camaras.gestionar', label: 'Configurar cámaras e identidades' },
    ],
  ],
];
export const allPermissions = permissionGroups.flatMap(([, items]) => items.map((item) => item.id));
const permissionRequirements: { permission: Permission; requires: Permission; message: string }[] =
  [
    {
      permission: 'asistencia.manual',
      requires: 'asistencia.ver',
      message: 'Para registrar ingresos se necesita consultar asistencia.',
    },
    {
      permission: 'asistencia.corregir',
      requires: 'asistencia.ver',
      message: 'Para corregir marcas se necesita consultar asistencia.',
    },
    {
      permission: 'revision.resolver',
      requires: 'revision.ver',
      message: 'Para resolver casos se necesita consultar revisión.',
    },
    {
      permission: 'reportes.exportar',
      requires: 'reportes.ver',
      message: 'Para exportar registros se necesita consultar reportes.',
    },
  ];
export function togglePermission(
  current: Permission[],
  permission: Permission,
  enabled: boolean,
): Permission[] {
  const selected = new Set(current);
  if (enabled) {
    selected.add(permission);
    for (const rule of permissionRequirements) {
      if (selected.has(rule.permission)) selected.add(rule.requires);
    }
  } else {
    selected.delete(permission);
    for (const rule of permissionRequirements) {
      if (!selected.has(rule.requires)) selected.delete(rule.permission);
    }
  }
  return allPermissions.filter((item) => selected.has(item));
}
export const defaultPermissions: Record<Role, Permission[]> = {
  Administrador: allPermissions,
  Operador: [
    'asistencia.ver',
    'asistencia.manual',
    'salones.ver',
    'revision.ver',
    'revision.resolver',
    'reportes.ver',
  ],
  Consulta: ['asistencia.ver', 'salones.ver', 'reportes.ver'],
};
export const permissionsFor = (data: SchoolData, role: Role) =>
  role === 'Administrador'
    ? allPermissions
    : (data.rolePermissions?.[role] ?? defaultPermissions[role]);
export function saveUser(data: SchoolData, input: Omit<DemoUser, 'id'> & { id?: string }) {
  const name = requireText(input.name, 'nombre'),
    email = requireText(input.email || '', 'correo').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Escribe un correo válido.');
  if (!roles.includes(input.role)) throw new Error('Selecciona un rol válido.');
  if (data.users.some((user) => user.id !== input.id && user.email?.toLowerCase() === email))
    throw new Error('Ese correo ya está registrado.');
  const previous = data.users.find((user) => user.id === input.id);
  if (input.id && !previous) throw new Error('Usuario no encontrado.');
  if (
    previous?.active &&
    previous.role === 'Administrador' &&
    (!input.active || input.role !== 'Administrador') &&
    !data.users.some(
      (user) => user.id !== previous.id && user.active && user.role === 'Administrador',
    )
  )
    throw new Error('Debe permanecer al menos un administrador activo.');
  const user = { ...input, id: input.id || uid(), name, email };
  data.users = [...data.users.filter((item) => item.id !== user.id), user];
  audit(
    data,
    previous ? 'Actualizar usuario' : 'Crear usuario',
    user.id,
    `${name}, ${input.role}, ${input.active ? 'activo' : 'inactivo'}`,
  );
}
export function savePermissions(data: SchoolData, role: Role, permissions: Permission[]) {
  if (role === 'Administrador') throw new Error('El administrador conserva todos los permisos.');
  if (!roles.includes(role) || permissions.some((item) => !allPermissions.includes(item)))
    throw new Error('Permisos no válidos.');
  const missing = permissionRequirements.find(
    (rule) => permissions.includes(rule.permission) && !permissions.includes(rule.requires),
  );
  if (missing) throw new Error(missing.message);
  data.rolePermissions = { ...data.rolePermissions, [role]: [...new Set(permissions)] };
  audit(data, 'Actualizar permisos', role, permissions.join(', '));
}
