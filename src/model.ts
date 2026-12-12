import { get, getMany, setMany, delMany } from 'idb-keyval'
import { normalizeTree } from './hierarchy'
import { decode } from './scenario'
import { extraSchemas, extraRules, enterpriseFields } from './catalog'
import {
  Circle,
  RectangleHorizontal,
  Diamond,
  StickyNote,
  Type,
  Box,
  UserRound,
  CircleDot,
  CircleDashed,
} from 'lucide-react'
export const shapes = {
  task: ['Actividad', RectangleHorizontal],
  decision: ['Decisión', Diamond],
  start: ['Inicio', Circle],
  end: ['Fin', CircleDot],
  note: ['Nota', StickyNote],
  text: ['Texto', Type],
  entity: ['Clase', Box],
  actor: ['Actor', UserRound],
  use: ['Caso de uso', CircleDashed],
} as const
export type Kind = keyof typeof shapes
export const colors = [
  ['#8474f8', '#efecff', '#5b45da'],
  ['#5198f5', '#eaf3ff', '#266cd2'],
  ['#36bc94', '#e1f8ef', '#108561'],
  ['#edae37', '#fff4d9', '#af7106'],
  ['#f47e88', '#ffebed', '#cf4556'],
  ['#99a3b5', '#f1f4f8', '#556278'],
]
export type Item = {
  treeOrder?: number
  id: string
  name: string
  kind: Kind
  color: number
  description: string
  icon?: string
  width?: number
  height?: number
  image?: string
  code?: string
  template?: string
  folder?: string
  status?: string
  priority?: string
  owner?: string
  url?: string
  detail?: string
  composite?: boolean
  subprocess?: boolean
  [key: `field_${string}`]: string | undefined
}
export type Place = {
  id: string
  x: number
  y: number
  expanded?: boolean
  width?: number
  height?: number
  color?: number
  locked?: boolean
  representation?: string
  layer?: number
}
export type Link = {
  id: string
  source: string
  target: string
  sourceHandle: string
  targetHandle: string
  label: string
  bends?: string
}
export type Folder = { id: string; name: string; parent: string; treeOrder?: number }
export type Diagram = Folder & { places: Place[]; links: Link[]; palette?: string; grid?: number }
export type Relation = Pick<Link, 'id' | 'source' | 'target' | 'label'> & { type: string }
export type Schema = {
  base?: string
  stereotype?: string
  id: string
  name: string
  prefix: string
  kind: Kind
  color: number
  category?: string
  palettes?: string
  order?: number
  icon?: string
  width?: number
  height?: number
  description?: string
  blocked?: string
  status?: string
  priority?: string
}
export type Field = {
  id: string
  schema: string
  name: string
  type: string
  options: string
  required: boolean
}
export type Rule = {
  id: string
  name: string
  from: string
  to: string
  min?: number
  max?: number
}
export type FormDoc = {
  id: string
  name: string
  title: string
  intro: string
  body: string
  footer: string
}
export type Saved = { id: string; name: string; category: string; data: string }
export type Project = {
  id: string
  name: string
  folders: Folder[]
  diagrams: Diagram[]
  items: Item[]
  relations: Relation[]
  schemas: Schema[]
  fields: Field[]
  rules: Rule[]
  reports: FormDoc[]
  saved: Saved[]
}
export type Edit = (fn: (draft: Project) => void, key?: string) => void
export const statuses = ['Borrador', 'En revisión', 'Aprobado', 'Implementado', 'Validado']
export const priorities = ['Alta', 'Media', 'Baja']
export function defaults() {
  const schemas: Schema[] = [
    ...Object.entries(shapes).map(([id, [name]]) => ({
      id,
      name,
      prefix: (
        {
          task: 'ACT',
          decision: 'DEC',
          start: 'INI',
          end: 'FIN',
          note: 'NOT',
          text: 'TXT',
          entity: 'CL',
          actor: 'AC',
          use: 'CU',
        } as Record<string, string>
      )[id],
      kind: id as Kind,
      color: ['start', 'end'].includes(id) ? 2 : ['decision', 'note'].includes(id) ? 3 : 0,
    })),
    { id: 'requirement', name: 'Requerimiento funcional', prefix: 'RF', kind: 'task', color: 1 },
    { id: 'quality', name: 'Requerimiento no funcional', prefix: 'RNF', kind: 'task', color: 1 },
    { id: 'business', name: 'Regla de negocio', prefix: 'RN', kind: 'note', color: 3 },
    { id: 'test', name: 'Caso de prueba', prefix: 'CP', kind: 'task', color: 2 },
    { id: 'story', name: 'Historia de usuario', prefix: 'HU', kind: 'note', color: 0 },
    { id: 'component', name: 'Componente', prefix: 'CMP', kind: 'entity', color: 1 },
    ...extraSchemas.map((s) => ({ ...s })),
  ]
  const fields: Field[] = enterpriseFields.map((f) => ({ ...f }))
  for (const [schema, names] of Object.entries({
    requirement: ['Criterios de aceptación'],
    story: ['Criterios de aceptación'],
    business: ['Condición', 'Resultado'],
    use: [
      'Actores',
      'Precondiciones',
      'Flujo principal',
      'Flujos alternativos',
      'Excepciones',
      'Postcondiciones',
    ],
    test: ['Precondiciones', 'Pasos', 'Resultado esperado', 'Resultado obtenido'],
    entity: ['Atributos', 'Métodos'],
  }))
    names.forEach((name, index) =>
      fields.push({
        id: schema + index,
        schema,
        name,
        type: 'Área de texto',
        options: '',
        required: false,
      }),
    )
  const rules = [
    'Flujo',
    'Depende de',
    'Satisface',
    'Implementa',
    'Valida',
    'Incluye',
    'Extiende',
    'Asociación',
    'Generalización',
    'Composición',
    'Agregación',
  ].map((name, i) => ({ id: `rule${i}`, name, from: '', to: '' }))
  rules.push(...extraRules.map((r) => ({ ...r })))
  const reports: FormDoc[] = [
    {
      id: 'spec',
      name: 'Especificación funcional',
      title: '{{proyecto}} · Especificación funcional',
      intro: 'Fecha: {{fecha}} · {{cantidad}} elementos',
      body: '{{codigo}} · {{nombre}}\n{{tipo}} · {{estado}} · Prioridad: {{prioridad}}\n{{descripcion}}\n{{campos}}\nRelaciones: {{relaciones}}\nDiagramas: {{diagramas}}',
      footer: '{{proyecto}} · Trazo',
    },
  ]
  return { schemas, fields, rules, reports, relations: [] as Relation[], saved: [] as Saved[] }
}
export const typeOf = (item: Item) => item.template || item.kind
export const schemaOf = (p: Project, item: Item) => p.schemas.find((s) => s.id === typeOf(item))!
export function nextCode(p: Project, prefix: string) {
  let max = 0
  for (const item of p.items)
    if (item.code?.startsWith(prefix + '-'))
      max = Math.max(max, parseInt(item.code.slice(prefix.length + 1)) || 0)
  return prefix + '-' + String(max + 1).padStart(3, '0')
}
export function upgrade(p: Project) {
  if (!p.schemas) {
    Object.assign(p, defaults())
    for (const d of p.diagrams)
      for (const { id, source, target, label } of d.links)
        p.relations.push({ id, source, target, label, type: 'rule0' })
  }
  const types = new Set(p.schemas.map((s) => s.id)),
    rules = new Set(p.rules.map((r) => r.id))
  for (const s of extraSchemas) if (!types.has(s.id)) p.schemas.push({ ...s })
  for (const r of extraRules) if (!rules.has(r.id)) p.rules.push({ ...r })
  const fieldIds = new Set(p.fields.map((f) => f.id))
  for (const f of enterpriseFields) if (!fieldIds.has(f.id)) p.fields.push({ ...f })
  const used = new Set<string>()
  const ordered = p.items.every((i) => !i.code)
    ? p.items
    : [...p.items].sort((a, b) => a.id.localeCompare(b.id))
  for (const i of ordered) {
    if (i.folder === undefined) {
      i.folder =
        p.diagrams.find((v) => v.parent && v.places.some((n) => n.id === i.id))?.parent || ''
    }
    if (!i.code) i.code = nextCode(p, schemaOf(p, i).prefix)
    if (used.has(i.code)) i.code += '-' + i.id
    used.add(i.code)
  }
  normalizeTree(p)
  return p
}
// randomUUID is not exposed on plain HTTP when joining over Wi-Fi.
export const uid = () => {
  if (crypto.randomUUID) return crypto.randomUUID()
  const data = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(data, (n) => n.toString(16).padStart(2, '0')).join('')
}
export function size(kind: Kind) {
  switch (kind) {
    case 'decision':
      return [152, 106]
    case 'start':
    case 'end':
      return [112, 44]
    case 'entity':
    case 'note':
      return [190, 100]
    default:
      return [196, 56]
  }
}
export function dimensions(s: Pick<Item, 'kind' | 'width' | 'height'>) {
  const [w, h] = size(s.kind)
  return [s.width || w, s.height || h]
}
export function represented(item: Item, place: Place): Item {
  return {
    ...item,
    width: place.width ?? item.width,
    height: place.height ?? item.height,
    color: place.color ?? item.color,
  }
}
export function createItem(p: Project, s: Schema, folder: string, name = s.name, id = uid()) {
  const item: Item = {
    id,
    template: s.id,
    kind: s.kind,
    name,
    folder,
    code: nextCode(p, s.prefix),
    color: s.color,
    description: s.description || '',
  }
  if (s.icon) item.icon = s.icon
  if (s.width) item.width = s.width
  if (s.height) item.height = s.height
  if (s.status) item.status = s.status
  if (s.priority) item.priority = s.priority
  p.items.push(item)
  return item
}
export function empty(name: string): Project {
  const folder = { id: uid(), name: 'Diagramas', parent: '' }
  return {
    ...defaults(),
    id: uid(),
    name,
    folders: [folder],
    diagrams: [{ id: uid(), name: 'Diagrama 1', parent: folder.id, places: [], links: [] }],
    items: [],
  }
}
export function demo() {
  const p = empty('Tienda online')
  const d = p.diagrams[0]
  d.name = 'Flujo de compra'
  const add = (
    name: string,
    kind: Kind,
    color: number,
    cx: number,
    y: number,
    icon?: string,
    description = '',
  ) => {
    const id = uid()
    p.items.push({ id, name, kind, color, icon, description })
    d.places.push({ id, x: cx - size(kind)[0] / 2, y })
    return id
  }
  const start = add('Inicio', 'start', 2, 0, 0)
  const cart = add('Revisar carrito', 'task', 0, 0, 88, 'cart')
  const pay = add(
    'Procesar pago',
    'task',
    0,
    0,
    190,
    'pay',
    'Validar los datos de pago y procesar la transacción con el proveedor.',
  )
  const check = add('¿Pago aprobado?', 'decision', 3, 0, 294)
  const order = add('Confirmar pedido', 'task', 1, -166, 462, 'order')
  const error = add('Pago rechazado', 'task', 4, 166, 462, 'error')
  const end = add('Fin', 'end', 2, -166, 564)
  const link = (source: string, target: string, sourceHandle = 'b', label = '') => ({
    id: uid(),
    source,
    target,
    sourceHandle,
    targetHandle: 't',
    label,
  })
  d.links = [
    link(start, cart),
    link(cart, pay),
    link(pay, check),
    link(check, order, 'l', 'Sí'),
    link(check, error, 'r', 'No'),
    link(order, end),
  ]
  const ship = uid()
  p.items.push({ id: ship, name: 'Preparar envío', kind: 'task', color: 1, description: '' })
  p.diagrams.push({
    ...d,
    id: uid(),
    name: 'Gestión de pedidos',
    places: [pay, order, ship].map((id, i) => ({ id, x: 0, y: i * 140 })),
    links: [link(pay, order), link(order, ship)],
  })
  for (const view of p.diagrams)
    for (const { id, source, target, label } of view.links)
      p.relations.push({ id, source, target, label, type: 'rule0' })
  return upgrade(p)
}
export type Workspace = { projects: Project[]; active: string }
type Index = { ids: string[]; active: string }
const indexKey = 'trazo-index-v1'
const projectKey = (id: string) => `trazo-project:${id}`
let saved: Workspace | undefined
let pending = Promise.resolve()
export const repository = {
  async load(): Promise<Workspace> {
    const index = await get<Index>(indexKey)
    if (index) {
      const projects = await getMany<Project>(index.ids.map(projectKey))
      if (!projects.every((p) => p !== undefined) || !index.ids.includes(index.active))
        throw Error('Índice incompleto')
      saved = { projects: projects.map(upgrade), active: index.active }
      return saved
    }
    const project = demo()
    return { projects: [project], active: project.id }
  },
  save(data: Workspace) {
    const write = pending.then(() => saveChanges(data))
    pending = write.catch(() => {})
    return write
  },
}
async function saveChanges(data: Workspace) {
  const ids = data.projects.map((p) => p.id)
  const writes: [string, Project | Index][] = data.projects
    .filter((p) => !saved?.projects.includes(p))
    .map((p) => [projectKey(p.id), p])
  const removed = saved?.projects.filter((p) => !ids.includes(p.id)) || []
  if (saved?.active !== data.active || removed.length)
    writes.push([indexKey, { ids, active: data.active }])
  if (writes.length) await setMany(writes)
  saved = data
  if (removed.length) await delMany(removed.map((p) => projectKey(p.id)))
}
export function importProject(raw: string) {
  const p: Project = JSON.parse(raw)
  const ids = new Set<string>()
  function unique(id: string) {
    if (typeof id !== 'string' || !id || ids.has(id)) throw Error()
    ids.add(id)
  }
  function strings(...values: string[]) {
    if (values.some((v) => typeof v !== 'string')) throw Error()
  }
  strings(p.name)
  if (
    !Array.isArray(p.items) ||
    !Array.isArray(p.folders) ||
    !Array.isArray(p.diagrams) ||
    !p.diagrams.length
  )
    throw Error()
  for (const i of p.items) {
    unique(i.id)
    strings(i.name, i.description)
    if (
      i.image !== undefined &&
      (typeof i.image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(i.image))
    )
      throw Error()
    for (const n of [i.width, i.height])
      if (n !== undefined && (!Number.isFinite(n) || n < 1 || n > 1500)) throw Error()
    if (!Object.hasOwn(shapes, i.kind) || !Number.isInteger(i.color) || !colors[i.color])
      throw Error()
  }
  for (const f of [...p.folders, ...p.diagrams]) {
    unique(f.id)
    strings(f.name, f.parent)
  }
  for (const n of [...p.folders, ...p.diagrams, ...p.items])
    if (n.treeOrder !== undefined && !Number.isFinite(n.treeOrder)) throw Error()
  normalizeTree(p, true)
  for (const d of p.diagrams) {
    if (d.grid !== undefined && ![0, 8, 16, 24, 32].includes(d.grid)) throw Error()
    const placed = new Set<string>()
    const shown = new Set<string>()
    if (!Array.isArray(d.places) || !Array.isArray(d.links)) throw Error()
    for (const n of d.places) {
      for (const value of [n.width, n.height])
        if (value !== undefined && (!Number.isFinite(value) || value < 1 || value > 1500))
          throw Error()
      if (n.color !== undefined && (!Number.isInteger(n.color) || !colors[n.color])) throw Error()
      if (n.layer !== undefined && !Number.isFinite(n.layer)) throw Error()
      if (
        placed.has(n.id) ||
        !p.items.some((i) => i.id === n.id) ||
        !Number.isFinite(n.x) ||
        !Number.isFinite(n.y)
      )
        throw Error()
      placed.add(n.id)
    }
    for (const e of d.links) {
      if (e.bends !== undefined) {
        const points = JSON.parse(e.bends)
        if (
          !Array.isArray(points) ||
          !points.length ||
          points.some((pt) => !Number.isFinite(pt.x) || !Number.isFinite(pt.y))
        )
          throw Error()
      }
      if (shown.has(e.id)) throw Error()
      shown.add(e.id)
      if (!p.schemas) unique(e.id)
      strings(e.label)
      if (
        !placed.has(e.source) ||
        !placed.has(e.target) ||
        ![e.sourceHandle, e.targetHandle].every((h) => ['l', 'r', 't', 'b'].includes(h))
      )
        throw Error()
    }
  }
  p.id = uid()
  upgrade(p)
  for (const list of [p.rules, p.schemas, p.fields, p.reports, p.saved, p.relations]) {
    if (!Array.isArray(list) || new Set(list.map((x) => x.id)).size !== list.length) throw Error()
    for (const row of list) strings(row.id)
  }
  for (const s of p.schemas) {
    strings(s.base ?? '', s.stereotype ?? '')
    const path = new Set([s.id])
    let parent = s.base
    while (parent) {
      const schema = p.schemas.find((t) => t.id === parent)
      if (!schema || path.has(parent)) throw Error()
      path.add(parent)
      parent = schema.base
    }
    strings(s.name, s.prefix)
    for (const value of [
      s.category,
      s.palettes,
      s.icon,
      s.blocked,
      s.description,
      s.status,
      s.priority,
    ])
      if (value !== undefined) strings(value)
    for (const n of [s.width, s.height])
      if (n !== undefined && (!Number.isFinite(n) || n < 1 || n > 1500)) throw Error()
    if (s.order !== undefined && !Number.isFinite(s.order)) throw Error()
    if (!Object.hasOwn(shapes, s.kind) || !Number.isInteger(s.color) || !colors[s.color])
      throw Error()
  }
  for (const kind of Object.keys(shapes)) if (!p.schemas.some((s) => s.id === kind)) throw Error()
  if (
    !p.reports.length ||
    !p.schemas.some((s) => s.id === 'requirement') ||
    !p.rules.some((r) => r.id === 'rule0')
  )
    throw Error()
  for (const i of p.items) {
    if (!schemaOf(p, i)) throw Error()
    strings(i.code!, i.owner ?? '', i.priority ?? '', i.status ?? '', i.url ?? '', i.template ?? '')
    for (const [key, value] of Object.entries(i))
      if (key.startsWith('field_') && typeof value !== 'string') throw Error()
  }
  for (const f of p.fields) strings(f.name, f.type, f.schema, f.options)
  for (const rule of p.rules) {
    strings(rule.name, rule.from, rule.to)
    for (const n of [rule.min, rule.max])
      if (n !== undefined && (!Number.isInteger(n) || n < 0)) throw Error()
  }
  for (const r of p.reports) strings(r.name, r.title, r.intro, r.body, r.footer)
  for (const s of p.saved) {
    strings(s.name, s.category, s.data)
    if (s.category.startsWith('ea.delta:')) decode(s)
    if (s.category.startsWith('ea.phase:') || s.category === 'ea.query') {
      const data = JSON.parse(s.data)
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error()
      if (s.category === 'ea.query') {
        strings(data.start, data.direction, data.type)
        if (!Number.isInteger(data.depth) || data.depth < 1 || data.depth > 10) throw Error()
      }
    }
    if (s.category === 'activity') {
      const event = JSON.parse(s.data)
      if (!Array.isArray(event.ids) || !Array.isArray(event.lines)) throw Error()
      strings(event.date, event.author, ...event.lines, ...event.ids)
    }
    if (s.category.startsWith('section:') || ['matrix', 'query'].includes(s.category)) {
      const filter = JSON.parse(s.data)
      if (!filter || typeof filter !== 'object' || Array.isArray(filter)) throw Error()
      if (s.category === 'query') strings(filter.text)
    }
  }
  for (const r of p.relations) {
    strings(r.label, r.type)
    if (
      !p.items.some((i) => i.id === r.source) ||
      !p.items.some((i) => i.id === r.target) ||
      !p.rules.some((rule) => rule.id === r.type)
    )
      throw Error()
  }
  for (const view of p.diagrams)
    for (const l of view.links)
      if (!p.relations.some((r) => r.id === l.id && r.source === l.source && r.target === l.target))
        throw Error()
  return p
}
