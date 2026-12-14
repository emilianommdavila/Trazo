import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { hierarchy, internal, move, parentOf, type Placement } from './hierarchy'
import './hierarchy.css'
import { produce } from 'immer'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Layers,
  Folder,
  ChevronDown,
  ChevronRight,
  Check,
  Undo2,
  Redo2,
  Download,
  Plus,
  Search,
  Workflow,
  Ellipsis,
  FolderPlus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  Upload,
  FilePlus2,
  Copy,
  PenLine,
  HardDrive,
  HelpCircle,
  MousePointer2,
  FolderOpen,
} from 'lucide-react'
import { Canvas, type Change, type Selection, type Tool } from './Canvas'
import {
  repository,
  empty,
  importProject,
  uid,
  colors,
  type Workspace,
  type Project,
  type Item,
} from './model'
import { MinusCircle as MinusIcon } from 'lucide-react'
import './style.css'
import { LiveProject, People, StartSharing, recent } from './Collaboration'
import type { Room } from './live'
import { mayChange, restricted, names } from './access'
import { schemaOf, createItem } from './model'
import { allowed, erase } from './graph'
import { Toolbox, Wizard, PaletteOptions, useKit, paletteKey, icon } from './Toolbox'
import { insert, pattern, type ConnectionSpec } from './modeling'
import { appearance } from './catalog'
import { Panel, Properties, type Section } from './Panel'
import { Desk, canvasId, type Controller } from './Desk'
import { History, Discussion } from './History'
import type { Diagram } from './model'
import './panel.css'
import { record } from './History'

function SymbolIcon({ item }: { item: Item }) {
  const Icon = icon(item)
  return <Icon color={colors[item.color][0]} fill={colors[item.color][1]} size={16} />
}
type Dialog = {
  title: string
  value?: string
  body?: ReactNode
  apply?: (value: string, form: FormData) => void
}
function Modal({ dialog, close }: { dialog: Dialog; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    ref.current?.querySelector<HTMLInputElement>('input[name=name]')?.select()
  }, [])
  return (
    <dialog ref={ref} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const value = String(new FormData(e.currentTarget).get('name') ?? '').trim()
          if (dialog.value !== undefined && !value) return
          close()
          dialog.apply?.(value, new FormData(e.currentTarget))
        }}
      >
        <h2>{dialog.title}</h2>
        {dialog.body}
        {dialog.value !== undefined && (
          <input required name="name" defaultValue={dialog.value} autoFocus placeholder="Nombre" />
        )}
        <footer>
          <button type="button" onClick={close}>
            {dialog.apply ? 'Cancelar' : 'Cerrar'}
          </button>
          {dialog.apply && (
            <button className="primary">
              {dialog.value !== undefined ? 'Guardar' : 'Eliminar'}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  )
}
const none: Selection = { nodes: [] }
function App({
  initial,
  room,
  invite = false,
}: {
  initial: Workspace
  room?: Room
  invite?: boolean
}) {
  const [workspace, setWorkspace] = useState(initial)
  const p = room ? initial.projects[0] : workspace.projects.find((x) => x.id === workspace.active)!
  const [active, setActive] = useState(p.diagrams[0].id)
  const desk = useRef<Controller | null>(null)
  const storage = `trazo-layout-v1:${room?.id || p.id}:${authorKey(room)}`
  const [focus, center] = useState<{ id: string; view: string }>()
  const [tool, setTool] = useState<Tool>('move')
  function setSection(section: Section) {
    desk.current?.show(section)
  }
  const d = p.diagrams.find((x) => x.id === active) || p.diagrams[0]
  const h = hierarchy(p)
  const [context, setContext] = useState<{
    id: string
    x: number
    y: number
    doc: Document
    view: string
  }>()
  const [navigation, navigate] = useState({ ids: [d.id], at: 0 })
  useEffect(() => {
    navigate((prev) =>
      prev.ids[prev.at] === d.id
        ? prev
        : { ids: [...prev.ids.slice(0, prev.at + 1), d.id], at: prev.at + 1 },
    )
  }, [d.id])
  useEffect(() => {
    if (!context) return
    function outside(e: Event) {
      if (!(e.target as Element).closest('.node-menu')) setContext(undefined)
    }
    context.doc.addEventListener('pointerdown', outside)
    return () => context.doc.removeEventListener('pointerdown', outside)
  }, [context])
  function travel(step: number) {
    let at = navigation.at + step
    while (navigation.ids[at] && !p.diagrams.some((v) => v.id === navigation.ids[at])) at += step
    if (navigation.ids[at]) {
      navigate({ ...navigation, at })
      open(navigation.ids[at])
    }
  }
  function reveal(id: string) {
    const path = h.path(id).map((n) => n.id)
    collapse((c) => c.filter((k) => !path.includes(k)))
    setQuery('')
  }
  function locate(id: string) {
    reveal(id)
    desk.current?.show('Explorador')
    requestAnimationFrame(() =>
      Array.from(explorer.current?.querySelectorAll<HTMLElement>('[data-entry]') || [])
        .find((row) => row.dataset.entry === id)
        ?.scrollIntoView({ block: 'nearest' }),
    )
  }
  function contextFor(e: React.MouseEvent, id: string, view = d.id) {
    e.preventDefault()
    e.stopPropagation()
    const doc = (e.target as Element).ownerDocument
    setMenu('')
    select({ nodes: [id] })
    setContext({ id, x: e.clientX, y: e.clientY, doc, view })
  }
  const [collapsed, collapse] = useState<string[]>([])
  const dragging = useRef('')
  const [hint, mark] = useState<{ id: string; placement: Placement | 'invalid' }>()
  useEffect(() => {
    if (hint?.placement === 'inside' && collapsed.includes(hint.id)) {
      const timer = window.setTimeout(() => collapse((c) => c.filter((id) => id !== hint.id)), 650)
      return () => window.clearTimeout(timer)
    }
  }, [hint, collapsed])
  function startDrag(e: React.DragEvent, id: string, type: string) {
    dragging.current = id
    e.dataTransfer.setData(type, id)
    e.dataTransfer.effectAllowed = 'copyMove'
    setMenu('')
  }
  function finishDrag() {
    dragging.current = ''
    mark(undefined)
  }
  function dropZone(id: string) {
    function destination(e: React.DragEvent) {
      const rect = e.currentTarget.getBoundingClientRect()
      const y = (e.clientY - rect.top) / rect.height
      const placement: Placement = !id
        ? 'inside'
        : y < 0.28
          ? 'before'
          : y > 0.72
            ? 'after'
            : 'inside'
      const parent = placement === 'inside' ? id : parentOf(h.index.get(id)!)
      const valid = id !== dragging.current && h.canMove(dragging.current, parent)
      return { placement, parent, valid }
    }
    return {
      'data-drop': hint?.id === id ? hint.placement : undefined,
      onDragOver: (e: React.DragEvent) => {
        if (!dragging.current) return
        e.preventDefault()
        const { placement, valid } = destination(e)
        e.dataTransfer.dropEffect = valid ? 'move' : 'none'
        const next = valid ? placement : 'invalid'
        if (hint?.id !== id || hint.placement !== next) mark({ id, placement: next })
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          mark((prev) => (prev?.id === id ? undefined : prev))
      },
      onDrop: (e: React.DragEvent) => {
        const source = dragging.current
        if (!source) return
        e.preventDefault()
        const { placement, valid, parent } = destination(e)
        finishDrag()
        if (!valid) return
        edit((a) => {
          move(a, source, id, placement)
        })
        reveal(parent)
      },
    }
  }
  const kit = useKit(storage)
  function chooseTool(id: string) {
    setTool(id)
    if (id !== 'move' && id !== 'hand') {
      kit.remember(id)
      if (!document.querySelector('article .canvas')) desk.current?.show('Modelo')
    }
  }
  const [selection, select] = useState<Selection>(
    room ? none : { nodes: d.places.slice(2, 3).map((n) => n.id) },
  )
  const item =
    selection.nodes.length === 1 ? p.items.find((i) => i.id === selection.nodes[0]) : undefined
  const edge = p.relations.find((e) => e.id === selection.edge)
  const [query, setQuery] = useState('')
  const explorer = useRef<HTMLElement>(null)
  useEffect(() => {
    if (item)
      explorer.current?.querySelector('.element.highlight')?.scrollIntoView({ block: 'nearest' })
  }, [item?.id])
  const [menu, setMenu] = useState('')
  const [dialog, ask] = useState<Dialog>()
  const [status, setStatus] = useState('Guardando…')
  const input = useRef<HTMLInputElement>(null)
  const past = useRef<Project[]>([]),
    future = useRef<Project[]>([])
  const group = useRef('')
  const eventGroup = useRef('')
  const author = room?.provider.awareness.getLocalState()?.user.name || 'Usuario local'
  useEffect(() => {
    if (room) return
    let current = true
    setStatus('Guardando…')
    repository.save(workspace).then(
      () => {
        if (current) setStatus('Guardado local')
      },
      () => {
        if (current) setStatus('Error al guardar')
      },
    )
    return () => {
      current = false
    }
  }, [workspace])
  function replace(project: Project) {
    setWorkspace({
      ...workspace,
      projects: workspace.projects.map((a) => (a.id === p.id ? project : a)),
    })
  }
  function edit(fn: (project: Project) => void, key = '') {
    const merge = !!key && key === group.current
    if (!merge) eventGroup.current = uid()
    const changed = produce(p, (draft) => {
      fn(draft)
    })
    if (room?.policy && !mayChange(room.policy, p, changed)) {
      alert('Tu rol no permite este cambio. Consultá al administrador del espacio.')
      return
    }
    const next = restricted(room?.policy) ? changed : record(p, changed, author, eventGroup.current)
    if (room) {
      room.apply(p, next, merge)
      group.current = key
      return
    }
    if (!key || key !== group.current) past.current = [...past.current.slice(-59), p]
    group.current = key
    future.current = []
    replace(next)
  }
  const changeFor =
    (diagram: Diagram): Change =>
    (fn, key) =>
      edit((project) => {
        const view = project.diagrams.find((a) => a.id === diagram.id)!
        fn(view)
      }, key)
  const change = changeFor(d)
  function history(back: boolean) {
    if (restricted(room?.policy)) return
    if (room) {
      if (back) room.undo.undo()
      else room.undo.redo()
      group.current = ''
      select(none)
      return
    }
    const from = back ? past : future,
      to = back ? future : past
    const prev = from.current.pop()
    if (!prev) return
    group.current = ''
    to.current.push(p)
    replace(prev)
    select(none)
  }
  function switchTo(project: Project, projects = workspace.projects) {
    navigate({ ids: [project.diagrams[0].id], at: 0 })
    setContext(undefined)
    setWorkspace({ projects, active: project.id })
    setTool('move')
    center(undefined)
    setActive(project.diagrams[0].id)
    select(none)
    setQuery('')
    collapse([])
    past.current = []
    future.current = []
    group.current = ''
  }
  function insertProject(project: Project) {
    switchTo(project, [...workspace.projects, project])
  }
  function open(id: string, selected?: string, beside?: string) {
    if (h.index.has(id)) reveal(id)
    desk.current?.show(canvasId(id), beside)
    setActive(id)
    select(selected ? { nodes: [selected] } : none)
  }
  function addDiagram(parent = '', beside?: string) {
    const owner = p.items.find((i) => i.id === parent)
    const suggested =
      owner?.template === 'system'
        ? 'c4container'
        : owner?.template === 'container'
          ? 'c4component'
          : owner?.template === 'component' && d.palette === 'c4component'
            ? 'c4code'
            : undefined
    ask({
      title: 'Nuevo diagrama',
      body: <Wizard recent={kit.prefs.diagrams} suggested={suggested} />,
      value: `Diagrama ${p.diagrams.length + 1}`,
      apply: (name: string, form: FormData) => {
        const palette = String(form.get('palette'))
        kit.remember(palette, 'diagrams')
        const id = uid()
        edit((a) => {
          a.diagrams.push({ id, parent, name, palette, places: [], links: [] })
          const owner = a.items.find((i) => i.id === parent)
          if (owner && !owner.detail) owner.detail = id
        })
        open(id, undefined, beside)
        setTool('move')
        reveal(parent)
        setQuery('')
      },
    })
  }
  function addFolder(parent = '') {
    ask({
      title: 'Nuevo paquete',
      value: 'Nuevo paquete',
      apply: (name) => {
        edit((a) => a.folders.push({ id: uid(), parent, name }))
        collapse(collapsed.filter((c) => c !== parent))
        setQuery('')
      },
    })
  }
  function addInPackage(parent: string) {
    ask({
      title: 'Nuevo elemento',
      value: 'Nuevo elemento',
      body: (
        <label>
          Tipo de elemento
          <select name="template" defaultValue="entity">
            {p.schemas
              .filter((s) => s.id !== 'image')
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </label>
      ),
      apply: (name: string, form: FormData) => {
        const id = uid()
        edit((a) => {
          createItem(
            a,
            a.schemas.find((s) => s.id === form.get('template'))!,
            parent,
            name,
            id,
          )
        })
        collapse(collapsed.filter((c) => c !== parent))
        setQuery('')
        select({ nodes: [id] })
        desk.current?.show('Propiedades')
      },
    })
  }
  function rename(id: string, name: string) {
    ask({
      title: 'Cambiar nombre',
      value: name,
      apply: (value) =>
        edit((a) => {
          const target = [a, ...a.folders, ...a.diagrams, ...a.items].find((o) => o.id === id)
          if (target) target.name = value
        }),
    })
  }
  function add(
    view: Diagram,
    kind: string,
    point: { x: number; y: number },
    existing?: string,
    connection?: ConnectionSpec,
    image?: string,
  ) {
    if (view.id !== d.id) desk.current?.show(canvasId(view.id))
    setActive(view.id)
    let result: Selection = none
    try {
      edit((a) => {
        const target = a.diagrams.find((v) => v.id === view.id)!
        result = kind.startsWith('pattern:')
          ? pattern(a, target, kind.slice(8), point)
          : insert(a, target, kind, point, existing, connection, image)
      })
    } catch (e) {
      alert((e as Error).message)
      return
    }
    if (!existing) {
      kit.remember(kind)
      reveal(view.parent)
    }
    select(result)
  }
  function remove(global = false) {
    const ids = selection.nodes
    if (global && ids.some((id) => h.children.has(id))) {
      alert('Mové o eliminá el contenido del elemento primero.')
      return
    }
    edit((a) => {
      if (global) {
        a.items = a.items.filter((i) => !ids.includes(i.id))
        a.relations = a.relations.filter((r) => !ids.includes(r.source) && !ids.includes(r.target))
      }
      for (const view of a.diagrams) {
        if (!global && d.id !== view.id) continue
        view.places = view.places.filter((n) => !ids.includes(n.id))
        view.links = view.links.filter(
          (l) => l.id !== selection.edge && !ids.includes(l.source) && !ids.includes(l.target),
        )
      }
    })
    select(none)
  }
  function update(patch: Partial<Item>, key = '') {
    if (item)
      edit(
        (a) =>
          Object.assign(
            a.items.find((i) => i.id === item.id)!,
            patch,
          ),
        key && item.id + key,
      )
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = p.name + '.trazo.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (dialog) return
      const cmd = e.ctrlKey || e.metaKey
      if (e.key === 'Escape') {
        setContext(undefined)
        setMenu('')
        select(none)
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault()
        const host = h.up(d)
        if (host) open(host.id)
      }
      if (cmd && ['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        history(!e.shiftKey && e.key.toLowerCase() === 'z')
      }
      if (
        e.key === 'Delete' &&
        (edge || selection.nodes.some((id) => d.places.some((n) => n.id === id)))
      )
        remove()
      if (e.key === 'F2') {
        e.preventDefault()
        rename(item?.id || d.id, item?.name || d.name)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  function toggle(id: string) {
    collapse(collapsed.includes(id) ? collapsed.filter((c) => c !== id) : [...collapsed, id])
  }
  const needle = query.trim().toLowerCase()
  const match = (o: { name: string; code?: string }) =>
    `${o.code || ''} ${o.name}`.toLowerCase().includes(needle)
  function actions(o: Project['folders'][number], folder: boolean) {
    const blocked = h.children.has(o.id) || (!folder && p.diagrams.length === 1)
    return (
      <div className="actions">
        <button title="Opciones" onClick={() => setMenu(menu === o.id ? '' : o.id)}>
          <Ellipsis />
        </button>
        {menu === o.id && (
          <div className="menu">
            <button onClick={() => addDiagram(o.id)}>
              <FilePlus2 />
              Nuevo diagrama
            </button>
            <button onClick={() => addInPackage(o.id)}>
              <Plus />
              Nuevo elemento
            </button>
            <button onClick={() => addFolder(o.id)}>
              <FolderPlus />
              Nuevo paquete
            </button>
            <button onClick={() => rename(o.id, o.name)}>
              <PenLine />
              Renombrar
            </button>
            <button
              disabled={blocked}
              title={blocked ? 'Conservá un diagrama y vaciá los paquetes antes de borrarlos' : ''}
              onClick={() =>
                ask({
                  title: `¿Eliminar ${o.name}?`,
                  apply: () => {
                    edit((a) => {
                      a.diagrams = a.diagrams.filter((v) => v.id !== o.id)
                      a.folders = a.folders.filter((v) => v.id !== o.id)
                      for (const i of a.items) if (i.detail === o.id) i.detail = ''
                    })
                    if (d.id === o.id) open(p.diagrams.find((v) => v.id !== o.id)!.id)
                  },
                })
              }
            >
              <Trash2 />
              Eliminar
            </button>
          </div>
        )}
      </div>
    )
  }
  function branch(id: string) {
    const closed = !needle && collapsed.includes(id)
    return h.children.has(id) ? (
      <button
        className="tree-toggle"
        title={closed ? 'Desplegar' : 'Plegar'}
        onClick={() => toggle(id)}
      >
        {closed ? <ChevronRight /> : <ChevronDown />}
      </button>
    ) : null
  }
  function tree(parent: string, level = 0): ReactNode {
    if (!h.children.has(parent)) return null
    return (
      <>
        {h.children.get(parent)!.map((o) => {
          if ('parent' in o && !('places' in o)) {
            const closed = !needle && collapsed.includes(o.id)
            return (
              <div key={o.id}>
                <div
                  data-entry={o.id}
                  className="row folder"
                  style={{ paddingLeft: 6 + level * 15 }}
                  {...dropZone(o.id)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setMenu(o.id)
                  }}
                >
                  <button
                    draggable
                    onDragStart={(e) => startDrag(e, o.id, 'folder')}
                    onClick={() => toggle(o.id)}
                  >
                    {closed ? <ChevronRight /> : <ChevronDown />}
                    {closed ? <Folder /> : <FolderOpen />}
                    <span>{o.name}</span>
                  </button>
                  {actions(o, true)}
                </div>
                {!closed && tree(o.id, level + 1)}
              </div>
            )
          }
          if (!match(o) && !h.children.has(o.id)) return null
          if ('places' in o)
            return (
              <div key={o.id}>
                <div
                  data-entry={o.id}
                  {...dropZone(o.id)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setMenu(o.id)
                  }}
                  className={'row ' + (o.id === d.id ? 'current' : '')}
                  style={{ paddingLeft: (h.children.has(o.id) ? 6 : 26) + level * 15 }}
                >
                  {branch(o.id)}
                  <button
                    draggable
                    onDragStart={(e) => startDrag(e, o.id, 'diagram')}
                    onClick={() => open(o.id)}
                    onDoubleClick={() => rename(o.id, o.name)}
                  >
                    <Workflow />
                    <span>{o.name}</span>
                  </button>
                  {actions(o, false)}
                </div>
                {(needle || !collapsed.includes(o.id)) && tree(o.id, level + 1)}
              </div>
            )
          const i = o
          return (
            <div key={i.id}>
              <div
                data-entry={i.id}
                {...dropZone(i.id)}
                onContextMenu={(e) => contextFor(e, i.id)}
                className={'row element ' + (item === i ? 'highlight' : '')}
                style={{ paddingLeft: (h.children.has(i.id) ? 6 : 26) + level * 15 }}
              >
                {branch(i.id)}
                <button
                  title={`${i.code} · ${schemaOf(p, i).name} · Arrastrá al lienzo para reutilizar`}
                  draggable
                  onDragStart={(e) => startDrag(e, i.id, 'item')}
                  onDoubleClick={() => rename(i.id, i.name)}
                  onClick={() => {
                    select({ nodes: [i.id] })
                    if (!d.places.some((n) => n.id === i.id)) desk.current?.show('Propiedades')
                    else {
                      open(d.id, i.id)
                      center({ view: d.id, id: i.id })
                    }
                  }}
                >
                  <SymbolIcon item={i} />
                  <span>{i.name || 'Sin nombre'}</span>
                </button>
                <div className="actions">
                  <button title="Opciones del elemento" onClick={(e) => contextFor(e, i.id)}>
                    <Ellipsis />
                  </button>
                </div>
              </div>
              {(needle || !collapsed.includes(i.id)) && tree(i.id, level + 1)}
            </div>
          )
        })}
      </>
    )
  }
  const used = item ? p.diagrams.filter((view) => view.places.some((n) => n.id === item.id)) : []
  function itemMenu() {
    if (!context) return null
    const { id, x, y, doc, view } = context
    const n = p.items.find((i) => i.id === id)
    if (!n) return null
    const child = internal(p, n)
    const place = p.diagrams.find((v) => v.id === view)?.places.find((a) => a.id === id)
    const height = Math.min(510, doc.documentElement.clientHeight - 20)
    function convert(subprocess: boolean) {
      edit((a) => {
        const target = a.items.find((i) => i.id === id)!
        target.composite = true
        target.subprocess = subprocess
      })
    }
    return createPortal(
      <div
        className="menu node-menu"
        style={{
          left: Math.max(6, Math.min(x, doc.documentElement.clientWidth - 263)),
          top: Math.max(6, Math.min(y, doc.documentElement.clientHeight - height - 10)),
          maxHeight: height,
        }}
        onClick={() => setContext(undefined)}
      >
        <h4>{n.name}</h4>
        <button onClick={() => rename(id, n.name)}>Cambiar nombre · F2</button>
        {child && (
          <>
            <button onClick={() => open(child.id)}>Abrir diagrama interno</button>
            <button onClick={() => open(child.id, undefined, canvasId(view))}>Abrir al lado</button>
            {place && (
              <button
                onClick={() =>
                  edit((a) => {
                    const target = a.diagrams
                      .find((v) => v.id === view)!
                      .places.find((a) => a.id === id)!
                    target.expanded = !target.expanded
                  })
                }
              >
                {place.expanded ? 'Contraer' : 'Expandir'} contenido
              </button>
            )}
          </>
        )}
        <hr />
        <button onClick={() => addDiagram(id)}>Nuevo diagrama interno</button>
        <button onClick={() => addInPackage(id)}>Nuevo elemento hijo</button>
        <button onClick={() => addFolder(id)}>Nuevo paquete</button>
        <button
          onClick={() =>
            ask({
              title: 'Vincular diagrama existente',
              body: (
                <select
                  aria-label="Diagrama a vincular"
                  defaultValue={child?.id || ''}
                  onChange={(e) => {
                    const value = e.target.value
                    edit((a) => {
                      a.items.find((i) => i.id === id)!.detail = value
                    })
                    ask(undefined)
                  }}
                >
                  <option value="">Automático</option>
                  {p.diagrams
                    .filter((v) => !v.places.some((a) => a.id === id))
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                </select>
              ),
            })
          }
        >
          Vincular diagrama existente
        </button>
        <hr />
        <button onClick={() => convert(false)}>Convertir en elemento compuesto</button>
        <button onClick={() => convert(true)}>Convertir en subproceso</button>
        {n.folder && (
          <button
            onClick={() => {
              locate(n.folder!)
              if (p.items.some((i) => i.id === n.folder)) select({ nodes: [n.folder!] })
            }}
          >
            Ir al contenedor padre
          </button>
        )}
        <button onClick={() => locate(id)}>Localizar en el explorador</button>
        <button onClick={() => desk.current?.show('Propiedades')}>Propiedades</button>
      </div>,
      doc.body,
    )
  }
  function breadcrumbs(view: Diagram) {
    const up = h.up(view)
    return (
      <div className="crumbs">
        <button title="Atrás" disabled={!navigation.at} onClick={() => travel(-1)}>
          ←
        </button>
        <button
          title="Adelante"
          disabled={navigation.at === navigation.ids.length - 1}
          onClick={() => travel(1)}
        >
          →
        </button>
        <button title="Subir (Alt+↑)" disabled={!up} onClick={() => up && open(up.id)}>
          ↑
        </button>
        {h.path(view.parent).map((n) => (
          <button
            key={n.id}
            onClick={() => {
              if ('places' in n) open(n.id)
              else if ('kind' in n) {
                const host = p.diagrams.find((v) => v.places.some((a) => a.id === n.id))
                if (host) open(host.id, n.id)
                else {
                  select({ nodes: [n.id] })
                  locate(n.id)
                }
              } else locate(n.id)
            }}
          >
            {n.name} ›
          </button>
        ))}
        <span>{view.name}</span>
      </div>
    )
  }
  const links = item ? p.relations.filter((l) => l.source === item.id || l.target === item.id) : []
  const relationById = new Map(p.relations.map((r) => [r.id, r]))
  function projected(view: Diagram) {
    return {
      ...view,
      links: view.links.map((l) => {
        const rel = relationById.get(l.id)!
        return {
          ...l,
          semantic: rel.type,
          label: [
            appearance(rel.type).caption,
            rel.label ||
              (!/^rule\d+$/.test(rel.type) ? p.rules.find((r) => r.id === rel.type)?.name : ''),
          ]
            .filter(Boolean)
            .join(' '),
        }
      }),
    }
  }
  const label = (id: string) => p.items.find((i) => i.id === id)?.name
  return (
    <main
      onBlur={() => {
        group.current = ''
      }}
      onClick={(e) => {
        if (!(e.target as Element).closest('.project, .actions>button')) setMenu('')
      }}
    >
      <header>
        <div className="brand">
          <b>
            <Layers size={23} />
          </b>
          Trazo
        </div>
        <i />
        <div className="relative">
          <button
            className="project"
            onClick={() => setMenu(menu === 'projects' ? '' : 'projects')}
          >
            <Folder />
            <span>{p.name}</span>
            <ChevronDown />
          </button>
          {menu === 'projects' && room && (
            <div className="menu projects">
              <button onClick={() => rename(p.id, p.name)}>
                <PenLine />
                Renombrar proyecto
              </button>
              <button onClick={() => location.assign('/')}>
                <Folder />
                {room.account ? 'Mis proyectos' : 'Mis proyectos locales'}
              </button>
            </div>
          )}
          {menu === 'projects' && !room && (
            <div className="menu projects">
              <h4>Mis proyectos</h4>
              {workspace.projects.map((a) => (
                <button key={a.id} onClick={() => switchTo(a)}>
                  <Folder />
                  <span>{a.name}</span>
                  {p.id === a.id && <Check />}
                </button>
              ))}
              {recent().length > 0 && (
                <>
                  <h4>Salas recientes</h4>
                  {recent().map(([id, name]) => (
                    <button key={id} onClick={() => location.assign(`/?enter=1#room=${id}`)}>
                      <Workflow />
                      <span>{name}</span>
                    </button>
                  ))}
                </>
              )}
              <hr />
              <button
                onClick={() =>
                  ask({
                    title: 'Nuevo proyecto',
                    value: '',
                    apply: (name) => insertProject(empty(name)),
                  })
                }
              >
                <Plus />
                Nuevo proyecto
              </button>
              <button onClick={() => input.current?.click()}>
                <Upload />
                Importar JSON
              </button>
              <button onClick={() => rename(p.id, p.name)}>
                <PenLine />
                Renombrar proyecto
              </button>
              <button
                onClick={() =>
                  insertProject({ ...structuredClone(p), name: p.name + ' (copia)', id: uid() })
                }
              >
                <Copy />
                Duplicar proyecto
              </button>
              <button
                disabled={workspace.projects.length === 1}
                onClick={() =>
                  ask({
                    title: `¿Eliminar el proyecto ${p.name}?`,
                    body: 'Esta acción no se puede deshacer.',
                    apply: () => {
                      const rest = workspace.projects.filter((a) => a.id !== p.id)
                      switchTo(rest[0], rest)
                    },
                  })
                }
              >
                <Trash2 />
                Eliminar proyecto
              </button>
            </div>
          )}
        </div>
        <input
          hidden
          ref={input}
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              try {
                insertProject(importProject(await file.text()))
              } catch {
                ask({
                  title: 'Archivo inválido',
                  body: 'Seleccioná un proyecto JSON exportado desde Trazo.',
                })
              }
          }}
        />
        {!room && (
          <span className={'status ' + (status.startsWith('Error') ? 'danger' : '')}>
            <HardDrive size={15} />
            {status}
          </span>
        )}
        <div className="spacer" />
        <button
          title="Deshacer (Ctrl+Z)"
          disabled={room ? restricted(room.policy) || !room.undo.canUndo() : !past.current.length}
          onClick={() => history(true)}
        >
          <Undo2 />
        </button>
        <button
          title="Rehacer (Ctrl+Y)"
          disabled={room ? restricted(room.policy) || !room.undo.canRedo() : !future.current.length}
          onClick={() => history(false)}
        >
          <Redo2 />
        </button>
        <i />
        <button className="export" title="Exportar proyecto JSON" onClick={download}>
          <Download /> <span>Exportar</span>
        </button>
        {room?.policy && (
          <small>
            {names[room.policy.role]}
            {Object.keys(room.policy.folders).length ? ' · Por paquete' : ''}
          </small>
        )}
        {room ? <People room={room} project={p} invite={invite} /> : <StartSharing project={p} />}
      </header>
      <Desk
        key={storage}
        storage={storage}
        controller={desk}
        diagrams={p.diagrams}
        active={d.id}
        add={(beside) => addDiagram(d.parent, beside)}
        activate={(id) => {
          if (id !== d.id) {
            setActive(id)
            select(none)
          }
        }}
        render={(panel) => {
          if (panel.startsWith('diagram:')) {
            const view = p.diagrams.find((v) => canvasId(v.id) === panel)
            if (!view) return null
            return (
              <ReactFlowProvider key={view.id}>
                <article
                  onPointerDownCapture={() => {
                    if (view !== d) {
                      setActive(view.id)
                      select(none)
                    }
                  }}
                >
                  {breadcrumbs(view)}
                  <Canvas
                    rename={rename}
                    context={(e, id) => contextFor(e, id, view.id)}
                    enter={(id) => open(id)}
                    createInner={(id) => addDiagram(id)}
                    room={room}
                    diagram={projected(view)}
                    items={p.items}
                    active={view === d}
                    viewportKey={storage + ':' + panel}
                    focus={focus}
                    tool={tool}
                    setTool={chooseTool}
                    project={p}
                    bar={kit.prefs.bar}
                    toolbox={() => desk.current?.show('Herramientas')}
                    selection={view === d ? selection : none}
                    select={(s) => {
                      setActive(view.id)
                      select(s)
                    }}
                    change={changeFor(view)}
                    add={(kind, point, id, connection, image) =>
                      add(view, kind, point, id, connection, image)
                    }
                  />
                </article>
              </ReactFlowProvider>
            )
          }
          if (panel === 'Historial')
            return (
              <div className="auxiliary">
                <History p={p} i={item} />
              </div>
            )
          if (panel === 'Comentarios')
            return (
              <div className="auxiliary">
                {item ? (
                  <>
                    <h3>{item.name}</h3>
                    <Discussion key={item.id} p={p} i={item} author={author} edit={edit} />
                  </>
                ) : (
                  <p>Seleccioná un elemento para comentar.</p>
                )}
              </div>
            )
          if (panel === 'Herramientas')
            return (
              <Toolbox
                p={p}
                d={d}
                kit={kit}
                tool={tool}
                choose={chooseTool}
                edit={edit}
                settings={() => setSection('Plantillas')}
              />
            )
          if (panel !== 'Explorador' && panel !== 'Propiedades')
            return (
              <Panel
                author={author}
                insert={room ? undefined : insertProject}
                key={p.id}
                section={panel as Section}
                project={p}
                diagram={d}
                selected={item}
                edit={edit}
                choose={(id) => select({ nodes: [id] })}
                go={setSection}
                open={(id, element) => {
                  open(id, element)
                }}
              />
            )
          if (panel === 'Explorador')
            return (
              <aside className="explorer" ref={explorer} onDragEnd={finishDrag}>
                <div className="heading" {...dropZone('')}>
                  Proyecto
                  <div className="spacer" />
                  <button title="Nuevo paquete" onClick={() => addFolder()}>
                    <FolderPlus />
                  </button>
                  <button title="Nuevo diagrama" onClick={() => addDiagram(d.parent)}>
                    <Plus />
                  </button>
                </div>
                <label className="search">
                  <Search size={16} />
                  <input
                    placeholder="Buscar en el proyecto"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <section>{tree('')}</section>
                <div className="spacer" />
                <button
                  className="help"
                  onClick={() =>
                    ask({
                      title: 'Cómo usar Trazo',
                      body: (
                        <>
                          <p>
                            Elegí una forma de la barra inferior y hacé clic en el lienzo. Para
                            conectar formas, arrastrá desde uno de los puntos de su borde hasta otro
                            elemento.
                          </p>
                          <p>
                            Arrastrá un elemento del explorador a otro diagrama para reutilizarlo.
                            El nombre, la descripción y el color se comparten.
                          </p>
                          <p>
                            Espacio + arrastrar: mover lienzo. Rueda: zoom. F2: renombrar. Supr:
                            quitar del diagrama. Ctrl+Z / Ctrl+Y: deshacer y rehacer.
                          </p>
                          <p>
                            Compartir crea una sala independiente. Las salas se guardan en el
                            servidor y los proyectos locales en este navegador. Exportá un JSON como
                            copia de seguridad.
                          </p>
                        </>
                      ),
                    })
                  }
                >
                  <HelpCircle />
                  Ayuda y atajos
                </button>
              </aside>
            )
          return (
            <aside className="inspector">
              {item ? (
                <div key={item.id}>
                  <section>
                    <div className="kind">
                      <SymbolIcon item={item} />
                      {schemaOf(p, item).name} <small>{item.code}</small>
                    </div>
                    <label>
                      Nombre
                      <input
                        value={item.name}
                        onChange={(e) => update({ name: e.target.value }, 'name')}
                      />
                    </label>
                    <label>
                      Descripción
                      <textarea
                        placeholder="Agregar descripción…"
                        value={item.description}
                        onChange={(e) => update({ description: e.target.value }, 'description')}
                      />
                    </label>
                    <label>Color</label>
                    <div className="colors">
                      {colors.map(([color], index) => (
                        <button
                          key={color}
                          style={{ background: color, outlineColor: color }}
                          title={['Violeta', 'Azul', 'Verde', 'Ámbar', 'Rojo', 'Gris'][index]}
                          className={item.color === index ? 'picked' : ''}
                          onClick={() => update({ color: index })}
                        >
                          {item.color === index && <Check />}
                        </button>
                      ))}
                    </div>
                  </section>
                  <section>
                    <button className="purple" onClick={() => setSection('Trazabilidad')}>
                      <Workflow />
                      Ver trazabilidad
                    </button>
                    <Properties p={p} i={item} update={update} />
                    <button onClick={() => addDiagram(item.id)}>Nuevo diagrama interno</button>
                    <button onClick={() => addInPackage(item.id)}>Nuevo elemento hijo</button>
                    {internal(p, item) && (
                      <button className="purple" onClick={() => open(internal(p, item)!.id)}>
                        Abrir diagrama interno
                      </button>
                    )}
                  </section>
                  <section>
                    <h3>
                      Relaciones <small>{links.length}</small>
                    </h3>
                    {links.map((l) => (
                      <button
                        className="related"
                        key={l.id}
                        title={p.rules.find((r) => r.id === l.type)?.name}
                        onClick={() => select({ nodes: [], edge: l.id })}
                      >
                        {l.source === item.id ? <ArrowRight /> : <ArrowLeft />}
                        <span>{label(l.source === item.id ? l.target : l.source)}</span>
                      </button>
                    ))}
                    {!links.length && <p>Arrastrá desde un punto del borde para conectar.</p>}
                  </section>
                  <section>
                    <h3>
                      Usado en <small>{used.length}</small>
                    </h3>
                    {used.map((v) => (
                      <button
                        className={'related ' + (v.id === d.id ? 'purple' : '')}
                        key={v.id}
                        onClick={() => open(v.id, item.id)}
                      >
                        <Workflow />
                        <span>{v.name}</span>
                      </button>
                    ))}
                  </section>
                  <section>
                    {used.includes(d) && (
                      <button onClick={() => remove()}>
                        <MinusIcon />
                        Quitar del diagrama
                      </button>
                    )}
                    <button
                      className="danger"
                      onClick={() =>
                        ask({
                          title: `¿Eliminar ${item.name} del proyecto?`,
                          body: 'Se quitará de todos los diagramas junto con sus conexiones.',
                          apply: () => remove(true),
                        })
                      }
                    >
                      <Trash2 />
                      Eliminar del proyecto
                    </button>
                  </section>
                </div>
              ) : edge ? (
                <section>
                  <h3>Conexión</h3>
                  <p>
                    {label(edge.source)} → {label(edge.target)}
                  </p>
                  <label>
                    Etiqueta
                    <input
                      value={edge.label}
                      onChange={(e) =>
                        edit((a) => {
                          a.relations.find((r) => r.id === edge.id)!.label = e.target.value
                        }, edge.id)
                      }
                    />
                  </label>
                  <label>
                    Tipo
                    <select
                      value={edge.type}
                      onChange={(e) =>
                        edit((a) => {
                          a.relations.find((r) => r.id === edge.id)!.type = e.target.value
                        })
                      }
                    >
                      {p.rules
                        .filter(
                          (r) =>
                            r.id === edge.type ||
                            allowed(
                              r,
                              p.items.find((i) => i.id === edge.source)!,
                              p.items.find((i) => i.id === edge.target)!,
                              p,
                            ),
                        )
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {d.links.some((l) => l.id === edge.id) && (
                    <button onClick={() => remove()}>Quitar del diagrama</button>
                  )}
                  <button
                    className="danger"
                    onClick={() =>
                      ask({
                        title: '¿Eliminar relación del modelo?',
                        body: 'Se quitará de todos los diagramas.',
                        apply: () => {
                          edit((a) => erase(a, edge.id))
                          select(none)
                        },
                      })
                    }
                  >
                    <Trash2 />
                    Eliminar relación
                  </button>
                </section>
              ) : selection.nodes.length > 1 ? (
                <section>
                  <h3>{selection.nodes.length} elementos seleccionados</h3>
                  <button onClick={() => remove()}>Quitar del diagrama</button>
                </section>
              ) : (
                <section>
                  <div className="kind">
                    <Workflow />
                    Diagrama
                  </div>
                  <label>
                    Tipo de diagrama
                    <select
                      value={paletteKey(d)}
                      onChange={(e) =>
                        change((v) => {
                          v.palette = e.target.value
                        })
                      }
                    >
                      <PaletteOptions />
                    </select>
                  </label>
                  <label>
                    Nombre
                    <input
                      value={d.name}
                      onChange={(e) =>
                        change((v) => {
                          v.name = e.target.value
                        }, d.id)
                      }
                    />
                  </label>
                  <p>
                    {d.places.length} elementos · {d.links.length} conexiones
                  </p>
                  <p>
                    <MousePointer2 size={16} /> Seleccioná un elemento para editar sus propiedades.
                  </p>
                </section>
              )}
            </aside>
          )
        }}
      />
      {dialog && <Modal dialog={dialog} close={() => ask(undefined)} />}
      {itemMenu()}
    </main>
  )
}
function authorKey(room?: Room) {
  return room?.provider.awareness.getLocalState()?.user.name || 'local'
}
const root = createRoot(document.getElementById('root')!)
const roomId = location.hash.match(/^#room=([a-f0-9-]{36})$/)?.[1]
window.addEventListener('hashchange', () => location.reload())
if (import.meta.env.MODE === 'cloud') {
  import('./Cloud').then(({ Cloud }) =>
    root.render(
      <Cloud id={roomId}>
        {(room, p, invite) => (
          <App room={room} invite={invite} initial={{ projects: [p], active: p.id }} />
        )}
      </Cloud>,
    ),
  )
} else if (roomId)
  root.render(
    <LiveProject id={roomId}>
      {(room, p, invite) => (
        <App room={room} invite={invite} initial={{ projects: [p], active: p.id }} />
      )}
    </LiveProject>,
  )
else
  repository
    .load()
    .then((data) => root.render(<App initial={data} />))
    .catch(() =>
      root.render(
        <p>
          No se pudo abrir el almacenamiento local. Habilitá IndexedDB en tu navegador y recargá la
          página.
        </p>,
      ),
    )
