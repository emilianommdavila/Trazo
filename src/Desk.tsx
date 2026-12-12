import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  DockviewReact,
  themeLight,
  type DockviewApi,
  type IDockviewPanelProps,
  type IDockviewPanel,
  type IDockviewHeaderActionsProps,
  type SerializedDockview,
  type PositionResolver,
  type Position,
} from 'dockview-react'
import {
  Check,
  ChevronDown,
  Columns2,
  LayoutDashboard,
  Lock,
  Maximize2,
  Minimize2,
  PanelsTopLeft,
  Plus,
  SquareArrowOutUpRight,
  Unlock,
  X,
} from 'lucide-react'
import { sections } from './Panel'
import type { Diagram } from './model'
import 'dockview-react/dist/styles/dockview.css'
import './desk.css'

export const canvasId = (id: string) => 'diagram:' + id
const isDiagram = (id: string) => id.startsWith('diagram:')
const diagramId = (id: string) => id.slice(8)
const side = ['Explorador', 'Propiedades', 'Herramientas', 'Historial', 'Comentarios']
const presets = [
  'Modelado',
  'Arquitectura empresarial',
  'Trazabilidad',
  'Análisis funcional',
  'Documentación',
  'Testing',
  'Gestión',
  'Presentación',
]
type Layout = { layout: SerializedDockview; diagram: string }
type Named = { name: string; state: Layout }
export type Controller = { show: (id: string, beside?: string) => void }
type Props = {
  controller: RefObject<Controller | null>
  storage: string
  diagrams: Diagram[]
  active: string
  activate: (diagram: string) => void
  add: (beside?: string) => void
  render: (id: string) => ReactNode
}
type Actions = {
  render: Props['render']
  add: Props['add']
  locked: boolean
  split: (panel: IDockviewPanel) => void
}
const Context = createContext<Actions | null>(null)
const components = { content: Content }
// The four outer quarters split a group; the center stacks tabs.
const resolver: PositionResolver = {
  resolve({ x, y, width, height, zones }) {
    if (!width || !height) return null
    const dx = x / width - 0.5,
      dy = y / height - 0.5
    const horizontal = Math.abs(dx) > Math.abs(dy)
    const side: Position = horizontal ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'top' : 'bottom'
    const position = Math.max(Math.abs(dx), Math.abs(dy)) < 0.25 ? 'center' : side
    return zones.has(position) ? { position } : null
  },
}

function Content({ api }: IDockviewPanelProps) {
  const ctx = useContext(Context)!
  const [visible, set] = useState(api.isVisible)
  useEffect(() => {
    const sub = api.onDidVisibilityChange((e) => set(e.isVisible))
    set(api.isVisible)
    return () => sub.dispose()
  }, [api])
  // Keep forms mounted, but stop rendering inactive canvases and their live cursors.
  const last = useRef<ReactNode>(null)
  if (visible) last.current = ctx.render(api.id)
  else if (isDiagram(api.id)) last.current = null
  return (
    <div className="desk-content" data-pane={api.id}>
      {last.current}
    </div>
  )
}
function float(api: DockviewApi, panel: IDockviewPanel) {
  const width = Math.min(innerWidth - 28, side.includes(panel.id) ? 335 : 760)
  api.addFloatingGroup(panel, {
    width,
    height: Math.min(520, innerHeight - 185),
    x: Math.max(10, (innerWidth - width) / 2),
    y: 24,
  })
}
function dock(api: DockviewApi, panel: IDockviewPanel) {
  const group =
    api.groups.find(
      (g) => g.api.location.type === 'grid' && g.panels.some((p) => isDiagram(p.id)),
    ) || api.groups.find((g) => g.api.location.type === 'grid')
  panel.api.moveTo({
    group,
    position: group
      ? panel.id === 'Explorador'
        ? 'left'
        : side.includes(panel.id)
          ? 'right'
          : 'center'
      : 'right',
  })
}
function pop(api: DockviewApi, panel: IDockviewPanel) {
  api.addPopoutGroup(panel).then((ok) => {
    if (!ok) alert('Permití las ventanas emergentes de Trazo para abrir el panel en otro monitor.')
  })
}
function maximize(panel: IDockviewPanel) {
  if (panel.api.isMaximized()) panel.api.exitMaximized()
  else panel.api.maximize()
}
function Header({ activePanel: panel, containerApi: api, location }: IDockviewHeaderActionsProps) {
  const ctx = useContext(Context)!
  const [, refresh] = useState(0)
  useEffect(() => {
    const sub = api.onDidMaximizedGroupChange(() => refresh((x) => x + 1))
    return () => sub.dispose()
  }, [api])
  if (!panel) return null
  const grid = location?.type === 'grid' || !location
  const maximized = panel.api.isMaximized()
  return (
    <div className="dock-actions" onPointerDown={(e) => e.stopPropagation()}>
      {isDiagram(panel.id) && (
        <button title="Crear diagrama" onClick={() => ctx.add()}>
          <Plus />
        </button>
      )}
      {!ctx.locked && (
        <>
          {grid && isDiagram(panel.id) && (
            <button title="Ver dos diagramas" onClick={() => ctx.split(panel)}>
              <Columns2 />
            </button>
          )}
          <button
            title={grid ? 'Hacer flotante' : 'Acoplar'}
            onClick={() => (grid ? float(api, panel) : dock(api, panel))}
          >
            <PanelsTopLeft />
          </button>
          {location?.type !== 'popout' && (
            <button title="Abrir en otra ventana" onClick={() => pop(api, panel)}>
              <SquareArrowOutUpRight />
            </button>
          )}
        </>
      )}
      {grid && (
        <button
          title={maximized ? 'Restaurar tamaño' : 'Maximizar panel'}
          onClick={() => maximize(panel)}
        >
          {maximized ? <Minimize2 /> : <Maximize2 />}
        </button>
      )}
    </div>
  )
}
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function Desk(props: Props) {
  const latest = useRef(props)
  latest.current = props
  const apiRef = useRef<DockviewApi | null>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState(false)
  const [locked, lock] = useState(() => read(props.storage + ':lock', false))
  const [named, saveNamed] = useState<Named[]>(() => read(props.storage + ':named', []))
  const [current, setCurrent] = useState('Modelo')
  const [revision, bump] = useState(0)
  const [warning, warn] = useState('')
  const busy = useRef(false)
  const working = useRef(props.active)
  const storage = props.storage
  const lockedRef = useRef(locked)
  lockedRef.current = locked
  function store(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      warn('No se pudo guardar la distribución en este navegador.')
    }
  }
  function snapshot(api: DockviewApi): Layout {
    return { layout: api.toJSON(), diagram: working.current }
  }
  function title(id: string) {
    return isDiagram(id)
      ? latest.current.diagrams.find((d) => d.id === diagramId(id))?.name || 'Diagrama'
      : id
  }
  function add(
    api: DockviewApi,
    id: string,
    direction?: 'left' | 'right' | 'below' | 'within',
    ref?: string,
    size?: number,
  ) {
    const reference = ref && api.getPanel(ref)
    return api.addPanel({
      id,
      component: 'content',
      title: title(id),
      ...(direction && reference ? { position: { referencePanel: reference, direction } } : {}),
      initialWidth: direction !== 'below' ? size : undefined,
      initialHeight: direction === 'below' ? size : undefined,
      minimumWidth: Math.min(innerWidth, 165),
      minimumHeight: 95,
    })
  }
  function indicate(panel?: IDockviewPanel) {
    if (!panel || busy.current) return
    if (isDiagram(panel.id)) {
      working.current = diagramId(panel.id)
      latest.current.activate(working.current)
      setCurrent('Modelo')
    } else if (!side.includes(panel.id)) setCurrent(panel.id)
  }
  function show(id: string, beside?: string) {
    const api = apiRef.current
    if (!api) return
    if (id === 'Modelo') id = canvasId(latest.current.active)
    if (api.hasMaximizedGroup()) api.exitMaximizedGroup()
    let panel = api.getPanel(id)
    if (!panel) {
      const center =
        api.getPanel(canvasId(latest.current.active)) ||
        api.panels.find((p) => !side.includes(p.id)) ||
        api.panels[0]
      const edge = side.includes(id) && innerWidth >= 760
      panel =
        beside && api.getPanel(beside)
          ? add(api, id, 'right', beside)
          : add(
              api,
              id,
              edge ? (id === 'Explorador' ? 'left' : 'right') : 'within',
              center?.id,
              edge ? 280 : undefined,
            )
    }
    const anchor = beside && api.getPanel(beside)
    if (anchor && anchor !== panel && anchor.group === panel.group)
      panel.api.moveTo({ group: anchor.group, position: 'right' })
    panel.api.setActive()
    if (panel.api.location.type === 'popout') panel.api.getWindow().focus()
    indicate(panel)
  }
  useImperativeHandle(props.controller, () => ({ show }))
  function split(panel: IDockviewPanel) {
    const api = apiRef.current!
    const next =
      latest.current.diagrams.find(
        (d) => canvasId(d.id) !== panel.id && api.getPanel(canvasId(d.id))?.group === panel.group,
      ) || latest.current.diagrams.find((d) => canvasId(d.id) !== panel.id)
    if (!next) {
      latest.current.add(panel.id)
      return
    }
    api.exitMaximizedGroup()
    const id = canvasId(next.id),
      other = api.getPanel(id)
    if (other) other.api.moveTo({ group: panel.group, position: 'right' })
    else add(api, id, 'right', panel.id)
  }
  function preset(api: DockviewApi, name: string) {
    busy.current = true
    api.clear()
    const id = canvasId(latest.current.active)
    const first =
      name === 'Arquitectura empresarial'
        ? 'Arquitectura'
        : name === 'Documentación'
          ? 'Reportes'
          : name === 'Gestión'
            ? 'Indicadores'
            : name === 'Análisis funcional' || name === 'Testing'
              ? 'Especificaciones'
              : id
    const main = add(api, first)
    const wide = innerWidth >= 1000
    if (name === 'Modelado' || name === 'Trazabilidad') {
      if (innerWidth >= 740)
        add(api, 'Explorador', 'left', first, Math.min(264, Math.round(innerWidth * 0.185)))
      if (wide)
        add(api, 'Propiedades', 'right', first, Math.min(315, Math.round(innerWidth * 0.21)))
      if (name === 'Modelado' && wide && innerHeight >= 690)
        add(api, 'Herramientas', 'below', 'Explorador', Math.round(innerHeight * 0.43))
      if (name === 'Trazabilidad') {
        add(api, 'Trazabilidad', 'below', first, Math.round(innerHeight * 0.37))
        add(api, 'Matriz', 'within', 'Trazabilidad')
        api.getPanel('Trazabilidad')?.api.setActive()
      }
    } else if (name === 'Análisis funcional') {
      add(api, 'Comentarios', wide ? 'right' : 'within', first, 305)
      add(api, 'Trazabilidad', 'below', first, Math.round(innerHeight * 0.35))
    } else if (name === 'Documentación')
      add(api, 'Plantillas', wide ? 'left' : 'within', first, Math.round(innerWidth * 0.34))
    else if (name === 'Testing') add(api, 'Matriz', 'below', first, Math.round(innerHeight * 0.36))
    else if (name === 'Gestión') add(api, 'Versiones', wide ? 'right' : 'within', first)
    main.api.setActive()
    busy.current = false
    indicate(main)
  }
  function sync(api: DockviewApi) {
    const valid = new Map(latest.current.diagrams.map((v) => [canvasId(v.id), v]))
    for (const panel of api.panels.slice()) {
      if (!isDiagram(panel.id)) continue
      const view = valid.get(panel.id)
      if (!view) panel.api.close()
      else if (panel.title !== view.name) panel.api.setTitle(view.name)
    }
    if (!valid.has(canvasId(working.current))) working.current = latest.current.active
  }
  function restore(api: DockviewApi, state: Layout) {
    busy.current = true
    try {
      api.fromJSON(state.layout)
      if (latest.current.diagrams.some((d) => d.id === state.diagram))
        working.current = state.diagram
      sync(api)
      if (!api.panels.length) {
        preset(api, 'Modelado')
        return
      }
      busy.current = false
      latest.current.activate(working.current)
      indicate(api.activePanel)
    } catch {
      preset(api, 'Modelado')
      warn('Se recuperó la distribución de modelado.')
    } finally {
      busy.current = false
    }
  }
  function ready(api: DockviewApi) {
    apiRef.current = api
    const saved = read<Layout | null>(storage, null)
    if (saved) restore(api, saved)
    else preset(api, 'Modelado')
    api.onDidActivePanelChange(({ panel }) => indicate(panel))
    api.onDidLayoutChange(() => {
      if (busy.current || apiRef.current !== api) return
      if (api.panels.length) store(storage, snapshot(api))
      bump((n) => n + 1)
    })
    bump((n) => n + 1)
  }
  useEffect(() => {
    const api = apiRef.current
    if (api) sync(api)
  }, [props.diagrams])
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!toolbar.current?.contains(e.target as Node)) setMenu(false)
    }
    function keys(e: KeyboardEvent) {
      const api = apiRef.current
      if (!api || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        setMenu(false)
        api.exitMaximizedGroup()
      }
      if (e.altKey && e.shiftKey) {
        if (e.code === 'KeyV') setMenu((v) => !v)
        else if (e.code === 'KeyM' && api.activePanel) maximize(api.activePanel)
        else if (e.code === 'KeyF' && api.activePanel && !lockedRef.current)
          float(api, api.activePanel)
        else if (e.code === 'KeyR') preset(api, 'Modelado')
        else return
        e.preventDefault()
      }
    }
    document.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  const api = apiRef.current
  return (
    <Context.Provider value={{ render: props.render, add: props.add, split, locked }}>
      <div className="dockbar" ref={toolbar}>
        <button className="windows" title="Ventanas (Alt+Shift+V)" onClick={() => setMenu(!menu)}>
          <LayoutDashboard />
          Ventanas
          <ChevronDown />
        </button>
        <button
          className="kit-shortcut"
          title="Caja de herramientas"
          onClick={() => {
            setMenu(false)
            show('Herramientas')
          }}
        >
          Herramientas
        </button>
        <div className="sections">
          {sections.map((s) => (
            <button
              key={s}
              className={current === s ? 'current' : ''}
              onClick={() => {
                setMenu(false)
                show(s)
              }}
            >
              {s}
            </button>
          ))}
        </div>
        {menu && api && (
          <div
            className="menu window-options"
            onClick={(e) => {
              if ((e.target as Element).closest('button')) setMenu(false)
            }}
          >
            <div>
              <h4>Paneles</h4>
              {[...side, ...sections.slice(1)].map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    const panel = api.getPanel(id)
                    if (panel) panel.api.close()
                    else show(id)
                  }}
                >
                  <Check style={{ opacity: api.getPanel(id) ? 1 : 0 }} />
                  {id}
                </button>
              ))}
              <h4>Diagramas</h4>
              {props.diagrams.map((v) => (
                <button key={v.id} onClick={() => show(canvasId(v.id))}>
                  <Check style={{ opacity: api.getPanel(canvasId(v.id)) ? 1 : 0 }} />
                  <span>{v.name}</span>
                </button>
              ))}
            </div>
            <div>
              <h4>Perspectivas</h4>
              {presets.map((name) => (
                <button key={name} onClick={() => preset(api, name)}>
                  {name}
                </button>
              ))}
              {named.map((n) => (
                <div className="named" key={n.name}>
                  <button onClick={() => restore(api, n.state)}>
                    <span>{n.name}</span>
                  </button>
                  <button
                    title="Eliminar distribución"
                    onClick={() => {
                      const next = named.filter((t) => t !== n)
                      store(storage + ':named', next)
                      saveNamed(next)
                    }}
                  >
                    <X />
                  </button>
                </div>
              ))}
              <hr />
              <button
                onClick={() => {
                  const name = prompt('Nombre de la distribución')?.trim()
                  if (!name) return
                  const next = [
                    ...named.filter((n) => n.name !== name),
                    { name, state: snapshot(api) },
                  ]
                  store(storage + ':named', next)
                  saveNamed(next)
                }}
              >
                Guardar distribución…
              </button>
              <button
                onClick={() => {
                  lock(!locked)
                  store(storage + ':lock', !locked)
                }}
              >
                {locked ? <Unlock /> : <Lock />}
                {locked ? 'Desbloquear' : 'Bloquear'} distribución
              </button>
              <button onClick={() => preset(api, 'Modelado')}>Restaurar distribución</button>
            </div>
          </div>
        )}
      </div>
      {warning && (
        <button className="danger" onClick={() => warn('')}>
          {warning} ×
        </button>
      )}
      <div className={'desk' + (locked ? ' frozen' : '')}>
        <DockviewReact
          theme={themeLight}
          components={components}
          onReady={(e) => ready(e.api)}
          rightHeaderActionsComponent={Header}
          dndEdges={false}
          dropPositionResolver={resolver}
          disableDnd={locked}
          locked={locked}
          floatingGroupBounds="boundedWithinViewport"
          getTabContextMenuItems={({ api, panel }) => [
            { label: 'Maximizar / restaurar', action: () => maximize(panel) },
            { label: 'Hacer flotante', disabled: locked, action: () => float(api, panel) },
            { label: 'Abrir en otra ventana', disabled: locked, action: () => pop(api, panel) },
            { label: 'Cerrar panel', action: () => panel.api.close() },
          ]}
        />
        {revision > 0 && api && !api.panels.length && (
          <button className="primary recover" onClick={() => preset(api, 'Modelado')}>
            Restaurar distribución
          </button>
        )}
      </div>
    </Context.Provider>
  )
}
