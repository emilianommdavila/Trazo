import { useState, useRef, useEffect, type CSSProperties, type ReactNode } from 'react'
import { internal, spaceForPreviews } from './hierarchy'
import { Drawing } from './Reports'
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  ConnectionMode,
  NodeToolbar,
  NodeResizer,
  BaseEdge,
  type EdgeProps,
  useReactFlow,
  useViewport,
  type NodeProps,
  type Node,
  type XYPosition,
} from '@xyflow/react'
import {
  MousePointer2,
  Hand,
  Minus,
  Plus,
  Maximize,
  ShoppingCart,
  CreditCard,
  PackageCheck,
  CircleX,
  Play,
  Square,
  Shapes,
  Map as MapIcon,
} from 'lucide-react'
import { MiniMap } from '@xyflow/react'
import {
  type Diagram,
  type Item,
  type Project,
  colors,
  dimensions as itemSize,
  represented,
  schemaOf,
} from './model'
import { align, autoLayout, geometry } from './layout'
import { icon, QuickLink } from './Toolbox'
import { appearance, patternNames } from './catalog'
import type { ConnectionSpec } from './modeling'
import { Tips, routes } from './Notation'
import type { Room, Peer, Presence } from './live'

function Cursors({ room, diagram }: { room: Room; diagram: string }) {
  const { x, y, zoom } = useViewport()
  const [peers, set] = useState(room.peers())
  useEffect(() => {
    const refresh = () => set(room.peers())
    room.provider.awareness.on('change', refresh)
    return () => {
      room.provider.awareness.off('change', refresh)
    }
  }, [room])
  return (
    <div className="pointers">
      {peers.map(
        (p) =>
          p.diagram === diagram &&
          p.cursor && (
            <div
              className="pointer"
              key={p.id}
              style={{
                transform: `translate(${p.cursor.x * zoom + x}px,${p.cursor.y * zoom + y}px)`,
                color: p.user.color,
              }}
            >
              <MousePointer2 fill="currentColor" stroke="white" size={22} />
              <span style={{ background: p.user.color }}>{p.user.name}</span>
            </div>
          ),
      )}
    </div>
  )
}

function usePresence(
  room: Room | undefined,
  diagram: string,
  selection: Selection,
  active: boolean,
) {
  const [peers, setPeers] = useState<Peer[]>([])
  const pending = useRef<Partial<Presence>>({})
  const timer = useRef<number | undefined>(undefined)
  function publish(state: Partial<Presence>, immediate = false) {
    if (!room) return
    Object.assign(pending.current, state)
    function flush() {
      window.clearTimeout(timer.current)
      timer.current = undefined
      const state = room?.provider.awareness.getLocalState()
      if (room && state?.diagram === diagram) room.publish(pending.current)
      else if (room && pending.current.cursor && !state?.moving)
        room.publish({ diagram, nodes: selection.nodes, ...pending.current })
      pending.current = {}
    }
    if (immediate) flush()
    else if (timer.current === undefined)
      timer.current = window.setTimeout(flush, room.account ? 60 : 35)
  }
  useEffect(() => {
    if (!room) return
    let last = ''
    function refresh() {
      const peers = room!.peers().filter((p) => p.diagram === diagram)
      const key = JSON.stringify(peers.map((p) => [p.id, p.nodes, p.moving]))
      if (key !== last) {
        last = key
        setPeers(peers)
      }
    }
    function clear() {
      publish({ cursor: undefined, moving: undefined }, true)
    }
    window.addEventListener('blur', clear)
    room.provider.awareness.on('change', refresh)
    refresh()
    return () => {
      window.removeEventListener('blur', clear)
      window.clearTimeout(timer.current)
      room.provider.awareness.off('change', refresh)
      if (room.provider.awareness.getLocalState()?.diagram === diagram)
        room.publish({ diagram: '', cursor: undefined, moving: undefined, nodes: [] })
    }
  }, [room, diagram])
  useEffect(() => {
    if (active)
      room?.publish({
        diagram,
        nodes: selection.nodes,
        ...(room.provider.awareness.getLocalState()?.diagram === diagram
          ? {}
          : { cursor: undefined, moving: undefined }),
      })
  }, [room, diagram, selection.nodes, active])
  return { peers, publish }
}

const icons: Record<string, typeof Play> = {
  cart: ShoppingCart,
  pay: CreditCard,
  order: PackageCheck,
  error: CircleX,
  start: Play,
  end: Square,
}
const sides = { t: Position.Top, r: Position.Right, b: Position.Bottom, l: Position.Left }
function Shape({
  data,
  selected,
}: NodeProps<
  Node<Item & { controls?: ReactNode; expanded?: boolean; caption?: string; summary?: string }>
>) {
  const { kind, color, name, description } = data
  const Icon = Object.hasOwn(icons, data.icon || kind)
    ? icons[data.icon || kind]
    : data.icon
      ? icon(data)
      : null
  const [border, fill, ink] = colors[color]
  return (
    <div
      data-template={data.template}
      data-subprocess={data.subprocess || data.template === 'subprocess' || undefined}
      className={`shape ${data.expanded ? 'expanded-node' : kind} ${selected ? 'chosen' : ''}`}
      style={{ '--border': border, '--fill': fill, '--ink': ink } as CSSProperties}
    >
      {!data.expanded && (
        <>
          {kind === 'decision' && (
            <svg viewBox="0 0 152 106">
              <path
                d="M72 3 Q76 0 80 3 L148 49 Q154 53 148 57 L80 103 Q76 106 72 103 L4 57 Q-2 53 4 49Z"
                fill={fill}
                stroke={border}
                strokeWidth="1.6"
              />
            </svg>
          )}
          {Icon && (
            <Icon
              size={kind === 'start' || kind === 'end' ? 14 : 19}
              fill={kind === 'start' || kind === 'end' ? ink : 'none'}
              color={ink}
            />
          )}
          {data.caption && <small className="node-caption">{data.caption}</small>}
          {data.image ? (
            <img src={data.image} alt={name} draggable={false} />
          ) : (
            <span>{name || 'Sin nombre'}</span>
          )}
          {data.summary ? (
            <small>{data.summary}</small>
          ) : data.template === 'entity' && (data.field_entity0 || data.field_entity1) ? (
            <>
              <small>{data.field_entity0}</small>
              <small>{data.field_entity1}</small>
            </>
          ) : (
            !data.image &&
            (kind === 'entity' || kind === 'note') &&
            description && <small>{description}</small>
          )}
        </>
      )}
      {data.controls}
      {Object.entries(sides).map(([id, position]) => (
        <Handle key={id} id={id} type="source" position={position} />
      ))}
    </div>
  )
}
const nodeTypes = { shape: Shape }
function ManualEdge({ sourceX, sourceY, targetX, targetY, data, ...props }: EdgeProps) {
  const points = data!.points as XYPosition[]
  const mid = points[Math.floor(points.length / 2)]
  const path =
    `M${sourceX} ${sourceY} ` +
    points.map((pt) => `L${pt.x} ${pt.y}`).join(' ') +
    ` L${targetX} ${targetY}`
  return (
    <BaseEdge
      id={props.id}
      path={path}
      label={props.label}
      labelX={mid.x}
      labelY={mid.y - 15}
      labelStyle={props.labelStyle}
      style={props.style}
      markerStart={props.markerStart}
      markerEnd={props.markerEnd}
    />
  )
}
const edgeTypes = { manual: ManualEdge }
export type Selection = { nodes: string[]; edge?: string }
export type Change = (mutate: (d: Diagram) => void, merge?: string) => void
export type Tool = string
type Props = {
  rename: (id: string, name: string) => void
  context: (event: React.MouseEvent, id: string) => void
  enter: (id: string) => void
  createInner: (id: string) => void
  active: boolean
  viewportKey: string
  focus?: { id: string; view: string }
  tool: Tool
  setTool: (t: Tool) => void
  room?: Room
  diagram: Omit<Diagram, 'links'> & { links: (Diagram['links'][number] & { semantic: string })[] }
  project: Project
  bar: string[]
  toolbox: () => void
  items: Item[]
  selection: Selection
  select: (s: Selection) => void
  change: Change
  add: (
    kind: string,
    point: XYPosition,
    id?: string,
    connection?: ConnectionSpec,
    image?: string,
  ) => void
}
export function Canvas({
  rename,
  context,
  enter,
  createInner,
  project,
  bar: common,
  toolbox,
  diagram,
  items,
  selection,
  select,
  change,
  add,
  room,
  active,
  viewportKey,
  focus,
  tool,
  setTool,
}: Props) {
  const flow = useReactFlow()
  const { zoom } = useViewport()
  const area = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const [arrange, showArrange] = useState(false)
  const [busy, setBusy] = useState(false)
  const [layoutRevision, requestFit] = useState(0)
  const [bend, setBend] = useState('')
  const [resize, setResize] = useState<{
    id: string
    width: number
    height: number
    x: number
    y: number
  }>()
  const live = useRef({ diagram, project, change })
  live.current = { diagram, project, change }
  async function layout(direction: string) {
    const key = geometry(project, diagram)
    setBusy(true)
    try {
      const apply = await autoLayout(project, diagram, direction)
      if (!area.current) return
      if (key !== geometry(live.current.project, live.current.diagram))
        return alert('El lienzo cambió. Volvé a organizarlo.')
      live.current.change(apply)
      manual.current = false
      localStorage.removeItem(viewportKey)
      requestFit((n) => n + 1)
      showArrange(false)
    } catch {
      alert('No se pudo calcular la distribución.')
    } finally {
      setBusy(false)
    }
  }
  const selectedPlaces = diagram.places.filter((n) => selection.nodes.includes(n.id))
  const selectedLink = diagram.links.find((l) => l.id === selection.edge)
  const [quick, setQuick] = useState('')
  const [source, start] = useState('')
  const rule = project.rules.find((r) => 'rel:' + r.id === tool)
  const latestAdd = useRef(add)
  latestAdd.current = add
  useEffect(() => {
    start('')
    setQuick('')
  }, [tool, active])
  const marker = 'tip-' + diagram.id + '-'
  const [map, setMap] = useState(false)
  const [drag, setDrag] = useState<Record<string, XYPosition>>({})
  const { peers, publish } = usePresence(room, diagram.id, selection, active)
  function locked(id: string) {
    return peers.find(
      (p) => p.moving && Object.hasOwn(p.moving, id) && (!drag[id] || p.id < room!.doc.clientID),
    )
  }
  const byId = new Map(items.map((i) => [i.id, i]))
  const previews = new Set<string>()
  const nodes = diagram.places.map((original) => {
    const place = resize?.id === original.id ? { ...original, ...resize } : original
    const { id, x, y, expanded } = place
    const data = represented(byId.get(id)!, place)
    const schema = schemaOf(project, data)
    const style =
      place.representation ||
      (diagram.palette?.startsWith('c4')
        ? 'C4'
        : diagram.palette === 'archimate'
          ? 'ArchiMate'
          : 'Modelo')
    const rich = style !== 'Modelo'
    const caption = rich
      ? `${style === 'C4' ? '[' : '«'}${schema.stereotype || schema.name}${style === 'C4' ? ']' : '»'}`
      : schema.stereotype
        ? `«${schema.stereotype}»`
        : ''
    const summary =
      style === 'Ejecutiva'
        ? [
            data.owner || 'Sin responsable',
            data.status || 'Borrador',
            data.field_ea_application_critical,
          ]
            .filter(Boolean)
            .join(' · ')
        : style === 'C4'
          ? data[`field_ea_${schema.id}_platform`] || data.description
          : ''
    if (rich && !data.height) data.height = 110
    if (rich && data.kind !== 'actor') data.kind = 'entity'
    const child = internal(project, data)
    const preview = expanded && child
    if (preview) previews.add(id)
    const [width, height] = preview ? [420, 270] : itemSize(data)
    const controls =
      child || data.composite || data.subprocess || data.template === 'subprocess' ? (
        <>
          {preview && (
            <>
              <strong>{data.name}</strong>
              <div className="subview">
                {preview.places.length ? (
                  <Drawing p={project} d={preview} instance={diagram.id + '-' + id} />
                ) : (
                  'Diagrama vacío'
                )}
              </div>
            </>
          )}
          <div
            className="inner-controls nodrag nopan"
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              title={child ? 'Entrar al diagrama interno' : 'Crear diagrama interno'}
              onClick={() => (child ? enter(child.id) : createInner(id))}
            >
              ↳
            </button>
            {child && (
              <button
                title={preview ? 'Contraer contenido' : 'Expandir contenido'}
                onClick={() =>
                  change((v) => {
                    v.places.find((n) => n.id === id)!.expanded = !expanded
                  })
                }
              >
                {preview ? '⊟' : '⊞'}
              </button>
            )}
          </div>
        </>
      ) : null
    const owner = locked(id)
    const other = owner || peers.find((p) => p.nodes.includes(id))
    return {
      id,
      data: {
        ...data,
        caption,
        summary,
        controls: (
          <>
            {controls}
            {selection.nodes.includes(id) &&
              !place.locked &&
              !preview &&
              tool === 'move' &&
              !owner && (
                <NodeResizer
                  minWidth={60}
                  minHeight={32}
                  maxWidth={1500}
                  maxHeight={1500}
                  color="#7462e8"
                  onResize={(_, rect) => setResize({ id, ...rect })}
                  onResizeEnd={(_, { x, y, width, height }) => {
                    const off = offsets.get(id)
                    setResize(undefined)
                    change((v) => {
                      const n = v.places.find((t) => t.id === id)
                      if (n)
                        Object.assign(n, {
                          x: x - (off?.x || 0),
                          y: y - (off?.y || 0),
                          width,
                          height,
                        })
                    })
                  }}
                />
              )}
          </>
        ),
        expanded: !!preview,
      },
      position: { x: preview ? x + (itemSize(data)[0] - width) / 2 : x, y },
      zIndex:
        place.layer ??
        (['boundary', 'lane', 'pool', 'fragment', 'composite'].includes(data.template || '')
          ? -1
          : 0),
      draggable: tool === 'move' && !owner && !place.locked,
      style: other
        ? {
            outline: `2px ${owner ? 'solid' : 'dashed'} ${other.user.color}`,
            outlineOffset: 9,
            borderRadius: 12,
          }
        : undefined,
      type: 'shape',
      width,
      height,
      measured: { width, height },
      selected: selection.nodes.includes(id),
    }
  })
  spaceForPreviews(nodes, previews)
  const offsets = new Map(
    nodes.map((n, k) => [
      n.id,
      { x: n.position.x - diagram.places[k].x, y: n.position.y - diagram.places[k].y },
    ]),
  )
  for (const n of nodes) n.position = locked(n.id)?.moving?.[n.id] || drag[n.id] || n.position
  const edges = routes(diagram.links, diagram.places).map((e) => {
    const selected = e.id === selection.edge
    const color = selected ? '#624bea' : '#78859a'
    const shape = appearance(e.semantic)
    return {
      ...e,
      type: e.bends ? 'manual' : 'smoothstep',
      data: e.bends ? { points: JSON.parse(e.bends) } : undefined,
      selected,
      markerStart: shape.start ? marker + shape.start : undefined,
      markerEnd: shape.end ? marker + shape.end : undefined,
      style: { stroke: color, strokeWidth: 1.55, strokeDasharray: shape.dash ? '7 5' : undefined },
      pathOptions: { borderRadius: 14 },
      labelStyle: {
        fontWeight: 600,
        fontSize: 14,
        fill: e.label === 'Sí' ? '#118364' : e.label === 'No' ? '#db505f' : '#495773',
      },
      labelBgStyle: { fill: '#fafbfe' },
    }
  })
  function fit() {
    const box = area.current
    if (!box || !nodes.length) return
    const x = Math.min(...nodes.map((n) => n.position.x)),
      y = Math.min(...nodes.map((n) => n.position.y))
    const bounds = {
      x,
      y,
      width: Math.max(...nodes.map((n) => n.position.x + n.width)) - x,
      height: Math.max(...nodes.map((n) => n.position.y + n.height)) - y,
    }
    const z = Math.max(
      0.1,
      Math.min(
        1.15,
        (box.clientWidth - 64) / bounds.width,
        (box.clientHeight - 144) / bounds.height,
      ),
    )
    flow.setViewport({
      zoom: z,
      x: box.clientWidth / 2 - (bounds.x + bounds.width / 2) * z,
      y: (box.clientHeight - 66) / 2 - (bounds.y + bounds.height / 2) * z,
    })
  }
  const fitNow = useRef(fit)
  fitNow.current = fit
  const manual = useRef(false)
  const previewKey = JSON.stringify([...previews])
  useEffect(() => {
    if (manual.current) return
    const frame = requestAnimationFrame(() => fitNow.current())
    return () => cancelAnimationFrame(frame)
  }, [previewKey, layoutRevision])
  const dimensions = useRef({ w: 0, h: 0 })
  function remember() {
    const { w, h } = dimensions.current
    if (!w || !h) return
    const { x, y, zoom } = flow.getViewport()
    try {
      localStorage.setItem(viewportKey, JSON.stringify({ x: x - w / 2, y: y - h / 2, zoom }))
    } catch {
      /* Storage is optional. */
    }
  }
  useEffect(() => {
    if (focus?.view !== diagram.id) return
    const n = nodes.find((n) => n.id === focus.id)
    if (!n) return
    const frame = requestAnimationFrame(() => {
      manual.current = true
      flow
        .setCenter(n.position.x + n.width / 2, n.position.y + n.height / 2, {
          zoom: flow.getZoom(),
          duration: 180,
        })
        .then(remember)
    })
    return () => cancelAnimationFrame(frame)
  }, [focus])
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const box = area.current
      if (!box || !box.clientWidth || !box.clientHeight) return
      const { w, h } = dimensions.current
      const width = box.clientWidth,
        height = box.clientHeight
      dimensions.current = { w: width, h: height }
      if (!w) {
        try {
          const saved = JSON.parse(localStorage.getItem(viewportKey) || 'null')
          if (saved && Number.isFinite(saved.zoom)) {
            manual.current = true
            flow.setViewport({ x: saved.x + width / 2, y: saved.y + height / 2, zoom: saved.zoom })
            return
          }
        } catch {
          /* Fit the diagram if the viewport was not saved. */
        }
      }
      if (!manual.current) fitNow.current()
      else {
        const { x, y, zoom } = flow.getViewport()
        flow.setViewport({ x: x + (width - w) / 2, y: y + (height - h) / 2, zoom })
      }
    })
    observer.observe(area.current!)
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBend('')
        showArrange(false)
        setQuick('')
        setTool('move')
        setMore(false)
      }
    }
    window.addEventListener('keydown', cancel)
    return () => {
      observer.disconnect()
      window.removeEventListener('keydown', cancel)
    }
  }, [])
  function drop(kind: string, x: number, y: number, id?: string) {
    const point = flow.screenToFlowPosition({ x, y })
    if (kind === 'image' && !id) {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'image/png,image/jpeg,image/webp'
      input.onchange = () => {
        const file = input.files?.[0]
        if (!file) return
        if (
          file.size > 1024 * 1024 ||
          !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
        )
          return alert('Elegí un PNG, JPEG o WebP de hasta 1 MB.')
        const reader = new FileReader()
        reader.onload = () => {
          if (area.current)
            latestAdd.current(kind, point, undefined, undefined, String(reader.result))
        }
        reader.readAsDataURL(file)
      }
      input.click()
    } else add(kind, point, id)
    setTool('move')
  }
  // A drop on another visible canvas creates a reference in that canvas'
  // coordinate system; never commit the temporary source drag position.
  useEffect(() => {
    const box = area.current!
    function receive(e: Event) {
      const { id, x, y } = (e as CustomEvent<XYPosition & { id: string }>).detail
      const item = byId.get(id)
      if (!item) return
      e.preventDefault()
      drop(item.kind, x, y, id)
    }
    box.addEventListener('trazo-reference', receive)
    return () => box.removeEventListener('trazo-reference', receive)
  })
  function button(k: string) {
    const s = project.schemas.find((s) => s.id === k)
    if (!s) return null
    const name = s.name,
      Icon = icon(s)
    return (
      <button
        key={k}
        title={name}
        className={tool === k ? 'active' : ''}
        draggable
        onDragStart={(e) => e.dataTransfer.setData('shape', k)}
        onClick={() => {
          setTool(tool === k ? 'move' : k)
          setMore(false)
        }}
      >
        <Icon />
        {!common.includes(k) && name}
      </button>
    )
  }
  return (
    <div
      className={'canvas ' + (tool === 'hand' ? 'pan' : tool !== 'move' ? 'draw' : '')}
      ref={area}
      onPointerMove={(e) => {
        if (room) publish({ cursor: flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })
      }}
      onPointerLeave={() => publish({ cursor: undefined }, true)}
      onPointerCancel={() => {
        setDrag({})
        publish({ cursor: undefined, moving: undefined }, true)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const id = e.dataTransfer.getData('item')
        const kind = byId.get(id)?.kind || e.dataTransfer.getData('shape')
        if (
          project.schemas.some((s) => s.id === kind) ||
          (kind.startsWith('pattern:') && Object.hasOwn(patternNames, kind.slice(8)))
        )
          drop(kind, e.clientX, e.clientY, id || undefined)
      }}
    >
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <Tips prefix={marker} />
      </svg>
      <ReactFlow
        id={diagram.id}
        onMoveStart={(e) => {
          if (e) manual.current = true
        }}
        onMoveEnd={() => {
          if (manual.current) remember()
        }}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        snapToGrid={!!diagram.grid}
        snapGrid={[diagram.grid || 1, diagram.grid || 1]}
        zoomOnDoubleClick={false}
        onNodeDoubleClick={(e, node) => {
          if (tool !== 'move' || (e.target as Element).closest('button')) return
          e.stopPropagation()
          rename(node.id, byId.get(node.id)!.name)
        }}
        onNodeContextMenu={(e, node) => context(e, node.id)}
        minZoom={0.1}
        maxZoom={3}
        connectionMode={ConnectionMode.Loose}
        deleteKeyCode={null}
        selectionOnDrag={tool === 'move'}
        panOnDrag={tool === 'hand' ? true : [1, 2]}
        nodesDraggable={tool === 'move'}
        nodesConnectable={tool === 'move' || !!rule}
        elementsSelectable={tool === 'move'}
        onPaneClick={(e) => {
          showArrange(false)
          if (bend) {
            const point = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
            change((v) => {
              const l = v.links.find((t) => t.id === bend)
              if (l) l.bends = JSON.stringify([...JSON.parse(l.bends || '[]'), point])
            })
            setBend('')
            select({ nodes: [], edge: bend })
            return
          }
          setQuick('')
          setMore(false)
          if (rule) {
            start('')
            select({ nodes: [] })
            return
          }
          if (tool === 'move') select({ nodes: [] })
          else if (tool !== 'hand') drop(tool, e.clientX, e.clientY)
        }}
        onNodeClick={(_, node) => {
          if (!rule) return
          if (!source || source === node.id) {
            start(node.id)
            select({ nodes: [node.id] })
            return
          }
          add('', node.position, node.id, { source, type: rule.id })
          setTool('move')
        }}
        onNodesChange={(changes) => {
          const ids = new Set(selection.nodes)
          let changed = false
          for (const c of changes) {
            if (c.type === 'select') {
              changed = true
              if (c.selected) ids.add(c.id)
              else ids.delete(c.id)
            }
          }
          if (changed && (ids.size || !selection.edge)) select({ nodes: [...ids] })
        }}
        onNodeDragStart={(_, __, moving) =>
          publish({ moving: Object.fromEntries(moving.map((n) => [n.id, n.position])) }, true)
        }
        onNodeDrag={(_, __, moving) => {
          const points = Object.fromEntries(
            moving.filter((n) => !locked(n.id)).map((n) => [n.id, n.position]),
          )
          setDrag(points)
          publish({ moving: points })
        }}
        onNodeDragStop={(event, __, moving) => {
          setDrag({})
          if (moving.length === 1 && 'clientX' in event) {
            const { clientX: x, clientY: y } = event
            const target = area.current?.ownerDocument.elementFromPoint(x, y)?.closest('.canvas')
            if (
              target &&
              target !== area.current &&
              !target.dispatchEvent(
                new CustomEvent('trazo-reference', {
                  cancelable: true,
                  detail: { x, y, id: moving[0].id },
                }),
              )
            ) {
              publish({ moving: undefined }, true)
              return
            }
          }
          change((d) => {
            for (const n of moving) {
              const place = d.places.find((p) => p.id === n.id)
              const offset = offsets.get(n.id)
              if (place && offset && !locked(n.id)) {
                place.x = n.position.x - offset.x
                place.y = n.position.y - offset.y
              }
            }
          })
          publish({ moving: undefined }, true)
        }}
        onEdgeClick={(_, edge) => select({ nodes: [], edge: edge.id })}
        onConnect={(c) => {
          if (c.source === c.target) return
          add('', { x: 0, y: 0 }, c.target, { ...c, type: rule?.id || 'rule0' })
          setTool('move')
        }}
      >
        <Background gap={diagram.grid || 22} size={1.2} color="#cbd1df" />
        {active &&
          tool === 'move' &&
          selection.nodes.length === 1 &&
          nodes
            .filter((n) => n.selected)
            .map((n) => (
              <NodeToolbar key={n.id} nodeId={n.id} position={Position.Right} offset={10}>
                <button
                  title="Crear relacionado"
                  className="quick-trigger"
                  onClick={() => setQuick(n.id)}
                >
                  ↗
                </button>
              </NodeToolbar>
            ))}
        {map && (
          <MiniMap
            pannable
            zoomable
            position="top-right"
            nodeColor={(n) => colors[(n.data as Item).color][0]}
          />
        )}
      </ReactFlow>
      <div className="canvas-layout">
        <button title="Organizar lienzo" onClick={() => showArrange(!arrange)}>
          {busy ? 'Calculando…' : bend ? 'Elegí un punto · Esc' : 'Organizar ▾'}
        </button>
        {arrange && (
          <div className="layout-menu">
            <label>
              Cuadrícula{' '}
              <select
                aria-label="Cuadrícula"
                value={diagram.grid || 0}
                onChange={(e) =>
                  change((v) => {
                    v.grid = Number(e.target.value)
                  })
                }
              >
                <option value="0">Libre</option>
                {[8, 16, 24, 32].map((n) => (
                  <option key={n} value={n}>
                    {n} px
                  </option>
                ))}
              </select>
            </label>
            <strong>Distribución automática</strong>
            <div>
              <button disabled={busy || !nodes.length} onClick={() => layout('RIGHT')}>
                Horizontal
              </button>
              <button disabled={busy || !nodes.length} onClick={() => layout('DOWN')}>
                Vertical
              </button>
            </div>
            <strong>Selección · {selectedPlaces.length}</strong>
            <div>
              {[
                'Izquierda',
                'Derecha',
                'Arriba',
                'Abajo',
                'Centrar X',
                'Centrar Y',
                'Distribuir horizontal',
                'Distribuir vertical',
              ].map((mode) => (
                <button
                  key={mode}
                  disabled={
                    selectedPlaces.filter((n) => !n.locked).length <
                    (mode.startsWith('Distribuir') ? 3 : 2)
                  }
                  onClick={() => change((v) => align(project, v, selection.nodes, mode))}
                >
                  {mode}
                </button>
              ))}
            </div>
            {selectedPlaces.length > 0 && (
              <>
                <label>
                  Vista{' '}
                  <select
                    aria-label="Representación local"
                    value={selectedPlaces[0].representation || ''}
                    onChange={(e) =>
                      change((v) => {
                        for (const n of v.places)
                          if (selection.nodes.includes(n.id)) n.representation = e.target.value
                      })
                    }
                  >
                    <option value="">Automática</option>
                    {['Modelo', 'Ejecutiva', 'ArchiMate', 'C4'].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <div>
                  {colors.map(([c], idx) => (
                    <button
                      key={c}
                      title={'Color de vista ' + (idx + 1)}
                      style={{ background: c, width: 24 }}
                      onClick={() =>
                        change((v) => {
                          for (const n of v.places)
                            if (selection.nodes.includes(n.id)) n.color = idx
                        })
                      }
                    />
                  ))}
                </div>
                <div>
                  {['Bloquear', 'Desbloquear', 'Al frente', 'Al fondo', 'Restablecer vista'].map(
                    (action) => (
                      <button
                        key={action}
                        onClick={() =>
                          change((v) => {
                            const z = v.places.map((n) => n.layer || 0)
                            for (const n of v.places)
                              if (selection.nodes.includes(n.id)) {
                                if (action === 'Al frente') n.layer = Math.max(...z) + 1
                                else if (action === 'Al fondo') n.layer = Math.min(...z) - 1
                                else if (action === 'Restablecer vista') {
                                  delete n.layer
                                  delete n.color
                                  delete n.width
                                  delete n.height
                                  delete n.representation
                                  delete n.locked
                                } else n.locked = action === 'Bloquear'
                              }
                          })
                        }
                      >
                        {action}
                      </button>
                    ),
                  )}
                </div>
              </>
            )}
            {selectedLink && (
              <div>
                <button
                  onClick={() => {
                    setBend(selectedLink.id)
                    showArrange(false)
                  }}
                >
                  Agregar punto
                </button>
                <button
                  onClick={() =>
                    change((v) => {
                      delete v.links.find((t) => t.id === selectedLink.id)!.bends
                    })
                  }
                >
                  Ruta automática
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {quick && selection.nodes.includes(quick) && (
        <QuickLink
          p={project}
          d={diagram}
          id={quick}
          close={() => setQuick('')}
          apply={(key, id, type) => {
            const n = nodes.find((n) => n.id === quick)
            if (!n) return
            const [w, h] = itemSize(project.schemas.find((s) => s.id === key)!)
            const point = {
              x: n.position.x + n.width + 100 + w / 2,
              y: n.position.y + n.height / 2,
            }
            while (
              nodes.some(
                (o) =>
                  Math.abs(o.position.x + o.width / 2 - point.x) < (w + o.width) / 2 &&
                  Math.abs(o.position.y + o.height / 2 - point.y) < (h + o.height) / 2,
              )
            )
              point.y += h + 35
            add(key, point, id, { source: quick, type })
            if (!id) {
              manual.current = true
              flow
                .setCenter(point.x, point.y, { zoom: flow.getZoom(), duration: 180 })
                .then(remember)
            }
            setQuick('')
          }}
        />
      )}
      {room && <Cursors room={room} diagram={diagram.id} />}
      <div className="tools floating">
        <button
          title="Seleccionar"
          className={tool === 'move' ? 'active' : ''}
          onClick={() => {
            setTool('move')
            setMore(false)
          }}
        >
          <MousePointer2 />
        </button>
        <button
          title="Mover lienzo"
          className={tool === 'hand' ? 'active' : ''}
          onClick={() => {
            setTool('hand')
            setMore(false)
          }}
        >
          <Hand />
        </button>
        <i />
        {common.map(button)}
        <i />
        <button
          title="Más formas"
          onClick={() => setMore(!more)}
          className={
            more || (!common.includes(tool) && tool !== 'move' && tool !== 'hand') ? 'active' : ''
          }
        >
          <Shapes />
        </button>
        {more && (
          <div className="menu extra">
            {['entity', 'actor', 'use'].filter((k) => !common.includes(k)).map(button)}
            <button
              onClick={() => {
                setMore(false)
                toolbox()
              }}
            >
              Herramientas…
            </button>
          </div>
        )}
        {tool !== 'move' && tool !== 'hand' && (
          <div className="hint">
            {rule
              ? `${rule.name} · Elegí ${source ? 'destino' : 'origen'}`
              : `Insertar: ${project.schemas.find((s) => s.id === tool)?.name || patternNames[tool.slice(8)]}`}{' '}
            · Esc para cancelar
          </div>
        )}
      </div>
      <div className="zoom floating">
        <button
          title="Alejar"
          onClick={() => {
            manual.current = true
            flow.zoomOut().then(remember)
          }}
        >
          <Minus />
        </button>
        <button
          title="Zoom al 100%"
          onClick={() => {
            manual.current = true
            flow.zoomTo(1).then(remember)
          }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          title="Acercar"
          onClick={() => {
            manual.current = true
            flow.zoomIn().then(remember)
          }}
        >
          <Plus />
        </button>
        <i />
        <button
          title="Ajustar a pantalla"
          onClick={() => {
            manual.current = false
            localStorage.removeItem(viewportKey)
            fit()
          }}
        >
          <Maximize />
        </button>
      </div>
      <button className="floating minimap" title="Minimapa" onClick={() => setMap(!map)}>
        <MapIcon />
      </button>
    </div>
  )
}
