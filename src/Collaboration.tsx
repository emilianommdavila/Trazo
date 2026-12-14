import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Users, Check, Copy, Radio, WifiOff, Layers } from 'lucide-react'
import { Room, createRoom, type Profile, type Peer } from './live'
import type { Project } from './model'
import type { Policy } from './access'

const palette = ['#6650d9', '#0879c9', '#d14b74', '#02866b', '#be5713', '#a044c1']
function preferences(): Profile {
  const cached = localStorage.getItem('trazo-profile')
  return cached
    ? JSON.parse(cached)
    : { name: '', color: palette[Math.floor(Math.random() * palette.length)] }
}
export function remember(room: string, name: string) {
  localStorage.setItem(
    'trazo-recent',
    JSON.stringify([[room, name], ...recent().filter(([id]) => id !== room)].slice(0, 12)),
  )
}
export function recent(): string[][] {
  return JSON.parse(localStorage.getItem('trazo-recent') || '[]')
}
function Identity({ join, label }: { join: (p: Profile) => void; label: string }) {
  const [profile, set] = useState(preferences)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!profile.name.trim()) return
        const value = { ...profile, name: profile.name.trim() }
        localStorage.setItem('trazo-profile', JSON.stringify(value))
        join(value)
      }}
    >
      <label>
        Tu nombre
        <input
          required
          autoFocus
          placeholder="Ej. Emilia"
          maxLength={28}
          value={profile.name}
          onChange={(e) => set({ ...profile, name: e.target.value })}
        />
      </label>
      <div className="colors">
        {palette.map((color) => (
          <button
            key={color}
            type="button"
            title={color}
            style={{ background: color, outlineColor: color }}
            className={color === profile.color ? 'picked' : ''}
            onClick={() => set({ ...profile, color })}
          >
            {color === profile.color && <Check />}
          </button>
        ))}
      </div>
      <footer>
        <button className="primary" disabled={!profile.name.trim()}>
          {label}
        </button>
      </footer>
    </form>
  )
}
function Popup({ close, children }: { close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} className="shareBox">
      <button className="closeShare" title="Cerrar" onClick={close}>
        ✕
      </button>
      {children}
    </dialog>
  )
}
export function StartSharing({ project }: { project: Project }) {
  const [show, setShow] = useState(false)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <button className="primary share" onClick={() => setShow(true)} title="Compartir">
        <Users />
        <span>Compartir</span>
      </button>
      {show && (
        <Popup close={() => setShow(false)}>
          <h2>Compartir «{project.name}»</h2>
          <p>
            Se creará una copia colaborativa en este servidor. El original queda en tu navegador.
            Quien tenga el enlace podrá editar la sala.
          </p>
          {error && (
            <p className="danger">No se pudo crear la sala. Verificá el servidor de Trazo.</p>
          )}
          {busy ? (
            <p>Creando sala…</p>
          ) : (
            <Identity
              label="Crear sala"
              join={async (user) => {
                setBusy(true)
                try {
                  const id = await createRoom(project)
                  sessionStorage.setItem('host:' + id, JSON.stringify(user))
                  remember(id, project.name)
                  location.assign(`/?join=1#room=${id}`)
                } catch {
                  setBusy(false)
                  setError(true)
                }
              }}
            />
          )}
        </Popup>
      )}
    </>
  )
}
export function LiveProject({
  id,
  account,
  children,
}: {
  id: string
  account?: { subject: string; name: string; policy: Policy }
  children: (room: Room, p: Project, invite: boolean) => ReactNode
}) {
  const [host] = useState(
    () => location.search === '?join=1' && sessionStorage.getItem('host:' + id),
  )
  const [user, setUser] = useState<Profile | undefined>(() =>
    account
      ? {
          name: account.name,
          color:
            palette[
              Array.from(account.subject).reduce((sum, c) => sum + c.charCodeAt(0), 0) %
                palette.length
            ],
        }
      : host
        ? JSON.parse(host)
        : undefined,
  )
  const [room, setRoom] = useState<Room>()
  const [project, setProject] = useState<Project>()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!user) return
    sessionStorage.removeItem('host:' + id)
    window.history.replaceState(null, '', `/#room=${id}`)
    const session = new Room(id, user, account?.subject, account?.policy)
    setRoom(session)
    function refresh() {
      const p = session.snapshot()
      if (p) setProject(p)
    }
    session.root.observeDeep(refresh)
    const timer = setTimeout(() => setSlow(true), 6500)
    return () => {
      clearTimeout(timer)
      session.root.unobserveDeep(refresh)
      session.close()
    }
  }, [user, id])
  useEffect(() => {
    if (project && !account) remember(id, project.name)
  }, [id, project?.name])
  if (room && project) return children(room, project, !!host)
  return (
    <div className="lobby">
      <div>
        <div className="brand">
          <b>
            <Layers />
          </b>
          Trazo
        </div>
        <h2>Proyecto compartido</h2>
        {user ? (
          <p>
            {slow
              ? 'Sin conexión. Verificá el enlace y la red. Seguimos intentando…'
              : 'Abriendo sala…'}
          </p>
        ) : (
          <>
            <p>Elegí el nombre y el color que verán las otras personas.</p>
            <Identity label="Entrar a la sala" join={setUser} />
          </>
        )}
        <a href="/">Volver a mis proyectos</a>
      </div>
    </div>
  )
}
function avatar(user: Profile) {
  return (
    <div className="avatar" style={{ background: user.color, color: '#fff' }}>
      {user.name.slice(0, 2).toUpperCase()}
    </div>
  )
}
export function People({
  room,
  project,
  invite,
}: {
  room: Room
  project: Project
  invite: boolean
}) {
  const [show, setShow] = useState(invite)
  const [list, setList] = useState<Peer[]>(room.peers())
  const [online, setOnline] = useState(room.provider.synced)
  const [origins, setOrigins] = useState<string[]>([])
  const [origin, setOrigin] = useState(location.origin)
  const [copied, setCopied] = useState(false)
  const me = room.provider.awareness.getLocalState()!.user as Profile
  useEffect(() => {
    const refresh = () => {
      const peers = room.peers()
      setList((prev) =>
        prev.length === peers.length &&
        prev.every(
          (p, i) =>
            p.id === peers[i].id &&
            p.diagram === peers[i].diagram &&
            p.user.name === peers[i].user.name &&
            p.user.color === peers[i].user.color,
        )
          ? prev
          : peers,
      )
    }
    const status = () => setOnline(room.provider.synced)
    room.provider.on('sync', status)
    room.provider.awareness.on('change', refresh)
    status()
    refresh()
    fetch('/api/network')
      .then((r) => r.json())
      .then((addresses: string[]) => {
        setOrigins([...new Set([...addresses, location.origin])])
        if (addresses.length && ['localhost', '127.0.0.1'].includes(location.hostname))
          setOrigin(addresses[0])
      })
      .catch(() => {})
    return () => {
      room.provider.awareness.off('change', refresh)
      room.provider.off('sync', status)
    }
  }, [room])
  const url = origin + '/#room=' + room.id
  const title = (peer: Peer) =>
    `${peer.user.name} · ${project.diagrams.find((d) => d.id === peer.diagram)?.name || 'Entrando…'}`
  return (
    <>
      <button
        className={'people ' + (online ? '' : 'danger')}
        title={online ? 'Conectado' : 'Sin conexión · Reintentando'}
        onClick={() => setShow(true)}
      >
        {online ? <Radio color="#008562" /> : <WifiOff />}
        <span>{online ? 'En vivo' : 'Reconectando'}</span>
        {avatar(me)}
        {list.slice(0, 3).map((peer) => (
          <div key={peer.id} title={title(peer)}>
            {avatar(peer.user)}
          </div>
        ))}
        {list.length > 3 && `+${list.length - 3}`}
      </button>
      <button className="primary share" onClick={() => setShow(true)} title="Compartir">
        <Users />
        <span>Compartir</span>
      </button>
      {show && (
        <Popup close={() => setShow(false)}>
          <h2>Compartir sala</h2>
          <p>
            {room.account
              ? 'El enlace respeta los permisos del proyecto. Los accesos se administran en Mis proyectos → Acceso al espacio.'
              : 'Quien tenga este enlace puede editar el proyecto mientras el servidor esté disponible.'}
          </p>
          {origins.length > 1 ? (
            <select
              aria-label="Dirección del servidor"
              value={origin}
              onChange={(e) => {
                setOrigin(e.target.value)
                setCopied(false)
              }}
            >
              {origins.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          ) : (
            !room.account &&
            ['127.0.0.1', 'localhost'].includes(location.hostname) && (
              <p>
                Solo en este equipo. Para usar la red local, iniciá con <code>npm.cmd run lan</code>
                .
              </p>
            )
          )}
          <input
            readOnly
            aria-label="Enlace de edición"
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="primary"
            onClick={async (e) => {
              const input = e.currentTarget.previousElementSibling as HTMLInputElement
              try {
                await navigator.clipboard.writeText(url)
                setCopied(true)
              } catch {
                input.select()
                setCopied(document.execCommand('copy'))
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copiado' : 'Copiar enlace'}
          </button>
          <h3>Participantes · {list.length + 1}</h3>
          <div className="participant">
            {avatar(me)}
            {me.name} (vos)
          </div>
          {list.map((peer) => (
            <div key={peer.id} className="participant">
              {avatar(peer.user)}
              {title(peer)}
            </div>
          ))}
          <a href="/">{room.account ? 'Mis proyectos' : 'Volver a mis proyectos locales'}</a>
        </Popup>
      )}
    </>
  )
}
