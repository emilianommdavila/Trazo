import { represented, dimensions, type Project, type Diagram, type Place } from './model'

export function bounds(p: Project, n: Place) {
  const item = p.items.find((i) => i.id === n.id)!
  const [w, h] = n.expanded ? [420, 270] : dimensions(represented(item, n))
  return { w, h }
}
export function align(p: Project, d: Diagram, ids: string[], mode: string) {
  const boxes = d.places
    .filter((n) => ids.includes(n.id) && !n.locked)
    .map((n) => ({ n, ...bounds(p, n) }))
  if (boxes.length < 2) return
  const left = Math.min(...boxes.map((b) => b.n.x)),
    top = Math.min(...boxes.map((b) => b.n.y))
  const right = Math.max(...boxes.map((b) => b.n.x + b.w)),
    bottom = Math.max(...boxes.map((b) => b.n.y + b.h))
  const horizontal = mode === 'Distribuir horizontal'
  if (horizontal || mode === 'Distribuir vertical') {
    const axis = horizontal ? 'x' : 'y',
      size = horizontal ? 'w' : 'h'
    const gap =
      ((horizontal ? right - left : bottom - top) - boxes.reduce((s, b) => s + b[size], 0)) /
      (boxes.length - 1)
    let pos = horizontal ? left : top
    for (const b of boxes.sort((a, b) => a.n[axis] - b.n[axis])) {
      b.n[axis] = pos
      pos += b[size] + Math.max(0, gap)
    }
  } else
    for (const { n, w, h } of boxes) {
      if (mode === 'Izquierda') n.x = left
      if (mode === 'Derecha') n.x = right - w
      if (mode === 'Arriba') n.y = top
      if (mode === 'Abajo') n.y = bottom - h
      if (mode === 'Centrar X') n.x = (left + right - w) / 2
      if (mode === 'Centrar Y') n.y = (top + bottom - h) / 2
    }
}
export function geometry(p: Project, d: Diagram) {
  return JSON.stringify([
    d.places.map((n) => [n.id, n.x, n.y, n.locked, bounds(p, n)]),
    d.links.map((l) => [l.id, l.source, l.target]),
  ])
}
export async function autoLayout(p: Project, d: Diagram, direction: string) {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js')
  const engine = new ELK()
  const result = await engine.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction,
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '55',
      'elk.layered.spacing.nodeNodeBetweenLayers': '105',
    },
    children: d.places.map((n) => {
      const { w, h } = bounds(p, n)
      return { id: n.id, width: w, height: h }
    }),
    edges: d.links.map((l) => ({ id: l.id, sources: [l.source], targets: [l.target] })),
  })
  const children = new Map(result.children?.map((n) => [n.id, n]))
  return (view: Diagram) => {
    for (const n of view.places) {
      const layout = children.get(n.id)
      if (layout && !n.locked) {
        n.x = layout.x!
        n.y = layout.y!
      }
    }
    for (const l of view.links) {
      const a = view.places.find((n) => n.id === l.source)!,
        b = view.places.find((n) => n.id === l.target)!
      const horizontal = direction === 'RIGHT'
      const forward = horizontal ? a.x < b.x : a.y < b.y
      l.sourceHandle = horizontal ? (forward ? 'r' : 'l') : forward ? 'b' : 't'
      l.targetHandle = horizontal ? (forward ? 'l' : 'r') : forward ? 't' : 'b'
      delete l.bends
    }
  }
}
