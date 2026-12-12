import type { Project, Item, Folder, Diagram } from './model'

type Entry = Folder | Item | Diagram
export const parentOf = (n: Entry) => ('parent' in n ? n.parent : n.folder || '')
export function hierarchy(p: Project) {
  const entries: Entry[] = [...p.folders, ...p.diagrams, ...p.items]
  const index = new Map(entries.map((n) => [n.id, n]))
  const children = new Map<string, Entry[]>()
  for (const n of entries) {
    const parent = parentOf(n)
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent)!.push(n)
  }
  for (const siblings of children.values()) {
    siblings.sort((a, b) => {
      if (a.treeOrder === undefined) return b.treeOrder === undefined ? 0 : 1
      if (b.treeOrder === undefined) return -1
      return a.treeOrder - b.treeOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    })
  }
  function path(id: string) {
    const list: Entry[] = []
    const seen = new Set<string>()
    while (id && !seen.has(id)) {
      seen.add(id)
      const n = index.get(id)
      if (!n) break
      list.push(n)
      id = parentOf(n)
    }
    return list.reverse()
  }
  function canMove(id: string, parent: string) {
    return index.has(id) && (!parent || index.has(parent)) && !path(parent).some((n) => n.id === id)
  }
  function up(view: Diagram) {
    for (const n of path(view.parent).reverse()) {
      if ('places' in n) return n
      if ('kind' in n) {
        const host = p.diagrams.find(
          (v) =>
            v.id !== view.id &&
            v.places.some((a) => a.id === n.id) &&
            !path(v.parent).some((x) => x.id === n.id),
        )
        if (host) return host
      }
    }
    return p.diagrams.find(
      (v) =>
        v.id !== view.id &&
        v.places.some((a) => {
          const owner = index.get(a.id)
          return owner && 'kind' in owner && owner.detail === view.id
        }),
    )
  }
  return { index, children, path, canMove, up }
}

// Keep successive rows in order when a preview pushes a row down.
// The collapsed layout stays untouched in the model.
type Box = { id: string; position: { x: number; y: number }; width: number; height: number }
export function spaceForPreviews(nodes: Box[], expanded: Set<string>) {
  if (!expanded.size) return
  const obstacles: Box[] = []
  let shift = 0
  for (const n of [...nodes].sort((a, b) => a.position.y - b.position.y || a.id.localeCompare(b.id))) {
    const { x, y } = n.position
    let top = y + shift
    for (const o of obstacles) {
      if (x >= o.position.x + o.width + 12 || x + n.width + 12 <= o.position.x) continue
      if (top < o.position.y + o.height + 32 && top + n.height > o.position.y)
        top = o.position.y + o.height + 42
    }
    if (top !== y) n.position = { x, y: top }
    shift = top - y
    if (expanded.has(n.id)) obstacles.push(n)
  }
}
export function internal(p: Project, item: Item) {
  return (
    (item.detail && p.diagrams.find((v) => v.id === item.detail)) ||
    p.diagrams.find((v) => v.parent === item.id)
  )
}
export type Placement = 'before' | 'after' | 'inside'
export function move(p: Project, id: string, target: string, placement: Placement = 'inside') {
  const h = hierarchy(p)
  const anchor = h.index.get(target)
  if (id === target || (!anchor && placement !== 'inside')) return false
  const parent = placement === 'inside' ? target : parentOf(anchor!)
  if (!h.canMove(id, parent)) return false
  const n = h.index.get(id)!
  const siblings = h.children.get(parent) || []
  const others = siblings.filter((o) => o.id !== id)
  const at =
    placement === 'inside' ? others.length : others.indexOf(anchor!) + (placement === 'after' ? 1 : 0)
  if (siblings[at] === n) return false
  // Assign positions to legacy rows only when needed. Subsequent moves
  // normally change one row, so concurrent edits to other branches merge.
  const left = others[at - 1]?.treeOrder
  const right = others[at]?.treeOrder
  const rank =
    left === undefined ? (right ?? 1) - 1 : right === undefined ? left + 1 : (left + right) / 2
  if ((at > 0 && left === undefined) || !Number.isFinite(rank) || rank === left || rank === right) {
    others.splice(at, 0, n)
    others.forEach((entry, index) => {
      entry.treeOrder = index
    })
  } else n.treeOrder = rank
  if (parentOf(n) === parent) return true
  if ('kind' in n) n.folder = parent
  else {
    const old = h.index.get(n.parent)
    if (old && 'kind' in old && old.detail === id) old.detail = ''
    n.parent = parent
    const owner = h.index.get(parent)
    if ('places' in n && owner && 'kind' in owner && !owner.detail) owner.detail = id
  }
  return true
}
// Concurrent moves can close a loop even when both moves were locally valid.
// Repair the same edge on every peer, independent of insertion order.
export function normalizeTree(p: Project, strict = false) {
  const { index } = hierarchy(p)
  const done = new Set<string>()
  function detach(id: string) {
    if (strict) throw Error('Jerarquía inválida')
    const n = index.get(id)!
    if ('kind' in n) n.folder = ''
    else n.parent = ''
  }
  for (const id of index.keys()) {
    const seen = new Set<string>()
    let current = id
    while (current && !done.has(current)) {
      if (seen.has(current)) {
        const ids = [...seen]
        detach(ids.slice(ids.indexOf(current)).sort()[0])
        break
      }
      seen.add(current)
      const next = parentOf(index.get(current)!)
      if (next && !index.has(next)) {
        detach(current)
        break
      }
      current = next
    }
    for (const key of seen) done.add(key)
  }
}
