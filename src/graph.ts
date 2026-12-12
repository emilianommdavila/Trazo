import {
  typeOf,
  uid,
  type Project,
  type Item,
  type Diagram,
  type Relation,
  type Rule,
} from './model'

export const label = (i: Item) => `${i.code} · ${i.name}`
export function lineage(p: Project, type: string) {
  const result = new Set<string>()
  while (type && !result.has(type)) {
    result.add(type)
    type = p.schemas.find((s) => s.id === type)?.base || ''
  }
  return result
}
export function fieldsOf(p: Project, i: Item) {
  const types = lineage(p, typeOf(i))
  return p.fields.filter((f) => types.has(f.schema))
}
export function allowed(
  rule: Rule,
  a: Pick<Item, 'id' | 'template' | 'kind'>,
  b: Pick<Item, 'id' | 'template' | 'kind'>,
  p: Project,
) {
  const from = lineage(p, a.template || a.kind),
    to = lineage(p, b.template || b.kind)
  return (
    a.id !== b.id &&
    (!rule.from || from.has(rule.from)) &&
    (!rule.to || to.has(rule.to)) &&
    (!rule.max ||
      p.relations.filter((r) => r.type === rule.id && r.source === a.id && r.target !== b.id)
        .length < rule.max) &&
    !p.schemas.some(
      (s) => (from.has(s.id) || to.has(s.id)) && s.blocked?.split(',').includes(rule.id),
    )
  )
}
export function erase(p: Project, id: string) {
  p.relations = p.relations.filter((r) => r.id !== id)
  for (const v of p.diagrams) v.links = v.links.filter((l) => l.id !== id)
}
export function relate(p: Project, source: string, target: string, type: string) {
  const found = p.relations.find(
    (r) => r.source === source && r.target === target && r.type === type,
  )
  if (found) return found
  const link = { id: uid(), source, target, type, label: '' }
  p.relations.push(link)
  return link
}
export function showLinks(p: Project, d: Diagram, only?: string) {
  const placed = new Map(d.places.map((n) => [n.id, n]))
  const visible = new Set(d.links.map((l) => l.id))
  for (const r of p.relations) {
    if (only && r.id !== only) continue
    const a = placed.get(r.source),
      b = placed.get(r.target)
    if (!a || !b || visible.has(r.id)) continue
    const dx = b.x - a.x,
      dy = b.y - a.y
    const [sourceHandle, targetHandle] =
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? ['r', 'l']
          : ['l', 'r']
        : dy > 0
          ? ['b', 't']
          : ['t', 'b']
    d.links.push({ ...r, sourceHandle, targetHandle })
  }
}
export type Hit = { id: string; level: number; via?: Relation; previous?: string }
export function impact(p: Project, start: string, direction = 'both', depth = Infinity, type = '') {
  const adjacent = new Map<string, Relation[]>()
  function include(id: string, r: Relation) {
    if (!adjacent.has(id)) adjacent.set(id, [])
    adjacent.get(id)!.push(r)
  }
  for (const r of p.relations) {
    if (type && r.type !== type) continue
    if (direction !== 'in') include(r.source, r)
    if (direction !== 'out') include(r.target, r)
  }
  const seen = new Set([start])
  const queue: Hit[] = [{ id: start, level: 0 }]
  for (const { id, level } of queue) {
    if (level >= depth) continue
    for (const via of adjacent.get(id) || []) {
      const next = via.source === id ? via.target : via.source
      if (seen.has(next)) continue
      seen.add(next)
      queue.push({ id: next, level: level + 1, via, previous: id })
    }
  }
  return queue
}
export function insertRelated(p: Project, d: Diagram, hits: Hit[]) {
  const maxX = Math.max(-300, ...d.places.map((n) => n.x))
  const columns = new Map<number, number>()
  for (const hit of hits) {
    if (d.places.some((n) => n.id === hit.id) || !p.items.some((i) => i.id === hit.id)) continue
    const count = columns.get(hit.level) || 0
    d.places.push({ id: hit.id, x: maxX + 300 + hit.level * 300, y: count * 165 })
    columns.set(hit.level, count + 1)
  }
  showLinks(p, d)
}
export function issues(p: Project, i: Item) {
  const result: string[] = []
  if (!i.description.trim()) result.push('Sin descripción')
  if (!p.relations.some((r) => r.source === i.id || r.target === i.id))
    result.push('Sin relaciones')
  if (!p.diagrams.some((v) => v.places.some((n) => n.id === i.id))) result.push('Sin diagrama')
  if (
    p.items.some(
      (other) =>
        other.id !== i.id && other.name.trim().toLowerCase() === i.name.trim().toLowerCase(),
    )
  )
    result.push('Posible duplicado')
  for (const f of fieldsOf(p, i))
    if (f.required && !i[`field_${f.id}`]?.trim()) result.push(`Falta ${f.name}`)
  const types = lineage(p, typeOf(i))
  for (const rule of p.rules) {
    if ((!rule.min && !rule.max) || (rule.from && !types.has(rule.from))) continue
    const count = p.relations.filter((r) => r.type === rule.id && r.source === i.id).length
    if (count < (rule.min || 0) || (rule.max && count > rule.max))
      result.push(`Cardinalidad: ${rule.name}`)
  }
  return result
}
