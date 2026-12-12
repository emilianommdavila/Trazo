import { useState, useRef, useEffect, type CSSProperties } from 'react'
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  ConnectionMode,
  MarkerType,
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
import { type Diagram, type Item, type Kind, colors, size, shapes, uid } from './model'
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

function usePresence(room: Room | undefined, diagram: string, selection: Selection, active: boolean) {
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
    else if (timer.current === undefined) timer.current = window.setTimeout(flush, 35)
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
function Shape({ data, selected }: NodeProps<Node<Item>>) {
  const { kind, color, name, description } = data
  const Icon = Object.hasOwn(icons, data.icon || kind) ? icons[data.icon || kind] : null
  const [border, fill, ink] = colors[color]
  return (
    <div
      className={`shape ${kind} ${selected ? 'chosen' : ''}`}
      style={{ '--border': border, '--fill': fill, '--ink': ink } as CSSProperties}
    >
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
      <span>{name || 'Sin nombre'}</span>
      {(kind === 'entity' || kind === 'note') && <small>{description}</small>}
      {Object.entries(sides).map(([id, position]) => (
        <Handle key={id} id={id} type="source" position={position} />
      ))}
    </div>
  )
}
const nodeTypes = { shape: Shape }
export type Selection = { nodes: string[]; edge?: string }
export type Change = (mutate: (d: Diagram) => void, merge?: string) => void
export type Tool = Kind | 'move' | 'hand'
type Props = {
  active: boolean
  viewportKey: string
  focus?: { id: string; view: string }
  tool: Tool
  setTool: (t: Tool) => void
  room?: Room
  diagram: Diagram
  items: Item[]
  selection: Selection
  select: (s: Selection) => void
  change: Change
  add: (kind: Kind, point: XYPosition, id?: string) => void
}
const common: Kind[] = ['task', 'decision', 'start', 'end', 'note', 'text']
export function Canvas({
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
  const [map, setMap] = useState(false)
  const [drag, setDrag] = useState<Record<string, XYPosition>>({})
  const { peers, publish } = usePresence(room, diagram.id, selection, active)
  function locked(id: string) {
    return peers.find(
      (p) => p.moving && Object.hasOwn(p.moving, id) && (!drag[id] || p.id < room!.doc.clientID),
    )
  }
  const byId = new Map(items.map((i) => [i.id, i]))
  const nodes = diagram.places.map(({ id, x, y }) => {
    const data = byId.get(id)!
    const [width, height] = size(data.kind)
    const owner = locked(id)
    const other = owner || peers.find((p) => p.nodes.includes(id))
    return {
      id,
      data,
      position: owner?.moving?.[id] || drag[id] || { x, y },
      draggable: tool === 'move' && !owner,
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
  const edges = diagram.links.map((e) => {
    const selected = e.id === selection.edge
    const color = selected ? '#624bea' : '#78859a'
    return {
      ...e,
      type: 'smoothstep',
      selected,
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 17, height: 17 },
      style: { stroke: color, strokeWidth: 1.55 },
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
    const bounds = flow.getNodesBounds(nodes)
    const z = Math.max(
      0.1,
      Math.min(1.15, (box.clientWidth - 64) / bounds.width, (box.clientHeight - 144) / bounds.height),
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
  function drop(kind: Kind, x: number, y: number, id?: string) {
    add(kind, flow.screenToFlowPosition({ x, y }), id)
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
  function button(k: Kind) {
    const [name, Icon] = shapes[k]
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
        const kind = byId.get(id)?.kind || (e.dataTransfer.getData('shape') as Kind)
        if (Object.hasOwn(shapes, kind)) drop(kind, e.clientX, e.clientY, id || undefined)
      }}
    >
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
        minZoom={0.1}
        maxZoom={3}
        connectionMode={ConnectionMode.Loose}
        deleteKeyCode={null}
        selectionOnDrag={tool === 'move'}
        panOnDrag={tool === 'hand' ? true : [1, 2]}
        nodesDraggable={tool === 'move'}
        nodesConnectable={tool === 'move'}
        elementsSelectable={tool === 'move'}
        onPaneClick={(e) => {
          setMore(false)
          if (tool === 'move') select({ nodes: [] })
          else if (tool !== 'hand') drop(tool, e.clientX, e.clientY)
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
              if (place && !locked(n.id)) Object.assign(place, n.position)
            }
          })
          publish({ moving: undefined }, true)
        }}
        onEdgeClick={(_, edge) => select({ nodes: [], edge: edge.id })}
        onConnect={(c) => {
          if (c.source === c.target) return
          const edge = {
            ...c,
            id: uid(),
            sourceHandle: c.sourceHandle || 'b',
            targetHandle: c.targetHandle || 't',
            label: '',
          }
          change((d) => d.links.push(edge))
          select({ nodes: [], edge: edge.id })
        }}
      >
        <Background gap={22} size={1.2} color="#cbd1df" />
        {map && (
          <MiniMap
            pannable
            zoomable
            position="top-right"
            nodeColor={(n) => colors[(n.data as Item).color][0]}
          />
        )}
      </ReactFlow>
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
            more || (!common.includes(tool as Kind) && tool !== 'move' && tool !== 'hand')
              ? 'active'
              : ''
          }
        >
          <Shapes />
        </button>
        {more && <div className="menu extra">{(['entity', 'actor', 'use'] as Kind[]).map(button)}</div>}
        {tool !== 'move' && tool !== 'hand' && (
          <div className="hint">Hacé clic para insertar: {shapes[tool][0]} · Esc para cancelar</div>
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
