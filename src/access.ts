export const names = {
  owner: 'Propietario',
  admin: 'Administrador',
  architect: 'Arquitecto',
  editor: 'Modelador',
  reviewer: 'Revisor',
  reader: 'Lector',
  guest: 'Sin acceso',
}
export type Role = keyof typeof names
export type Policy = { role: Role; folders: Record<string, Role> }
export const manage = (role: Role) => role === 'owner' || role === 'admin'
export const writeModel = (role: Role) => manage(role) || role === 'architect' || role === 'editor'
export const restricted = (policy?: Policy) =>
  !!policy && (!writeModel(policy.role) || Object.keys(policy.folders).length > 0)
export function resolve(
  role: Role,
  rules: { folder: string; role: Role; direct: number }[],
): Policy {
  if (manage(role)) return { role, folders: {} }
  const selected = new Map<string, (typeof rules)[number]>()
  const rank = Object.keys(names)
  for (const rule of rules) {
    const old = selected.get(rule.folder)
    if (
      !old ||
      rule.direct > old.direct ||
      (rule.direct === old.direct && rank.indexOf(rule.role) < rank.indexOf(old.role))
    )
      selected.set(rule.folder, rule)
  }
  const project = selected.get('')?.role || role
  selected.delete('')
  return {
    role: project,
    folders: Object.fromEntries([...selected].map(([id, r]) => [id, r.role])),
  }
}

// A package changes editing rights; reading is granted at whole-project scope.
type Row = {
  id: string
  folder?: string
  parent?: string
  source?: string
  target?: string
  category?: string
  data?: string
}
type Model = Record<string, unknown>
const tables = ['items', 'folders', 'diagrams', 'relations', 'saved']
function index(model: Model, table: string) {
  const rows = model[table] || {}
  return new Map<string, Row>(
    Array.isArray(rows) ? rows.map((r) => [r.id, r]) : Object.entries(rows),
  )
}
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
export function mayChange(policy: Policy, before: Model, after: Model) {
  if (!restricted(policy)) return true
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const key of keys) if (!tables.includes(key) && !same(before[key], after[key])) return false
  const old = new Map<string, Row>(),
    next = new Map<string, Row>()
  for (const table of ['items', 'folders', 'diagrams']) {
    for (const [id, row] of index(before, table)) old.set(id, row)
    for (const [id, row] of index(after, table)) next.set(id, row)
  }
  function role(id: string | undefined, rows: Map<string, Row>): Role {
    const seen = new Set<string>()
    while (id) {
      if (seen.has(id)) return 'guest'
      seen.add(id)
      if (Object.hasOwn(policy.folders, id)) return policy.folders[id]
      const row = rows.get(id)
      if (!row) return 'guest'
      id = row.folder ?? row.parent
    }
    return policy.role
  }
  for (const table of tables) {
    const a = index(before, table),
      b = index(after, table)
    for (const id of new Set([...a.keys(), ...b.keys()])) {
      const prev = a.get(id),
        current = b.get(id)
      if (same(prev, current)) continue
      if (table === 'saved') {
        if (
          prev ||
          !current?.category?.startsWith('comment:') ||
          typeof current.data !== 'string' ||
          !current.data.trim()
        )
          return false
        const target = current.category.slice(8)
        const access = role(target, old)
        if (!old.has(target) || (!writeModel(access) && access !== 'reviewer')) return false
        continue
      }
      for (const [row, rows] of [
        [prev, old],
        [current, next],
      ] as const) {
        if (!row) continue
        if (row.id !== id) return false
        if (table === 'relations') {
          if (
            !row.source ||
            !row.target ||
            !writeModel(role(row.source, rows)) ||
            !writeModel(role(row.target, rows))
          )
            return false
        } else if (!writeModel(role(id, rows))) return false
      }
      if (
        table === 'folders' &&
        Object.hasOwn(policy.folders, id) &&
        (!prev || !current || prev.parent !== current.parent)
      )
        return false
    }
  }
  return true
}
