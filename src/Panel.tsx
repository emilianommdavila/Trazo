import { useState, type ReactNode } from 'react'
import { ArrowRight, Plus, Trash2, Workflow, Search, FileDown, Save } from 'lucide-react'
import {
  type Project,
  type Item,
  type Diagram,
  type Edit,
  type Field,
  type Kind,
  uid,
  typeOf,
  schemaOf,
  priorities,
  statuses,
  shapes,
  createItem,
} from './model'
import {
  allowed,
  erase,
  impact,
  insertRelated,
  issues,
  label,
  relate,
  showLinks,
  fieldsOf,
  lineage,
} from './graph'
import { Architecture } from './Architecture'
import { enterpriseFields } from './catalog'
import { Reports, exportSheet, Versions } from './Reports'
import { ImportRows, Scenario } from './Exchange'
import { Discussion } from './History'
import { Library } from './Library'
import { ToolSettings } from './Toolbox'
import { hierarchy } from './hierarchy'

export const sections = [
  'Modelo',
  'Arquitectura',
  'Especificaciones',
  'Trazabilidad',
  'Matriz',
  'Plantillas',
  'Biblioteca',
  'Reportes',
  'Indicadores',
  'Versiones',
] as const
export type Section = (typeof sections)[number]
export type Props = {
  author: string
  section: Section
  project: Project
  diagram: Diagram
  selected?: Item
  edit: Edit
  insert?: (p: Project) => void
  choose: (id: string) => void
  go: (s: Section) => void
  open: (view: string, item?: string) => void
}
export function options(values: string[]) {
  return values.map((v) => <option key={v}>{v}</option>)
}
export function types(p: Project, all = true) {
  return (
    <>
      {all && <option value="">Todos los tipos</option>}
      {p.schemas.map((s) => (
        <option value={s.id} key={s.id}>
          {s.name}
        </option>
      ))}
    </>
  )
}
function control(f: Field, value: string, set: (s: string) => void) {
  if (f.type === 'Área de texto')
    return <textarea value={value} onChange={(e) => set(e.target.value)} />
  if (f.type === 'Lista' || f.type === 'Sí / No')
    return (
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">Sin definir</option>
        {options(
          f.type === 'Lista'
            ? f.options
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : ['Sí', 'No'],
        )}
      </select>
    )
  return (
    <input
      type={f.type === 'Fecha' ? 'date' : f.type === 'Número' ? 'number' : 'text'}
      value={value}
      onChange={(e) => set(e.target.value)}
    />
  )
}
export function Properties({
  p,
  i,
  update,
}: {
  p: Project
  i: Item
  update: (patch: Partial<Item>, key?: string) => void
}) {
  const h = hierarchy(p)
  return (
    <div className="fields">
      <label>
        Estado
        <select
          value={i.status || statuses[0]}
          onChange={(e) => update({ status: e.target.value })}
        >
          {options(statuses)}
        </select>
      </label>
      <label>
        Prioridad
        <select
          value={i.priority || 'Media'}
          onChange={(e) => update({ priority: e.target.value })}
        >
          {options(priorities)}
        </select>
      </label>
      <label>
        Responsable
        <input value={i.owner || ''} onChange={(e) => update({ owner: e.target.value }, 'owner')} />
      </label>
      <label>
        Contenedor
        <select value={i.folder || ''} onChange={(e) => update({ folder: e.target.value })}>
          <option value="">Raíz del proyecto</option>
          {[...h.index.values()]
            .filter((f) => h.canMove(i.id, f.id))
            .map((f) => (
              <option key={f.id} value={f.id}>
                {h
                  .path(f.id)
                  .map((n) => n.name)
                  .join(' › ')}
              </option>
            ))}
        </select>
      </label>
      <label>
        Diagrama interno
        <select value={i.detail || ''} onChange={(e) => update({ detail: e.target.value })}>
          <option value="">Automático</option>
          {p.diagrams
            .filter((d) => !d.places.some((n) => n.id === i.id))
            .map((d) => (
              <option value={d.id} key={d.id}>
                {d.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Referencia externa
        <input
          type="url"
          value={i.url || ''}
          placeholder="https://"
          onChange={(e) => update({ url: e.target.value }, 'url')}
        />
      </label>
      {i.url && /^https?:\/\//i.test(i.url) && (
        <a href={i.url} target="_blank" rel="noreferrer">
          Abrir referencia ↗
        </a>
      )}
      {fieldsOf(p, i).map((f) => {
        const key = `field_${f.id}` as const
        return (
          <label key={f.id}>
            {f.name}
            {f.required ? ' *' : ''}
            {control(f, i[key] || '', (v) => update({ [key]: v }, key))}
          </label>
        )
      })}
    </div>
  )
}
function SavedFilters({
  p,
  edit,
  category,
  data,
  load,
}: {
  p: Project
  edit: Edit
  category: string
  data: string
  load: (s: string) => void
}) {
  const list = p.saved.filter((s) => s.category === category)
  return (
    <>
      <button
        title="Guardar configuración"
        onClick={() => {
          const name = prompt('Nombre de la configuración')?.trim()
          if (name) edit((a) => a.saved.push({ id: uid(), name, category, data }))
        }}
      >
        <Save />
        Guardar vista
      </button>
      {!!list.length && (
        <select
          aria-label="Vistas guardadas"
          value=""
          onChange={(e) => load(list.find((s) => s.id === e.target.value)!.data)}
        >
          <option value="" disabled>
            Vistas guardadas
          </option>
          {list.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}
    </>
  )
}
function Specifications({
  project: p,
  selected: i,
  choose,
  go,
  open,
  diagram,
  edit,
  author,
}: Props) {
  const [filter, set] = useState({
    text: '',
    type: '',
    status: '',
    priority: '',
    folder: '',
    issue: '',
  })
  const [schema, setSchema] = useState('requirement')
  const [name, setName] = useState('')
  const [checked, check] = useState<string[]>([])
  const h = hierarchy(p)
  const list = p.items.filter(
    (item) =>
      (!filter.type || typeOf(item) === filter.type) &&
      (!filter.status || (item.status || statuses[0]) === filter.status) &&
      (!filter.priority || (item.priority || 'Media') === filter.priority) &&
      (!filter.folder || h.path(item.folder || '').some((n) => n.id === filter.folder)) &&
      (!filter.issue || issues(p, item).includes(filter.issue)) &&
      Object.values(item).join(' ').toLowerCase().includes(filter.text.toLowerCase()),
  )
  function update(patch: Partial<Item>, key = '') {
    if (i)
      edit(
        (a) =>
          Object.assign(
            a.items.find((x) => x.id === i.id)!,
            patch,
          ),
        key && i.id + key,
      )
  }
  return (
    <>
      <form
        className="bar"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          const s = p.schemas.find((t) => t.id === schema)!
          const id = uid()
          edit((a) => {
            createItem(a, s, filter.folder || diagram.parent, name.trim(), id)
          })
          choose(id)
          setName('')
        }}
      >
        <select
          aria-label="Tipo de nuevo elemento"
          value={schema}
          onChange={(e) => setSchema(e.target.value)}
        >
          {types(p, false)}
        </select>
        <input
          required
          placeholder="Nombre del elemento"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="primary">
          <Plus />
          Crear elemento
        </button>
        <button type="button" onClick={() => go('Plantillas')}>
          Editar tipos
        </button>
      </form>
      <div className="bar">
        <Search size={16} />
        <input
          value={filter.text}
          onChange={(e) => set({ ...filter, text: e.target.value })}
          placeholder="Buscar por cualquier campo"
        />
        <select
          aria-label="Filtrar por tipo"
          value={filter.type}
          onChange={(e) => set({ ...filter, type: e.target.value })}
        >
          {types(p)}
        </select>
        <select value={filter.status} onChange={(e) => set({ ...filter, status: e.target.value })}>
          <option value="">Todos los estados</option>
          {options(statuses)}
        </select>
        <select
          value={filter.priority}
          onChange={(e) => set({ ...filter, priority: e.target.value })}
        >
          <option value="">Prioridad</option>
          {options(priorities)}
        </select>
        <select value={filter.folder} onChange={(e) => set({ ...filter, folder: e.target.value })}>
          <option value="">Paquetes</option>
          {p.folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <select value={filter.issue} onChange={(e) => set({ ...filter, issue: e.target.value })}>
          <option value="">Calidad</option>
          {options(['Sin relaciones', 'Sin descripción', 'Sin diagrama', 'Posible duplicado'])}
        </select>
        <SavedFilters
          category="query"
          p={p}
          edit={edit}
          data={JSON.stringify(filter)}
          load={(raw) => set(JSON.parse(raw))}
        />
        <button
          onClick={() =>
            exportSheet('Elementos', [
              ['Código', 'Nombre', 'Tipo', 'Descripción', 'Estado', 'Prioridad', 'Responsable'],
              ...list.map((x) => [
                x.code!,
                x.name,
                schemaOf(p, x).name,
                x.description,
                x.status || statuses[0],
                x.priority || 'Media',
                x.owner || '',
              ]),
            ])
          }
        >
          <FileDown />
          Excel
        </button>
        <ImportRows p={p} edit={edit} schema={schema} folder={filter.folder || diagram.parent} />
      </div>
      {checked.length > 0 && (
        <div className="bar">
          {checked.length} seleccionados
          <select
            value=""
            onChange={(e) => {
              edit((a) => {
                for (const x of a.items) if (checked.includes(x.id)) x.status = e.target.value
              })
              check([])
            }}
          >
            <option disabled value="">
              Asignar estado
            </option>
            {options(statuses)}
          </select>
          <button
            onClick={() => {
              edit((a) =>
                insertRelated(
                  a,
                  a.diagrams.find((d) => d.id === diagram.id)!,
                  checked.map((id) => ({ id, level: 0 })),
                ),
              )
              open(diagram.id)
            }}
          >
            Insertar en {diagram.name}
          </button>
          <button onClick={() => check([])}>Cancelar</button>
        </div>
      )}
      <div className="split">
        <div className="gridbox">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos"
                    checked={!!list.length && list.every((x) => checked.includes(x.id))}
                    onChange={(e) => check(e.target.checked ? list.map((x) => x.id) : [])}
                  />
                </th>
                {['Código', 'Elemento', 'Tipo', 'Estado', 'Prioridad', 'Responsable'].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id} className={x === i ? 'focusRow' : ''} onClick={() => choose(x.id)}>
                  <td>
                    <input
                      type="checkbox"
                      checked={checked.includes(x.id)}
                      onChange={(e) =>
                        check(
                          e.target.checked ? [...checked, x.id] : checked.filter((k) => k !== x.id),
                        )
                      }
                    />
                  </td>
                  <td className="purple">{x.code}</td>
                  <td>{x.name}</td>
                  <td>{schemaOf(p, x).name}</td>
                  <td>{x.status || statuses[0]}</td>
                  <td>{x.priority || 'Media'}</td>
                  <td>{x.owner || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p>Sin resultados. Creá un elemento o ajustá los filtros.</p>}
        </div>
        <div className="paper">
          {i ? (
            <>
              <h3>
                {i.code} · {schemaOf(p, i).name}
              </h3>
              <div className="bar">
                <button onClick={() => go('Trazabilidad')}>
                  <Workflow />
                  Trazabilidad
                </button>
                <button
                  onClick={() => {
                    edit((a) =>
                      insertRelated(
                        a,
                        a.diagrams.find((d) => d.id === diagram.id)!,
                        [{ id: i.id, level: 0 }],
                      ),
                    )
                    open(diagram.id, i.id)
                  }}
                >
                  Ver en lienzo
                </button>
              </div>
              <label>
                Nombre
                <input value={i.name} onChange={(e) => update({ name: e.target.value }, 'name')} />
              </label>
              <label>
                Descripción
                <textarea
                  value={i.description}
                  onChange={(e) => update({ description: e.target.value }, 'desc')}
                />
              </label>
              <Properties p={p} i={i} update={update} />
              {typeOf(i) === 'use' && <Scenario i={i} edit={edit} choose={choose} open={open} />}
              <Discussion key={i.id} p={p} i={i} edit={edit} author={author} />
              <p>{issues(p, i).join(' · ')}</p>
            </>
          ) : (
            <p>Seleccioná una fila para editar su ficha.</p>
          )}
        </div>
      </div>
    </>
  )
}
function Trace({ project: p, diagram, selected, edit, choose, open, go }: Props) {
  const [direction, dir] = useState('both'),
    [depth, levels] = useState('3'),
    [type, rule] = useState(''),
    [create, setCreate] = useState('rule2'),
    [target, to] = useState('')
  const start = selected || p.items[0]
  if (!start)
    return <button onClick={() => go('Especificaciones')}>Creá elementos para comenzar →</button>
  const byId = new Map(p.items.map((i) => [i.id, i]))
  const hits = impact(p, start.id, direction, Number(depth), type)
  const involved = new Set(hits.map((h) => h.id))
  const views = p.diagrams.filter((v) => v.places.some((n) => involved.has(n.id)))
  const direct = p.relations.filter((r) => r.target === start.id || r.source === start.id)
  const chosen = p.rules.find((r) => r.id === create) || p.rules[0]
  const candidates = p.items.filter((i) => allowed(chosen, start, i, p))
  const destination = candidates.find((i) => i.id === target) || candidates[0]
  const ruleOptions = p.rules.map((r) => (
    <option key={r.id} value={r.id}>
      {r.name}
    </option>
  ))
  const ruleName = (id: string) => p.rules.find((t) => t.id === id)?.name || ''
  const rows = hits
    .slice(1)
    .map((h) => [
      String(h.level),
      label(byId.get(h.previous!)!),
      h.via!.source === h.previous ? '→' : '←',
      ruleName(h.via!.type),
      label(byId.get(h.id)!),
    ])
  return (
    <>
      <div className="bar">
        <select
          aria-label="Elemento de origen"
          value={start.id}
          onChange={(e) => choose(e.target.value)}
        >
          {p.items.map((i) => (
            <option key={i.id} value={i.id}>
              {label(i)}
            </option>
          ))}
        </select>
        <select value={direction} onChange={(e) => dir(e.target.value)}>
          <option value="both">Ambas direcciones</option>
          <option value="out">Salientes</option>
          <option value="in">Entrantes</option>
        </select>
        <select value={depth} onChange={(e) => levels(e.target.value)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              Profundidad {n}
            </option>
          ))}
          <option value="Infinity">Todos los niveles</option>
        </select>
        <select value={type} onChange={(e) => rule(e.target.value)}>
          <option value="">Todas las relaciones</option>
          {ruleOptions}
        </select>
        <button
          onClick={() =>
            exportSheet('Impacto', [['Nivel', 'Desde', 'Sentido', 'Relación', 'Elemento'], ...rows])
          }
        >
          <FileDown />
          Excel
        </button>
      </div>
      <div className="metrics">
        {[
          ['Relacionados', hits.length - 1],
          ['Directos', hits.filter((h) => h.level === 1).length],
          ['Indirectos', hits.filter((h) => h.level > 1).length],
          ['Diagramas afectados', views.length],
        ].map(([k, n]) => (
          <div key={k}>
            {k}
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <div className="split">
        <div className="paper">
          <h2>{label(start)}</h2>
          <p>
            {hierarchy(p)
              .path(start.id)
              .map((n) => n.name)
              .join(' › ')}
          </p>
          <p>{start.description}</p>
          <div className="bar">
            <button
              className="primary"
              onClick={() => {
                const view: Diagram = {
                  id: uid(),
                  name: `Impacto · ${start.code}`,
                  parent: diagram.parent,
                  links: [],
                  places: [],
                }
                insertRelated(p, view, hits)
                edit((a) => a.diagrams.push(view))
                open(view.id, start.id)
              }}
            >
              <Workflow />
              Generar diagrama
            </button>
            <button
              onClick={() => {
                edit((a) =>
                  insertRelated(
                    a,
                    a.diagrams.find((v) => v.id === diagram.id)!,
                    hits,
                  ),
                )
                open(diagram.id, start.id)
              }}
            >
              Insertar en {diagram.name}
            </button>
          </div>
          <h3>Rutas de impacto · primer camino por elemento</h3>
          {!rows.length && <p>No hay dependencias con estos filtros.</p>}
          {rows.map(([level, from, arrow, relation, dest], n) => (
            <button
              className="route"
              key={hits[n + 1].id}
              style={{ marginLeft: Math.min(Number(level) - 1, 8) * 14 }}
              onClick={() => choose(hits[n + 1].id)}
            >
              <small>{level}</small>
              {from}{' '}
              <span>
                {arrow} {relation}
              </span>
              <b>{dest}</b>
            </button>
          ))}
          <h3>Diagramas afectados</h3>
          {views.map((d) => (
            <button key={d.id} onClick={() => open(d.id)}>
              <Workflow />
              {d.name}
            </button>
          ))}
        </div>
        <div className="paper">
          <h3>Relacionar desde {start.code}</h3>
          <label>
            Tipo de relación
            <select value={chosen.id} onChange={(e) => setCreate(e.target.value)}>
              {ruleOptions}
            </select>
          </label>
          <label>
            Destino
            <select value={destination?.id || ''} onChange={(e) => to(e.target.value)}>
              {candidates.map((i) => (
                <option key={i.id} value={i.id}>
                  {label(i)}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={
              !destination ||
              direct.some(
                (r) => r.source === start.id && r.target === destination.id && r.type === chosen.id,
              )
            }
            onClick={() =>
              edit((a) => {
                relate(a, start.id, destination.id, chosen.id)
                showLinks(
                  a,
                  a.diagrams.find((v) => v.id === diagram.id)!,
                )
              })
            }
          >
            <Plus />
            Crear relación
          </button>
          <h3>Relaciones directas ({direct.length})</h3>
          {direct.map((r) => {
            const out = r.source === start.id
            const i = byId.get(out ? r.target : r.source)!
            return (
              <div className="relation" key={r.id}>
                <button onClick={() => choose(i.id)}>
                  {out ? '→' : '←'} {ruleName(r.type)} · {label(i)}
                </button>
                <button
                  className="danger"
                  title="Eliminar relación del modelo"
                  onClick={() => {
                    if (confirm('¿Eliminar la relación en todos los diagramas?'))
                      edit((a) => erase(a, r.id))
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            )
          })}
          <button onClick={() => go('Especificaciones')}>
            Editar ficha <ArrowRight />
          </button>
        </div>
      </div>
    </>
  )
}
function Matrix({ project: p, edit, diagram }: Props) {
  const [scope, setScope] = useState('')
  const h = hierarchy(p)
  const [filter, set] = useState({ from: '', to: '', rule: '', missing: false })
  const rule = p.rules.find((r) => r.id === filter.rule)
  const cols = p.items.filter((i) => !filter.to || typeOf(i) === filter.to)
  const links = new Map<string, typeof p.relations>()
  const targets = new Set(cols.map((i) => i.id))
  const covered = new Set<string>()
  const key = (s: string, t: string) => JSON.stringify([s, t])
  for (const r of p.relations)
    if (!rule || rule.id === r.type) {
      if (targets.has(r.target)) covered.add(r.source)
      const k = key(r.source, r.target)
      links.set(k, [...(links.get(k) || []), r])
    }
  const source = p.items.filter(
    (i) =>
      (!filter.from || typeOf(i) === filter.from) &&
      (!scope || h.path(i.folder || '').some((n) => n.id === scope)),
  )
  const uncovered = source.filter((i) => !covered.has(i.id))
  const rows = filter.missing ? uncovered : source
  const [page, pageTo] = useState(0)
  const [offset, shift] = useState(0)
  const start = page >= rows.length ? 0 : page
  const left = offset >= cols.length ? 0 : offset
  const visible = cols.slice(left, left + 50)
  const value = (a: Item, b: Item) => links.get(key(a.id, b.id)) || []
  return (
    <>
      <div className="bar">
        Origen
        <select value={filter.from} onChange={(e) => set({ ...filter, from: e.target.value })}>
          {types(p)}
        </select>
        <ArrowRight size={16} />
        Destino
        <select value={filter.to} onChange={(e) => set({ ...filter, to: e.target.value })}>
          {types(p)}
        </select>
        <select
          aria-label="Contenedor de origen"
          value={scope}
          onChange={(e) => {
            setScope(e.target.value)
            pageTo(0)
          }}
        >
          <option value="">Todo el proyecto</option>
          {[...h.index.values()]
            .filter((n) => h.children.has(n.id))
            .map((n) => (
              <option key={n.id} value={n.id}>
                {h
                  .path(n.id)
                  .map((x) => x.name)
                  .join(' › ')}
              </option>
            ))}
        </select>
        <select
          aria-label="Relación de matriz"
          value={filter.rule}
          onChange={(e) => set({ ...filter, rule: e.target.value })}
        >
          <option value="">Todas · lectura</option>
          {p.rules.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <button onClick={() => set({ ...filter, missing: !filter.missing })}>
          {filter.missing ? 'Ver todos' : 'Sin cobertura'} ({uncovered.length})
        </button>
        <SavedFilters
          p={p}
          edit={edit}
          category="matrix"
          data={JSON.stringify(filter)}
          load={(raw) => set(JSON.parse(raw))}
        />
        <button
          onClick={() =>
            exportSheet('Matriz', [
              ['Origen → destino', ...cols.map(label)],
              ...rows.map((i) => [
                label(i),
                ...cols.map((j) =>
                  value(i, j)
                    .map((r) => p.rules.find((t) => t.id === r.type)?.name)
                    .join(', '),
                ),
              ]),
            ])
          }
        >
          <FileDown />
          Excel
        </button>
      </div>
      <p>
        Cobertura: {source.length - uncovered.length} de {source.length} orígenes con al menos una
        relación saliente.{' '}
        {rule
          ? 'Hacé clic en una celda para agregar o quitar la relación del modelo.'
          : 'Elegí una relación para editar la matriz.'}
      </p>
      {(cols.length > 50 || rows.length > 50) && (
        <div className="bar">
          <button disabled={!start} onClick={() => pageTo(start - 50)}>
            ←
          </button>
          Filas {start + 1}–{Math.min(start + 50, rows.length)} de {rows.length}
          <button disabled={start + 50 >= rows.length} onClick={() => pageTo(start + 50)}>
            →
          </button>
          <button disabled={!left} onClick={() => shift(left - 50)}>
            ←
          </button>
          Columnas {left + 1}–{Math.min(left + 50, cols.length)} de {cols.length}
          <button disabled={left + 50 >= cols.length} onClick={() => shift(left + 50)}>
            →
          </button>
        </div>
      )}
      <div className="gridbox matrix">
        <table>
          <thead>
            <tr>
              <th>Origen ↓</th>
              {visible.map((i) => (
                <th key={i.id} title={i.name}>
                  {i.code}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + 50).map((a) => (
              <tr key={a.id}>
                <th>{label(a)}</th>
                {visible.map((b) => {
                  const matches = value(a, b)
                  return (
                    <td key={b.id}>
                      <button
                        className={matches.length ? 'marked' : ''}
                        disabled={!rule || !allowed(rule, a, b, p)}
                        title={`${a.name} → ${b.name}: ${matches.map((r) => p.rules.find((t) => t.id === r.type)?.name).join(', ')}`}
                        onClick={() => {
                          if (
                            matches.length &&
                            !confirm('¿Borrar esta relación del modelo y de todos sus diagramas?')
                          )
                            return
                          edit((draft) => {
                            if (matches.length) for (const r of matches) erase(draft, r.id)
                            else {
                              relate(draft, a.id, b.id, rule!.id)
                              showLinks(
                                draft,
                                draft.diagrams.find((v) => v.id === diagram.id)!,
                              )
                            }
                          })
                        }}
                      >
                        {matches.length || (a === b ? '—' : '+')}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
function Templates({ project: p, edit, go }: Props) {
  const [id, set] = useState('requirement')
  const [name, setName] = useState(''),
    [prefix, setPrefix] = useState('')
  const [from, source] = useState(''),
    [to, target] = useState(''),
    [rule, setRule] = useState('')
  const s = p.schemas.find((s) => s.id === id) || p.schemas[0]
  function field(f: Field, patch: Partial<Field>) {
    edit(
      (a) =>
        Object.assign(
          a.fields.find((x) => x.id === f.id)!,
          patch,
        ),
      f.id + Object.keys(patch)[0],
    )
  }
  return (
    <div className="split">
      <div className="paper">
        <h2>Plantillas de elementos</h2>
        <form
          className="bar"
          onSubmit={(e) => {
            e.preventDefault()
            const id = uid()
            edit((a) => a.schemas.push({ id, name: name.trim(), prefix, kind: 'task', color: 0 }))
            set(id)
            setName('')
            setPrefix('')
          }}
        >
          <input
            placeholder="Nuevo tipo"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            placeholder="Prefijo"
            required
            maxLength={10}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
          <button
            className="primary"
            disabled={
              !name.trim() ||
              !prefix ||
              p.schemas.some((t) => t.prefix === prefix || t.name === name.trim())
            }
          >
            Crear tipo
          </button>
        </form>
        <div className="bar">
          <select value={s.id} onChange={(e) => set(e.target.value)}>
            {types(p, false)}
          </select>
          <small>{s.prefix}-001</small>
          <select
            aria-label="Forma predeterminada"
            value={s.kind}
            onChange={(e) =>
              edit((a) => {
                a.schemas.find((t) => t.id === s.id)!.kind = e.target.value as Kind
              })
            }
          >
            {Object.entries(shapes).map(([k, [v]]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="Color predeterminado"
            value={s.color}
            onChange={(e) =>
              edit((a) => {
                a.schemas.find((t) => t.id === s.id)!.color = Number(e.target.value)
              })
            }
          >
            {['Violeta', 'Azul', 'Verde', 'Ámbar', 'Rojo', 'Gris'].map((n, i) => (
              <option value={i} key={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <p>
          La forma y el color se aplican a elementos nuevos. Los campos se comparten entre todas las
          fichas del tipo.
        </p>
        <ToolSettings key={s.id} p={p} s={s} edit={edit} />
        <div className="bar">
          <label>
            Hereda de{' '}
            <select
              value={s.base || ''}
              onChange={(e) =>
                edit((a) => {
                  a.schemas.find((t) => t.id === s.id)!.base = e.target.value
                })
              }
            >
              <option value="">Sin herencia</option>
              {p.schemas
                .filter((t) => !lineage(p, t.id).has(s.id))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Estereotipo
            <input
              value={s.stereotype || ''}
              onChange={(e) =>
                edit((a) => {
                  a.schemas.find((t) => t.id === s.id)!.stereotype = e.target.value
                }, s.id + 'stereotype')
              }
            />
          </label>
        </div>
        <h3>Campos personalizados</h3>
        {p.fields
          .filter((f) => f.schema === s.id)
          .map((f) => (
            <div key={f.id} className="bar">
              <input value={f.name} onChange={(e) => field(f, { name: e.target.value })} />
              <select value={f.type} onChange={(e) => field(f, { type: e.target.value })}>
                {options(['Texto', 'Área de texto', 'Número', 'Fecha', 'Lista', 'Sí / No'])}
              </select>
              {f.type === 'Lista' && (
                <input
                  placeholder="Opciones separadas por coma"
                  value={f.options}
                  onChange={(e) => field(f, { options: e.target.value })}
                />
              )}
              <label>
                <input
                  type="checkbox"
                  checked={f.required}
                  onChange={(e) => field(f, { required: e.target.checked })}
                />{' '}
                Obligatorio
              </label>
              <button
                title="Eliminar campo"
                disabled={enterpriseFields.some((field) => field.id === f.id)}
                onClick={() => {
                  if (confirm('¿Quitar este campo de las fichas?'))
                    edit((a) => {
                      a.fields = a.fields.filter((t) => t.id !== f.id)
                    })
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        <button
          className="purple"
          onClick={() =>
            edit((a) =>
              a.fields.push({
                schema: s.id,
                id: uid(),
                name: 'Nuevo campo',
                type: 'Texto',
                required: false,
                options: '',
              }),
            )
          }
        >
          <Plus />
          Agregar campo
        </button>
      </div>
      <div className="paper">
        <h2>Relaciones permitidas</h2>
        <label>
          Nombre
          <input
            value={rule}
            placeholder="Ej. Especifica"
            onChange={(e) => setRule(e.target.value)}
          />
        </label>
        <label>
          Origen
          <select value={from} onChange={(e) => source(e.target.value)}>
            {types(p)}
          </select>
        </label>
        <label>
          Destino
          <select value={to} onChange={(e) => target(e.target.value)}>
            {types(p)}
          </select>
        </label>
        <button
          className="primary"
          disabled={!rule.trim() || p.rules.some((r) => r.name === rule.trim())}
          onClick={() => {
            edit((a) => a.rules.push({ id: uid(), name: rule.trim(), from, to }))
            setRule('')
          }}
        >
          Crear relación personalizada
        </button>
        <h3>Cardinalidad por origen</h3>
        <p>
          El mínimo se revisa en calidad. El máximo limita los destinos al conectar. Cero máximo
          indica sin límite.
        </p>
        <details>
          <summary>Configurar relaciones ({p.rules.length})</summary>
          {p.rules.map((r) => (
            <div className="bar" key={r.id}>
              <span>{r.name}</span>
              {(['min', 'max'] as const).map((k) => (
                <label key={k}>
                  {k === 'min' ? 'Mín.' : 'Máx.'}
                  <input
                    style={{ width: 75 }}
                    type="number"
                    min={0}
                    value={r[k] || 0}
                    onChange={(e) =>
                      edit((a) => {
                        a.rules.find((t) => t.id === r.id)![k] = Math.max(
                          0,
                          Math.floor(Number(e.target.value)),
                        )
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ))}
        </details>
        <button onClick={() => go('Reportes')}>
          Plantillas de documentos <ArrowRight />
        </button>
      </div>
    </div>
  )
}
function Indicators({ project: p, choose, go }: Props) {
  const quality = p.items.map((i) => ({ i, flags: issues(p, i) })).filter((x) => x.flags.length)
  return (
    <>
      <div className="metrics">
        {[
          ['Elementos', p.items.length],
          ['Diagramas', p.diagrams.length],
          ['Relaciones', p.relations.length],
          ['Con observaciones', quality.length],
        ].map(([k, n]) => (
          <div key={k}>
            {k}
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <div className="paper">
        <h2>Estado del modelo</h2>
        {statuses.map((s) => {
          const n = p.items.filter((i) => (i.status || statuses[0]) === s).length
          return (
            <div className="bar" key={s}>
              {s} <progress value={n} max={p.items.length || 1} />
              {n}
            </div>
          )
        })}
        <h3>Control de calidad</h3>
        {quality.map(({ i, flags }) => (
          <button
            key={i.id}
            onClick={() => {
              choose(i.id)
              go('Especificaciones')
            }}
          >
            {label(i)} · {flags.join(' · ')}
          </button>
        ))}
      </div>
    </>
  )
}
export function Panel(props: Props) {
  const views: Record<Section, ReactNode> = {
    Modelo: null,
    Arquitectura: <Architecture {...props} />,
    Especificaciones: <Specifications {...props} />,
    Trazabilidad: <Trace {...props} />,
    Matriz: <Matrix {...props} />,
    Plantillas: <Templates {...props} />,
    Biblioteca: <Library {...props} />,
    Reportes: <Reports {...props} />,
    Indicadores: <Indicators {...props} />,
    Versiones: <Versions {...props} />,
  }
  return (
    <div className="workspace">
      <div className="pageTitle">
        <h2>{props.section}</h2>
        <span>
          {props.project.name} / {props.diagram.name}
        </span>
      </div>
      {views[props.section]}
    </div>
  )
}
