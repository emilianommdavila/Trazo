import { useState } from 'react'
import { produce } from 'immer'
import { type Project, type Item, type Edit, uid } from './model'
import { label } from './graph'
const groups = {
  items: 'Elemento',
  relations: 'Relación',
  diagrams: 'Diagrama',
  folders: 'Carpeta',
  fields: 'Campo',
  schemas: 'Tipo',
  rules: 'Regla',
  reports: 'Documento',
}
const properties: Record<string, string> = {
  name: 'Nombre',
  description: 'Descripción',
  type: 'Tipo',
  label: 'Etiqueta',
  status: 'Estado',
  priority: 'Prioridad',
  owner: 'Responsable',
  url: 'Referencia',
  folder: 'Carpeta',
  parent: 'Contenedor',
  treeOrder: 'Orden en el explorador',
  places: 'Posiciones',
  links: 'Conexiones',
  color: 'Color',
  body: 'Contenido',
}
type EventData = { date: string; author: string; ids: string[]; lines: string[] }

// Record one logical edit per undo group. Positions and collections are
// summarized so moving one node never copies the diagram into the log.
export function record(before: Project, after: Project, author: string, group: string) {
  if (before === after) return before
  const lines: string[] = []
  const ids = new Set<string>()
  if (before.name !== after.name) lines.push(`Proyecto: ${before.name} → ${after.name}`)
  if (before.saved !== after.saved) {
    const old = new Map(
      before.saved.filter((s) => s.category.startsWith('ea.')).map((s) => [s.id, s]),
    )
    for (const row of after.saved) {
      if (!row.category.startsWith('ea.')) continue
      if (old.get(row.id) !== row)
        lines.push(`Arquitectura · ${row.name} · ${old.has(row.id) ? 'Actualización' : 'Creación'}`)
      old.delete(row.id)
    }
    for (const row of old.values()) lines.push(`Arquitectura · ${row.name} · Eliminación`)
  }
  for (const key of Object.keys(groups) as (keyof typeof groups)[]) {
    if (before[key] === after[key]) continue
    const old = new Map(before[key].map((x) => [x.id, x] as const))
    const current = new Map(after[key].map((x) => [x.id, x] as const))
    for (const id of new Set([...old.keys(), ...current.keys()])) {
      const a = old.get(id),
        b = current.get(id)
      if (a === b) continue
      ids.add(id)
      const row = b || a!
      let name = groups[key] + ': '
      if ('source' in row) {
        ids.add(row.source)
        ids.add(row.target)
        const text = (id: string) =>
          after.items.find((i) => i.id === id)?.code || before.items.find((i) => i.id === id)?.code
        name += `${text(row.source)} → ${text(row.target)}`
      } else name += 'code' in row ? label(row) : row.name
      if (!a || !b) lines.push(`${name} · ${a ? 'Eliminación' : 'Creación'}`)
      else
        for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
          const prev = Reflect.get(a, field),
            next = Reflect.get(b, field)
          if (prev === next) continue
          const title =
            properties[field] || after.fields.find((f) => `field_${f.id}` === field)?.name || field
          const display = (v: unknown) => String(v ?? '—').slice(0, 240)
          lines.push(
            `${name} · ${title}${Array.isArray(next) ? '' : `: ${display(prev)} → ${display(next)}`}`,
          )
        }
    }
  }
  if (!lines.length) return after
  const entry: EventData = {
    date: new Date().toISOString(),
    author,
    ids: [...ids],
    lines: lines.slice(0, 100),
  }
  return produce(after, (draft) => {
    const last = draft.saved.find((s) => s.id === group)
    if (last?.id === group) {
      const event = JSON.parse(last.data) as EventData
      const first = event.lines[0].split(' → ')[0]
      entry.lines = [`${first} → ${entry.lines[0].split(' → ').at(-1)}`]
      last.data = JSON.stringify(entry)
      return
    }
    draft.saved.push({ id: group, category: 'activity', name: author, data: JSON.stringify(entry) })
    const stale = new Set(
      draft.saved
        .filter((s) => s.category === 'activity')
        .slice(0, -300)
        .map((s) => s.id),
    )
    if (stale.size) draft.saved = draft.saved.filter((s) => !stale.has(s.id))
  })
}
export function History({ p, i }: { p: Project; i?: Item }) {
  const events = p.saved
    .filter((s) => s.category === 'activity')
    .map((s) => JSON.parse(s.data) as EventData)
    .filter((e) => !i || e.ids.includes(i.id))
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    <details className="activity">
      <summary>Actividad reciente ({events.length})</summary>
      {events.map((e, n) => (
        <div key={n}>
          <b>
            {e.author} · {new Date(e.date).toLocaleString()}
          </b>
          {e.lines.map((line, k) => (
            <p key={k}>{line}</p>
          ))}
        </div>
      ))}
    </details>
  )
}
export function Discussion({
  p,
  i,
  edit,
  author,
}: {
  p: Project
  i: Item
  edit: Edit
  author: string
}) {
  const [text, set] = useState('')
  const category = 'comment:' + i.id
  return (
    <>
      <History p={p} i={i} />
      <details>
        <summary>Comentarios</summary>
        {p.saved
          .filter((s) => s.category === category)
          .map((s) => (
            <div key={s.id}>
              <b>{s.name}</b>
              <p>{s.data}</p>
            </div>
          ))}
        <textarea
          placeholder="Escribí un comentario"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={!text.trim()}
          onClick={() => {
            edit((a) =>
              a.saved.push({
                id: uid(),
                category,
                name: author + ' · ' + new Date().toLocaleString(),
                data: text.trim(),
              }),
            )
            set('')
          }}
        >
          Comentar
        </button>
      </details>
    </>
  )
}
