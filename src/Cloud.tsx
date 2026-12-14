import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { Cloud as CloudIcon, Folder, Layers, LogOut, Plus, Upload } from 'lucide-react'
import { manage, writeModel, names, type Policy, type Role } from './access'
import { Access } from './AccessPanel'
import { LiveProject } from './Collaboration'
import { createRoom } from './live'
import { empty, importProject, type Project } from './model'
import './cloud.css'

type Home = {
  user: { name: string; email: string; subject: string }
  spaces: { id: string; name: string; role: Role }[]
  projects: { id: string; space: string; name: string; created: number; policy: Policy }[]
  pending: string[]
}
type Challenge = { client: string; nonce: string }
async function api(path: string, body?: string) {
  const response = await fetch('/api/' + path, body === undefined ? {} : { method: 'POST', body })
  const result = await response.json()
  if (!response.ok) throw Error(result)
  return result
}
function Login({ client, nonce }: Challenge) {
  const button = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!client) return
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onerror = () => setError('No se pudo conectar con Google.')
    script.onload = () => {
      const google = Reflect.get(window, 'google').accounts.id
      google.initialize({
        client_id: client,
        nonce,
        callback: async ({ credential }: { credential: string }) => {
          try {
            await api('login', credential)
            location.reload()
          } catch (e) {
            setError((e as Error).message)
          }
        },
      })
      if (button.current)
        google.renderButton(button.current, { size: 'large', theme: 'outline', locale: 'es' })
    }
    document.head.append(script)
    return () => script.remove()
  }, [client, nonce])
  return (
    <div className="lobby">
      <div>
        <div className="brand">
          <b>
            <Layers />
          </b>
          Trazo
        </div>
        <h2>Tu espacio de arquitectura</h2>
        <p>
          {client
            ? 'Ingresá con la cuenta de Google autorizada por tu organización.'
            : 'Falta configurar Google para habilitar el acceso privado.'}
        </p>
        <div ref={button} />
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  )
}

export function Cloud({
  id,
  children,
}: {
  id?: string
  children: ComponentProps<typeof LiveProject>['children']
}) {
  const [data, set] = useState<Home | Challenge>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [selected, select] = useState(localStorage.getItem('trazo-space') || '')
  const [filter, search] = useState('')
  const [request, ask] = useState(new URLSearchParams(location.search).get('request') || '')
  const [requesting, toggleRequest] = useState(!!request)
  const file = useRef<HTMLInputElement>(null)
  async function refresh() {
    set(await api('home'))
  }
  useEffect(() => {
    refresh().catch(() => fail('No se pudo conectar con Trazo Cloud.'))
  }, [])
  async function run(job: () => Promise<void>) {
    wait(true)
    fail('')
    try {
      await job()
    } catch (e) {
      fail(
        (e as Error).message ||
          'No se pudo guardar. Verificá la conexión y el tamaño del proyecto.',
      )
    } finally {
      wait(false)
    }
  }
  if (!data)
    return (
      <div className="lobby">
        <div>
          {error || 'Abriendo Trazo…'}
          {error && <button onClick={() => location.reload()}>Reintentar</button>}
        </div>
      </div>
    )
  if ('client' in data) return <Login {...data} />
  const project = data.projects.find((p) => p.id === id)
  if (id)
    return project ? (
      <LiveProject id={id} account={{ ...data.user, policy: project.policy }}>
        {children}
      </LiveProject>
    ) : (
      <div className="lobby">
        <div>
          Tu cuenta no tiene acceso a este proyecto. <a href="/">Mis proyectos</a>
        </div>
      </div>
    )
  const space = data.spaces.find((s) => s.id === selected) || data.spaces[0]
  const owner = manage(space?.role)
  const projects = data.projects.filter(
    (p) => p.space === space?.id && p.name.toLowerCase().includes(filter.toLowerCase()),
  )
  function switchSpace(id: string) {
    select(id)
    localStorage.setItem('trazo-space', id)
    search('')
  }
  async function upload(p: Project) {
    const room = await createRoom(p, space.id)
    location.assign('/#room=' + room)
  }
  return (
    <div className="cloud-home">
      <header>
        <div className="brand">
          <b>
            <Layers />
          </b>
          Trazo
        </div>
        <span>Cloud</span>
        <small>{data.user.email}</small>
        <button
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api('logout', '')
              location.replace('/')
            })
          }
        >
          <LogOut />
          Salir
        </button>
      </header>
      <div className="cloud-body">
        <div className="cloud-actions">
          <select
            disabled={busy}
            aria-label="Espacio"
            value={space?.id || ''}
            onChange={(e) => switchSpace(e.target.value)}
          >
            {data.spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {data.spaces.some((s) => s.role === 'owner') && (
            <button
              disabled={busy}
              onClick={() => {
                const name = prompt('Nombre de la organización o espacio')?.trim()
                if (name)
                  run(async () => {
                    const id = await api('spaces', name)
                    await refresh()
                    switchSpace(id)
                  })
              }}
            >
              <Plus />
              Nuevo espacio
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {(!space || requesting) && !data.spaces.some((s) => s.id === request.trim()) && (
          <section>
            <h2>Solicitar acceso</h2>
            <p>Ingresá el código de espacio que te compartió el administrador.</p>
            <form
              className="cloud-actions"
              onSubmit={(e) => {
                e.preventDefault()
                run(async () => {
                  await api('request?space=' + encodeURIComponent(request.trim()), '')
                  await refresh()
                })
              }}
            >
              <input
                required
                placeholder="Código de espacio"
                value={request}
                onChange={(e) => ask(e.target.value)}
              />
              <button disabled={busy || data.pending.includes(request.trim())}>
                {data.pending.includes(request.trim()) ? 'Solicitud pendiente' : 'Solicitar acceso'}
              </button>
            </form>
          </section>
        )}
        {!space ? (
          <p>
            {data.pending.length
              ? 'Cuando aprueben tu solicitud, recargá la página.'
              : 'También podés pedirle al propietario que te agregue directamente.'}
          </p>
        ) : (
          <>
            <h1>Mis proyectos</h1>
            <div className="cloud-actions">
              <small>{space.role === 'guest' ? 'Acceso por proyecto' : names[space.role]}</small>
              <button
                onClick={() => {
                  ask('')
                  toggleRequest(true)
                }}
              >
                Solicitar otro espacio
              </button>
            </div>
            <div className="cloud-actions">
              <input
                type="search"
                placeholder="Buscar proyecto"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <button
                className="primary"
                disabled={busy || !writeModel(space.role)}
                onClick={() => {
                  const title = prompt('Nombre del proyecto')?.trim()
                  if (title) run(() => upload(empty(title)))
                }}
              >
                <Plus />
                Nuevo proyecto
              </button>
              <button
                disabled={busy || !writeModel(space.role)}
                onClick={() => file.current?.click()}
              >
                <Upload />
                Importar JSON
              </button>
              <input
                type="file"
                hidden
                accept=".json"
                ref={file}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f)
                    run(async () => {
                      let project
                      try {
                        project = importProject(await f.text())
                      } catch {
                        throw Error('Elegí un archivo JSON exportado por Trazo.')
                      }
                      await upload(project)
                    })
                }}
              />
            </div>
            <div className="cloud-grid">
              {projects.map((p) => (
                <a href={'/#room=' + p.id} key={p.id}>
                  <Folder />
                  <strong>{p.name}</strong>
                  <small>{names[p.policy.role]}</small>
                  <small>
                    <CloudIcon />
                    Creado el {new Date(p.created).toLocaleDateString('es-AR')}
                  </small>
                </a>
              ))}
            </div>
            {!projects.length && (
              <p>
                {filter
                  ? 'Sin resultados.'
                  : 'Creá un proyecto o importá una copia de tu modelo local.'}
              </p>
            )}
            {owner && (
              <Access
                key={space.id}
                space={space}
                api={api}
                projects={data.projects.filter((p) => p.space === space.id)}
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
