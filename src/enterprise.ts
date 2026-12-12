import {
  type Project,
  type Item,
  type Relation,
  type Diagram,
  typeOf,
  uid,
  createItem,
} from './model'
import { decode, editable, type Delta } from './scenario'
import { allowed, impact, lineage, showLinks } from './graph'

export function isType(p: Project, i: Item, type: string) {
  return lineage(p, typeOf(i)).has(type)
}
export function attr(i: Item, type: string, key: string) {
  return i[`field_ea_${type}_${key}`] || ''
}
export function time(i: Item) {
  const f = attr(i, 'application', 'functional'),
    t = attr(i, 'application', 'technical')
  if (!f || !t || [f, t].some((v) => !Number.isFinite(+v) || +v < 0 || +v > 100))
    return 'Sin evaluar'
  return +f >= 50 ? (+t >= 50 ? 'Invest' : 'Migrate') : +t >= 50 ? 'Tolerate' : 'Eliminate'
}
export function portfolio(p: Project) {
  const apps = p.items.filter((i) => isType(p, i, 'application'))
  const caps = p.items.filter((i) => isType(p, i, 'capability'))
  const appIds = new Set(apps.map((i) => i.id))
  const coverage = new Map(caps.map((i) => [i.id, new Set<string>()]))
  for (const r of p.relations)
    if (r.type === 'rule25' && appIds.has(r.source)) coverage.get(r.target)?.add(r.source)
  const costs = apps
    .map((i) => attr(i, 'application', 'cost'))
    .filter((v) => v && Number.isFinite(+v) && +v >= 0)
  return {
    apps,
    caps,
    coverage,
    cost: costs.reduce((a, v) => a + Number(v), 0),
    costCount: costs.length,
    covered: caps.filter((i) => coverage.get(i.id)!.size).length,
  }
}

// Scenarios are sparse overlays: all unmodified values follow the live model.
const category = (scenario: string) => 'ea.delta:' + scenario
export function deltas(p: Project, scenario: string) {
  return p.saved
    .filter((s) => s.category === category(scenario))
    .map((row) => ({ row, delta: decode(row) }))
}
export function projectAt(p: Project, scenario: string): Project {
  if (!scenario) return p
  const rows = deltas(p, scenario)
  const items = new Map(p.items.map((i) => [i.id, i]))
  const relations = new Map(p.relations.map((r) => [r.id, r]))
  for (const { delta: x } of rows) {
    if (x.kind === 'add') {
      const s = p.schemas.find((t) => t.id === x.item.template)
      if (s && !items.has(x.item.id))
        items.set(x.item.id, {
          id: x.item.id,
          name: x.item.name,
          code: x.item.code,
          description: x.item.description,
          template: s.id,
          color: s.color,
          kind: s.kind,
          folder: x.item.folder || '',
          owner: x.item.owner || '',
          status: x.item.status,
          priority: x.item.priority,
        })
    }
    if (x.kind === 'link') relations.set(x.relation.id, x.relation)
  }
  for (const { delta: x } of rows) {
    if (x.kind === 'change' && items.has(x.id))
      items.set(x.id, { ...items.get(x.id)!, ...x.values })
    if (x.kind === 'retire') items.delete(x.id)
    if (x.kind === 'unlink') relations.delete(x.id)
  }
  const live = [...relations.values()].filter(
    (r) => items.has(r.source) && items.has(r.target) && p.rules.some((t) => t.id === r.type),
  )
  const links = new Set(live.map((r) => r.id))
  return {
    ...p,
    items: [...items.values()],
    relations: live,
    diagrams: p.diagrams.map((d) => ({
      ...d,
      places: d.places.filter((n) => items.has(n.id)),
      links: d.links.filter((l) => links.has(l.id)),
    })),
  }
}
function put(p: Project, scenario: string, name: string, delta: Delta) {
  if (!scenario || !p.saved.some((s) => s.category === 'ea.scenario' && s.id === scenario))
    throw Error('Escenario inexistente')
  // One stable Yjs row per attribute, so editing different fields merges.
  const id = JSON.stringify([
    scenario,
    delta.kind,
    'id' in delta ? delta.id : delta.kind === 'add' ? delta.item.id : delta.relation.id,
    delta.kind === 'change' ? Object.keys(delta.values)[0] : '',
  ])
  const old = p.saved.find((s) => s.id === id)
  if (old) old.data = JSON.stringify(delta)
  else p.saved.push({ category: category(scenario), name, id, data: JSON.stringify(delta) })
}
export function changeItem(p: Project, scenario: string, id: string, key: string, value: string) {
  if (!editable(key)) throw Error('Campo no editable')
  const base = p.items.find((i) => i.id === id)
  if (!scenario) {
    if (base) Object.assign(base, { [key]: value })
    return
  }
  const rows = deltas(p, scenario)
  const previous = rows.find(
    (x) => x.delta.kind === 'change' && x.delta.id === id && Object.hasOwn(x.delta.values, key),
  )
  const created = rows.find((x) => x.delta.kind === 'add' && x.delta.item.id === id)?.delta
  const original = base || (created?.kind === 'add' ? created.item : undefined)
  if (!original) return
  if ((Reflect.get(original, key) ?? '') !== value)
    put(p, scenario, original.name, { kind: 'change', id, values: { [key]: value } })
  else if (previous) p.saved = p.saved.filter((s) => s.id !== previous.row.id)
}
export function newAsset(
  p: Project,
  scenario: string,
  type: string,
  folder: string,
  name: string,
  id = uid(),
) {
  const s = p.schemas.find((t) => t.id === type)!
  if (!scenario) return createItem(p, s, folder, name, id)
  const projected = projectAt(p, scenario)
  const item = createItem(projected, s, folder, name, id)
  item.code = 'T-' + item.code
  // Tentative codes are independent from production numbering.
  const used = new Set(projected.items.filter((i) => i.id !== id).map((i) => i.code))
  let n = 1
  while (used.has(item.code)) item.code = 'T-' + s.prefix + '-' + String(++n).padStart(3, '0')
  put(p, scenario, name, { kind: 'add', item })
  return item
}
export function retire(p: Project, scenario: string, i: Item) {
  put(p, scenario, i.name, { kind: 'retire', id: i.id })
}
export function connect(
  p: Project,
  scenario: string,
  source: string,
  target: string,
  type: string,
) {
  const view = projectAt(p, scenario)
  const a = view.items.find((i) => i.id === source),
    b = view.items.find((i) => i.id === target),
    r = p.rules.find((t) => t.id === type)
  if (!a || !b || !r || !allowed(r, a, b, view)) return false
  if (view.relations.some((l) => l.source === source && l.target === target && l.type === type))
    return false
  const relation = { id: uid(), source, target, type, label: '' }
  if (!scenario) p.relations.push(relation)
  else {
    const original = p.relations.find(
      (l) => l.source === source && l.target === target && l.type === type,
    )
    if (original) {
      const row = deltas(p, scenario).find(
        (x) => x.delta.kind === 'unlink' && x.delta.id === original.id,
      )
      if (row) p.saved = p.saved.filter((s) => s.id !== row.row.id)
    } else put(p, scenario, `${a.name} → ${b.name}`, { kind: 'link', relation })
  }
  return true
}
export function unlink(p: Project, scenario: string, r: Relation) {
  const added = deltas(p, scenario).find(
    (x) => x.delta.kind === 'link' && x.delta.relation.id === r.id,
  )
  if (added) p.saved = p.saved.filter((s) => s.id !== added.row.id)
  else
    put(p, scenario, p.rules.find((t) => t.id === r.type)?.name || 'Relación', {
      kind: 'unlink',
      id: r.id,
    })
}
export function discard(p: Project, scenario: string, id: string) {
  const rows = deltas(p, scenario)
  const delta = rows.find((r) => r.row.id === id)?.delta
  const drop = new Set([id])
  if (delta?.kind === 'add')
    for (const { row, delta: x } of rows) {
      if (
        ('id' in x && x.id === delta.item.id) ||
        (x.kind === 'link' && [x.relation.source, x.relation.target].includes(delta.item.id))
      )
        drop.add(row.id)
    }
  p.saved = p.saved.filter((s) => !drop.has(s.id))
}
export function overview(
  p: Project,
  start: string,
  direction: string,
  depth: number,
  type: string,
): Diagram {
  const hits = impact(p, start, direction, depth, type)
  const rows = new Map<number, number>()
  const d: Diagram = { id: 'network', name: 'Impacto', parent: '', places: [], links: [] }
  for (const h of hits) {
    if (!p.items.some((i) => i.id === h.id)) continue
    const y = rows.get(h.level) || 0
    d.places.push({ id: h.id, x: h.level * 330, y })
    rows.set(h.level, y + 155)
  }
  showLinks({ ...p, relations: p.relations.filter((r) => !type || r.type === type) }, d)
  return d
}
