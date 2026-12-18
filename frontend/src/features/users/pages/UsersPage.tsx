import { useState } from 'react';
import { Check, KeyRound, Pencil, Plus, ShieldCheck, Users } from 'lucide-react';
import { useSchool } from '../../../app/providers/SchoolProvider';
import { roles, type DemoUser, type Role, type Permission } from '../../../shared/school/types';
import {
  Badge,
  DataTable,
  Field,
  FormDialog,
  Panel,
  textValue as v,
} from '../../../shared/ui/SchoolUI';
import { Person } from '../../../shared/ui/SchoolPrimitives';
import {
  allPermissions,
  permissionGroups,
  permissionsFor,
  savePermissions,
  saveUser,
  togglePermission,
} from '../domain/access';
export default function UsersPage() {
  const { data, run } = useSchool();
  const [tab, setTab] = useState('users'),
    [form, setForm] = useState(false),
    [selected, setSelected] = useState<DemoUser | null>(null),
    [toggle, setToggle] = useState<DemoUser | null>(null),
    [editRole, setEditRole] = useState<Role | null>(null),
    [permissions, setPermissions] = useState<Permission[]>([]);
  const edit = (user: DemoUser | null) => {
    setSelected(user);
    setForm(true);
  };
  const launchRole = (role: Role) => {
    setPermissions([...permissionsFor(data, role)]);
    setEditRole(role);
  };
  return (
    <>
      <div className="module-tabs" role="group" aria-label="Administración de accesos">
        <button aria-pressed={tab === 'users'} onClick={() => setTab('users')}>
          <Users size={17} aria-hidden="true" />
          Usuarios<span>{data.users.length}</span>
        </button>
        <button aria-pressed={tab === 'roles'} onClick={() => setTab('roles')}>
          <KeyRound size={17} aria-hidden="true" />
          Roles y permisos<span>{roles.length}</span>
        </button>
      </div>
      {tab === 'users' ? (
        <Panel
          title="Equipo del colegio"
          actions={
            <button className="school-button" onClick={() => edit(null)}>
              <Plus size={16} aria-hidden="true" />
              Crear usuario
            </button>
          }
        >
          <DataTable heads={['Usuario', 'Rol', 'Estado', 'Acciones']}>
            {data.users.map((user) => (
              <tr key={user.id}>
                <td>
                  <Person name={user.name} code={user.email} />
                </td>
                <td>
                  <span className={`role-pill role-${user.role.toLowerCase()}`}>
                    <ShieldCheck size={13} aria-hidden="true" />
                    {user.role}
                  </span>
                </td>
                <td>
                  <Badge tone={user.active ? 'green' : 'neutral'}>
                    {user.active ? 'Activo' : 'Inactivo'}
                  </Badge>
                </td>
                <td>
                  <div className="school-actions">
                    <button className="school-link" onClick={() => edit(user)}>
                      <Pencil size={13} aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      className={`school-link ${user.active ? 'danger' : ''}`}
                      onClick={() => setToggle(user)}
                    >
                      {user.active ? 'Desactivar' : 'Activar'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      ) : (
        <div className="roles-grid">
          {roles.map((role, index) => (
            <article className={`role-card tone-${['green', 'amber', 'blue'][index]}`} key={role}>
              <span className="management-icon">
                <ShieldCheck size={27} aria-hidden="true" />
              </span>
              <h2>{role}</h2>
              <p>
                {data.users.filter((user) => user.active && user.role === role).length} usuarios
                activos
              </p>
              <strong>
                {permissionsFor(data, role).length}
                <span> de {allPermissions.length} permisos</span>
              </strong>
              <button className="school-button secondary" onClick={() => launchRole(role)}>
                {role === 'Administrador' ? 'Ver permisos' : 'Configurar permisos'}
              </button>
            </article>
          ))}
        </div>
      )}
      {form && (
        <FormDialog
          title={selected ? 'Editar usuario' : 'Crear usuario'}
          submit="Guardar usuario"
          onClose={() => setForm(false)}
          onSubmit={(f) =>
            run((d) =>
              saveUser(d, {
                id: selected?.id,
                name: v(f, 'name'),
                email: v(f, 'email'),
                role: v(f, 'role') as Role,
                active: f.get('active') === 'on',
              }),
            )
          }
        >
          <Field label="Nombre completo">
            <input name="name" required maxLength={180} defaultValue={selected?.name} />
          </Field>
          <Field label="Correo electrónico">
            <input
              type="email"
              name="email"
              required
              maxLength={180}
              defaultValue={selected?.email}
              autoComplete="off"
            />
          </Field>
          <Field label="Rol">
            <select name="role" defaultValue={selected?.role || 'Consulta'}>
              {roles.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
          </Field>
          <label className="school-check">
            <input type="checkbox" name="active" defaultChecked={selected?.active ?? true} />
            Usuario activo
          </label>
        </FormDialog>
      )}
      {toggle && (
        <FormDialog
          title={toggle.active ? 'Desactivar usuario' : 'Activar usuario'}
          submit={toggle.active ? 'Desactivar usuario' : 'Activar usuario'}
          onClose={() => setToggle(null)}
          onSubmit={() => run((d) => saveUser(d, { ...toggle, active: !toggle.active }))}
        >
          <p>{toggle.name}</p>
          <p>
            {toggle.active
              ? 'Su registro se conservará como inactivo.'
              : 'Su registro volverá a estar activo.'}
          </p>
        </FormDialog>
      )}
      {editRole && (
        <FormDialog
          title={`Permisos de ${editRole.toLowerCase()}`}
          submit={editRole === 'Administrador' ? 'Cerrar' : 'Guardar permisos'}
          onClose={() => setEditRole(null)}
          onSubmit={() =>
            editRole === 'Administrador'
              ? true
              : run((d) => savePermissions(d, editRole, permissions))
          }
        >
          <div className="permission-groups">
            {permissionGroups.map(([group, items]) => (
              <fieldset key={group}>
                <legend>{group}</legend>
                {items.map((item) => (
                  <label key={item.id} className="permission-option">
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      disabled={editRole === 'Administrador'}
                      checked={permissions.includes(item.id)}
                      onChange={(e) =>
                        setPermissions((current) =>
                          togglePermission(current, item.id, e.target.checked),
                        )
                      }
                    />
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </FormDialog>
      )}
    </>
  );
}
