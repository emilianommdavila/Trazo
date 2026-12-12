import { createItem, dimensions, type Project, type Diagram, type Item } from './model'
import { allowed, relate, showLinks } from './graph'

export type ConnectionSpec = {
  source: string
  type: string
  sourceHandle?: string | null
  targetHandle?: string | null
}
type Point = { x: number; y: number }
export function insert(
  p: Project,
  d: Diagram,
  key: string,
  point: Point,
  existing?: string,
  connection?: ConnectionSpec,
  image?: string,
) {
  const schema = p.schemas.find((s) => s.id === key)
  const item = existing
    ? p.items.find((i) => i.id === existing)
    : schema && createItem(p, schema, d.parent)
  if (!item) throw Error('La herramienta ya no está disponible.')
  if (image) item.image = image
  if (!d.places.some((n) => n.id === item.id)) {
    const [w, h] = dimensions(item)
    d.places.push({ id: item.id, x: point.x - w / 2, y: point.y - h / 2 })
    if (existing) showLinks(p, d)
  }
  if (connection) {
    const rule = p.rules.find((r) => r.id === connection.type)
    const source = p.items.find((i) => i.id === connection.source)
    if (!rule || !source || !allowed(rule, source, item, p) || !d.places.some((n) => n.id === source.id))
      throw Error('La relación no está permitida entre estos elementos.')
    const rel = relate(p, source.id, item.id, rule.id)
    if (!d.links.some((l) => l.id === rel.id)) {
      if (connection.sourceHandle && connection.targetHandle)
        d.links.push({
          ...rel,
          sourceHandle: connection.sourceHandle,
          targetHandle: connection.targetHandle,
        })
      else showLinks(p, d, rel.id)
    }
    if (existing) return { nodes: [] as string[], edge: rel.id }
  }
  return { nodes: [item.id] }
}
export function pattern(p: Project, d: Diagram, key: string, point: Point) {
  const nodes: string[] = []
  function add(type: string, x: number, y: number, from?: Item, rule = 'rule0', name?: string) {
    const result = insert(
      p,
      d,
      type,
      { x: point.x + x, y: point.y + y },
      undefined,
      from && { source: from.id, type: rule },
    )
    const item = p.items.find((i) => i.id === result.nodes[0])!
    if (name) item.name = name
    nodes.push(item.id)
    return item
  }
  if (key === 'flow') {
    const start = add('start', -240, 0)
    const decision = add('decision', 0, 0, start)
    add('task', 240, -85, decision, 'rule0', 'Aceptar')
    add('task', 240, 85, decision, 'rule0', 'Revisar')
  } else if (key === 'crud') {
    const entity = add('entity', -120, 0)
    ;['Crear', 'Consultar', 'Actualizar', 'Eliminar'].forEach((name, n) =>
      add('use', 130, (n - 1.5) * 115, entity, 'rule7', name),
    )
  } else if (key === 'coverage') {
    const test = add('test', -125, 0)
    add('requirement', 125, 0, test, 'rule4')
  }
  return { nodes }
}
