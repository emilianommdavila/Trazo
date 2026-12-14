import { useEffect, useState } from 'react'
import { Users, Copy, RefreshCw } from 'lucide-react'
import { names, manage, type Role } from './access'

type Ref = { id: string; name: string }
type Data = {
  members: { email: string; role: Role }[]
  teams: Ref[]
  participants: { email: string; team: string }[]
  requests: { email: string; created: number }[]
  rules: { project: string; principal: string; folder: string; role: Role }[]
  audit: { id: number; actor: string; action: string; detail: string; created: number }[]
  mail: boolean
}
const tabs = ['Personas', 'Grupos', 'Permisos', 'Solicitudes', 'Auditoría']
const roles: Role[] = ['reader', 'reviewer', 'editor', 'architect', 'guest']
function options(list: Role[], space = false) {
  return list.map((role) => (
    <option key={role} value={role}>
      {space && role === 'guest' ? 'Solo proyectos asignados' : names[role]}
    </option>
  ))
}
function choices(list: Ref[]) {
  return list.map((r) => (
    <option key={r.id} value={r.id}>
      {r.name}
    </option>
  ))
}
export function Access({
  space,
  projects,
  api,
}: {
  space: Ref & { role: Role }
  projects: Ref[]
  api: (path: string, body?: string) => Promise<any>
}) {
  const [data, set] = useState<Data>()
  const [tab, show] = useState(tabs[0])
  const [email, invite] = useState('')
  const [role, level] = useState<Role>('reader')
  const [team, group] = useState('')
  const [project, choose] = useState(projects[0]?.id || '')
  const [folder, select] = useState('')
  const [folders, load] = useState<Ref[]>([])
  const [notice, tell] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const [unsent, draft] = useState('')
  const query = '?space=' + encodeURIComponent(space.id)
  const link = location.origin + '/?request=' + encodeURIComponent(space.id)
  async function refresh() {
    try {
      set(await api('access' + query))
      fail('')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  useEffect(() => {
    load([])
    select('')
    if (!project || tab !== 'Permisos') return
    let active = true
    api('folders' + query + '&project=' + project)
      .then((rows) => {
        if (active) load(rows)
      })
      .catch(() => {
        if (active) fail('No se pudieron cargar los paquetes.')
      })
    return () => {
      active = false
    }
  }, [project, tab])
  async function save(op: string, body: Record<string, unknown>) {
    wait(true)
    fail('')
    tell('')
    draft('')
    try {
      const result = await api(op + query, JSON.stringify(body))
      if (op === 'invite') {
        invite('')
        if (!result.sent) draft(String(body.email))
        tell(
          result.sent
            ? 'Acceso habilitado. Invitación enviada.'
            : 'Acceso habilitado. Compartí el enlace o enviá la invitación desde tu correo.',
        )
      } else tell('Cambios guardados.')
      await refresh()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const assigned = space.role === 'owner' ? [...roles, 'admin' as const] : roles
  const people =
    data?.members.filter((m) => !manage(m.role)).map((m) => ({ id: m.email, name: m.email })) || []
  const principals = [
    ...people,
    ...(data?.teams || []).map((t) => ({ ...t, name: 'Grupo · ' + t.name })),
  ]
  const selected = data?.teams.find((t) => t.id === team) || data?.teams[0]
  const roleSelect = (
    <select
      aria-label="Rol para altas"
      value={role}
      onChange={(e) => level(e.target.value as Role)}
    >
      {options(assigned, true)}
    </select>
  )
  return (
    <section className="access-panel">
      <div className="cloud-actions">
        <h2>
          <Users />
          Acceso al espacio
        </h2>
        <button title="Actualizar accesos" onClick={() => refresh()}>
          <RefreshCw />
        </button>
      </div>
      <nav className="cloud-actions">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              show(t)
              tell('')
              draft('')
            }}
          >
            {t}
            {t === 'Solicitudes' && data ? ` (${data.requests.length})` : ''}
          </button>
        ))}
      </nav>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {unsent && (
        <a
          href={`mailto:${encodeURIComponent(unsent)}?subject=Trazo&body=${encodeURIComponent(`Te habilité en ${space.name}. Ingresá con tu cuenta de Google en ${location.origin}/`)}`}
        >
          Abrir invitación en mi correo
        </a>
      )}
      {data && (
        <fieldset disabled={busy}>
          {tab === 'Personas' && (
            <>
              <p>
                El rol de espacio se aplica a todos sus proyectos. Para limitar la invitación elegí
                «Solo proyectos asignados» y después configurá Permisos.
              </p>
              <form
                className="cloud-actions"
                onSubmit={(e) => {
                  e.preventDefault()
                  save('invite', { email, role })
                }}
              >
                <input
                  required
                  type="email"
                  value={email}
                  placeholder="Correo de Google"
                  onChange={(e) => invite(e.target.value)}
                />
                {roleSelect}
                <button className="primary">
                  {data.mail ? 'Invitar por correo' : 'Habilitar acceso'}
                </button>
              </form>
              <p>
                Lectores consultan; revisores comentan; modeladores y arquitectos editan.
                Administradores gestionan accesos y el propietario designa administradores.
              </p>
              {data.members.map((m) => (
                <div key={m.email} className="cloud-person">
                  <strong>{m.email}</strong>
                  {m.role === 'owner' || (m.role === 'admin' && space.role !== 'owner') ? (
                    <small>{names[m.role]}</small>
                  ) : (
                    <>
                      <select
                        aria-label={'Rol de ' + m.email}
                        value={m.role}
                        onChange={(e) => save('role', { email: m.email, role: e.target.value })}
                      >
                        {options(assigned, true)}
                      </select>
                      <button
                        onClick={() => {
                          if (confirm(`¿Revocar todo el acceso de ${m.email} a ${space.name}?`))
                            save('remove', { email: m.email })
                        }}
                      >
                        Quitar acceso
                      </button>
                    </>
                  )}
                </div>
              ))}
            </>
          )}
          {tab === 'Solicitudes' && (
            <>
              <p>
                Compartí este enlace para que una persona identificada con Google pueda solicitar
                acceso. Código: <b>{space.id}</b>
              </p>
              <div className="cloud-actions">
                <input readOnly value={link} onFocus={(e) => e.target.select()} />
                <button
                  onClick={() =>
                    navigator.clipboard.writeText(link).then(
                      () => tell('Enlace copiado.'),
                      () => fail('Copiá el enlace del campo.'),
                    )
                  }
                >
                  <Copy />
                  Copiar enlace
                </button>
              </div>
              {!data.requests.length ? (
                <p>No hay solicitudes pendientes.</p>
              ) : (
                <div className="cloud-actions">Rol al aprobar {roleSelect}</div>
              )}
              {data.requests.map((r) => (
                <div key={r.email} className="cloud-person">
                  {r.email} · {new Date(r.created).toLocaleDateString('es-AR')}
                  <button onClick={() => save('invite', { email: r.email, role })}>Aprobar</button>
                  <button onClick={() => save('reject', { email: r.email })}>Rechazar</button>
                </div>
              ))}
            </>
          )}
          {tab === 'Grupos' && (
            <>
              <form
                className="cloud-actions"
                onSubmit={(e) => {
                  e.preventDefault()
                  const name = new FormData(e.currentTarget).get('name')
                  save('team', { name })
                  e.currentTarget.reset()
                }}
              >
                <input required name="name" maxLength={80} placeholder="Nombre del grupo" />
                <button className="primary">Crear grupo</button>
              </form>
              {selected && (
                <>
                  <div className="cloud-actions">
                    <select
                      aria-label="Grupo"
                      value={selected.id}
                      onChange={(e) => group(e.target.value)}
                    >
                      {choices(data.teams)}
                    </select>
                    <button
                      onClick={() => {
                        if (confirm('¿Borrar el grupo y sus reglas?'))
                          save('deleteTeam', { team: selected.id })
                      }}
                    >
                      Eliminar grupo
                    </button>
                  </div>
                  <p>Marcá las personas que integran este grupo. Asignale proyectos en Permisos.</p>
                  {people.map((m) => {
                    const checked = data.participants.some(
                      (t) => t.team === selected.id && t.email === m.id,
                    )
                    return (
                      <label className="cloud-person" key={m.id}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            save('participant', { email: m.id, team: selected.id, remove: checked })
                          }
                        />
                        {m.name}
                      </label>
                    )
                  })}
                </>
              )}
            </>
          )}
          {tab === 'Permisos' && (
            <>
              <p>
                La regla personal tiene prioridad sobre los grupos. Si coinciden varios grupos, se
                usa el mayor permiso. Los paquetes heredan del más cercano y solo regulan edición y
                comentarios. Para ocultar datos, restringí el proyecto completo.
              </p>
              <div className="cloud-actions">
                <select
                  aria-label="Proyecto"
                  value={project}
                  onChange={(e) => choose(e.target.value)}
                >
                  {choices(projects)}
                </select>
                <select
                  aria-label="Paquete"
                  value={folder}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Proyecto completo</option>
                  {choices(folders)}
                </select>
              </div>
              {!project || !principals.length ? (
                <p>Necesitás un proyecto y una persona o grupo para asignar reglas.</p>
              ) : (
                principals.map((m) => {
                  const rule = data.rules.find(
                    (r) => r.project === project && r.folder === folder && r.principal === m.id,
                  )
                  return (
                    <div className="cloud-person" key={m.id}>
                      {m.name}
                      <select
                        aria-label={'Permiso de ' + m.name}
                        value={rule?.role || 'inherit'}
                        onChange={(e) =>
                          save('permission', {
                            principal: m.id,
                            role: e.target.value,
                            folder,
                            project,
                          })
                        }
                      >
                        <option value="inherit">Heredar</option>
                        {options(roles.filter((r) => !folder || r !== 'guest'))}
                      </select>
                    </div>
                  )
                })
              )}
            </>
          )}
          {tab === 'Auditoría' && (
            <>
              <p>
                Últimos 100 eventos de acceso y administración. Los cambios del modelo están en
                Versiones.
              </p>
              {data.audit.map((a) => (
                <div className="cloud-person" key={a.id}>
                  <small>{new Date(a.created).toLocaleString('es-AR')}</small>
                  <b>{a.action}</b>
                  {a.actor}
                  <small>{a.detail}</small>
                </div>
              ))}
            </>
          )}
        </fieldset>
      )}
    </section>
  )
}
