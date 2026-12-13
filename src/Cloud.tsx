import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { Cloud as CloudIcon, Folder, Layers, LogOut, Plus, Upload, Users } from 'lucide-react'
import { LiveProject } from './Collaboration'
import { createRoom } from './live'
import { empty, importProject, type Project } from './model'
import './cloud.css'

type Home = {
  user: { name: string; email: string; subject: string }
  spaces: { id: string; name: string; role: 'owner' | 'editor' }[]
  projects: { id: string; space: string; name: string; created: number }[]
  members: { email: string; role: string; space: string }[]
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
  const [email, invite] = useState('')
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
  if (id)
    return data.projects.some((p) => p.id === id) ? (
      <LiveProject id={id} account={data.user}>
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
  const owner = space?.role === 'owner'
  const projects = data.projects.filter(
    (p) => p.space === space?.id && p.name.toLowerCase().includes(filter.toLowerCase()),
  )
  function switchSpace(id: string) {
    select(id)
    localStorage.setItem('trazo-space', id)
    search('')
    invite('')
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
        {!space ? (
          <p>Pedile al propietario que te agregue a un espacio.</p>
        ) : (
          <>
            <h1>Mis proyectos</h1>
            <div className="cloud-actions">
              <input
                type="search"
                placeholder="Buscar proyecto"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  const title = prompt('Nombre del proyecto')?.trim()
                  if (title) run(() => upload(empty(title)))
                }}
              >
                <Plus />
                Nuevo proyecto
              </button>
              <button disabled={busy} onClick={() => file.current?.click()}>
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
              <section>
                <h2>
                  <Users /> Acceso al espacio
                </h2>
                <p>
                  Los editores pueden ver y modificar todos los proyectos de este espacio. Habilitá
                  su correo de Google y compartiles el enlace manualmente.
                </p>
                <form
                  className="cloud-actions"
                  onSubmit={(e) => {
                    e.preventDefault()
                    run(async () => {
                      await api('invite?space=' + space.id, email)
                      invite('')
                      await refresh()
                    })
                  }}
                >
                  <input
                    type="email"
                    required
                    placeholder="Correo de Google"
                    value={email}
                    onChange={(e) => invite(e.target.value)}
                  />
                  <button disabled={busy}>Habilitar editor</button>
                </form>
                {data.members
                  .filter((m) => m.space === space.id)
                  .map((m) => (
                    <div className="cloud-person" key={m.email}>
                      {m.email} <small>{m.role === 'owner' ? 'Propietario' : 'Editor'}</small>
                      {m.role === 'editor' && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (confirm(`¿Quitar el acceso de ${m.email} a todo el espacio?`))
                              run(async () => {
                                await api('remove?space=' + space.id, m.email)
                                await refresh()
                              })
                          }}
                        >
                          Quitar acceso
                        </button>
                      )}
                    </div>
                  ))}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
