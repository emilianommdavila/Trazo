import { useState } from 'react'
import { ArrowRight, Plus, Network, Layers, Boxes, Wallet, AlertTriangle } from 'lucide-react'
import type { Props } from './Panel'
import {
  type Project,
  type Item,
  type Edit,
  uid,
  schemaOf,
  typeOf,
  priorities,
  statuses,
} from './model'
import { allowed, fieldsOf, issues, label, erase, showLinks } from './graph'
import {
  attr,
  changeItem,
  connect,
  deltas,
  discard,
  isType,
  newAsset,
  overview,
  portfolio,
  projectAt,
  retire,
  time,
  unlink,
} from './enterprise'
import { Drawing } from './Reports'
import './architecture.css'

const tabs = [
  'Resumen',
  'Catálogo',
  'Capacidades',
  'Aplicaciones',
  'Impacto',
  'Brechas',
  'Roadmap',
  'TOGAF ADM',
  'Gobierno',
  'Metamodelo',
] as const
type Tab = (typeof tabs)[number]
const money = (n: number) =>
  n.toLocaleString('es-AR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const levels = ['Sin datos', 'Bajo', 'Medio', 'Alto', 'Crítico']
const records = [
  'capability',
  'application',
  'process',
  'technology',
  'product',
  'integration',
  'dataObject',
  'objective',
  'initiative',
  'gap',
  'workPackage',
  'deliverable',
  'adr',
  'risk',
  'principle',
  'standard',
  'exception',
  'abb',
  'sbb',
]
const modes = ['Madurez', 'Brecha de madurez', 'Riesgo', 'Cobertura', 'Criticidad']
type PickItem = (i: Item) => void
function MapView({ p, pick }: { p: Project; pick: PickItem }) {
  const [metric, set] = useState(modes[0])
  const { caps, coverage } = portfolio(p)
  const groups = new Map<string, Item[]>()
  const ids = new Set(caps.map((i) => i.id))
  for (const i of caps) {
    const group =
      i.folder && ids.has(i.folder) ? i.folder : attr(i, 'capability', 'group') || 'Sin grupo'
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(i)
  }
  function card(i: Item, path: string[]) {
    if (path.includes(i.id)) return null
    const n = coverage.get(i.id)!.size
    const get = (key: string) => attr(i, 'capability', key)
    const maturity = get('maturity'),
      goal = get('goal')
    const gap = maturity && goal ? +goal - +maturity : null
    const [text, level] =
      metric === modes[0]
        ? [maturity ? `${maturity} / 5` : '', maturity ? 6 - Number(maturity) : 0]
        : metric === modes[1]
          ? [gap === null ? '' : String(gap), gap === null ? 0 : gap <= 0 ? 1 : gap === 1 ? 2 : 4]
          : metric === modes[2]
            ? [get('risk'), levels.indexOf(get('risk'))]
            : metric === modes[3]
              ? [`${n} ${n === 1 ? 'aplicación' : 'aplicaciones'}`, n ? 1 : 4]
              : [
                  get('critical'),
                  ['', 'Baja', 'Media', 'Alta', 'Muy alta'].indexOf(get('critical')),
                ]
    return (
      <div key={i.id}>
        <button className="ea-tile" data-level={level} onClick={() => pick(i)}>
          <strong>{i.name}</strong>
          <span>{text || 'Sin datos'}</span>
          <small>
            {n} apps · {i.owner || 'Sin responsable'}
          </small>
        </button>
        {groups.get(i.id)?.map((c) => card(c, [...path, i.id]))}
      </div>
    )
  }
  return (
    <>
      <div className="bar">
        Mapa de capacidades
        <select aria-label="Color del mapa" value={metric} onChange={(e) => set(e.target.value)}>
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <p>
        Verde: menor atención · Ámbar: revisar · Rojo: mayor atención · Gris: sin datos. Cobertura
        directa por relaciones «Soporta».
      </p>
      {[...groups]
        .filter(([name]) => !ids.has(name))
        .map(([name, list]) => (
          <section key={name} className="paper">
            <h3>{name}</h3>
            <div className="ea-tiles">{list.map((i) => card(i, []))}</div>
          </section>
        ))}
    </>
  )
}
function TimeView({ p, pick }: { p: Project; pick: PickItem }) {
  const { apps } = portfolio(p)
  return (
    <>
      <p>
        TIME · Umbral del 50 % en adecuación funcional y técnica. Seleccioná una aplicación para
        editarla.
      </p>
      <div className="ea-time">
        {['Migrate', 'Invest', 'Eliminate', 'Tolerate', 'Sin evaluar'].map((name, n) => (
          <div key={name} className="paper">
            <h3>{name}</h3>
            <p>
              {
                [
                  'Alta funcional · Baja técnica',
                  'Alta funcional · Alta técnica',
                  'Baja funcional · Baja técnica',
                  'Baja funcional · Alta técnica',
                  'Completá ambos porcentajes entre 0 y 100',
                ][n]
              }
            </p>
            {apps
              .filter((i) => time(i) === name)
              .map((i) => (
                <button key={i.id} onClick={() => pick(i)}>
                  {i.name} · {attr(i, 'application', 'lifecycle') || 'Sin estado'}
                </button>
              ))}
          </div>
        ))}
      </div>
    </>
  )
}
function NetworkView({
  p,
  start,
  pick,
  edit,
  scenario,
  open,
}: {
  p: Project
  start: Item
  pick: PickItem
  edit: Edit
  scenario: string
  open: Props['open']
}) {
  const [depth, setDepth] = useState(2),
    [direction, setDir] = useState('both'),
    [type, setType] = useState('')
  const d = overview(p, start.id, direction, depth, type)
  return (
    <div className="paper">
      <div className="bar">
        <select aria-label="Sentido" value={direction} onChange={(e) => setDir(e.target.value)}>
          <option value="both">Ambos sentidos</option>
          <option value="out">Salientes</option>
          <option value="in">Entrantes</option>
        </select>
        <select aria-label="Profundidad" value={depth} onChange={(e) => setDepth(+e.target.value)}>
          {[1, 2, 3, 4, 5, 10].map((n) => (
            <option key={n} value={n}>
              {n} niveles
            </option>
          ))}
        </select>
        <select
          aria-label="Relación de impacto"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">Todas las relaciones</option>
          {p.rules.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            const name = prompt('Guardar vista dinámica')?.trim()
            if (name)
              edit((a) =>
                a.saved.push({
                  id: uid(),
                  name,
                  category: 'ea.query',
                  data: JSON.stringify({ direction, depth, type, start: start.id }),
                }),
              )
          }}
        >
          Guardar consulta
        </button>
        {p.saved
          .filter((s) => s.category === 'ea.query')
          .map((s) => {
            const q = JSON.parse(s.data)
            const root = p.items.find((i) => i.id === q.start)
            return (
              <button
                key={s.id}
                disabled={!root}
                onClick={() => {
                  if (root) {
                    pick(root)
                    setDir(q.direction)
                    setDepth(q.depth)
                    setType(q.type)
                  }
                }}
              >
                {s.name}
              </button>
            )
          })}
        {!scenario && (
          <button
            onClick={() => {
              const id = uid()
              edit((a) =>
                a.diagrams.push({
                  ...d,
                  id,
                  name: 'Impacto · ' + start.name,
                  parent: start.folder || '',
                  palette: 'archimate',
                }),
              )
              open(id)
            }}
          >
            Guardar como diagrama
          </button>
        )}
      </div>
      <h3>
        {d.places.length} elementos · {d.links.length} relaciones
      </h3>
      <div className="ea-network">
        <Drawing p={p} d={d} instance="impact" />
      </div>
      <div className="bar">
        {d.places.map((n) => {
          const i = p.items.find((i) => i.id === n.id)!
          return (
            <button key={n.id} onClick={() => pick(i)}>
              {i.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}
function Comparison({ base, p }: { base: Project; p: Project }) {
  const [id, set] = useState('')
  const view = base.diagrams.find((d) => d.id === id) || base.diagrams[0]
  const after = p.diagrams.find((d) => d.id === view.id)!
  const future = { ...after, places: [...after.places], links: [...after.links] }
  const original = new Set(base.items.map((i) => i.id))
  const visible = new Set(future.places.map((n) => n.id))
  const x = Math.max(0, ...future.places.map((n) => n.x)) + 320
  let y = Math.min(0, ...future.places.map((n) => n.y))
  for (const i of p.items) {
    if (
      original.has(i.id) ||
      !p.relations.some(
        (r) =>
          (r.source === i.id && visible.has(r.target)) ||
          (r.target === i.id && visible.has(r.source)),
      )
    )
      continue
    future.places.push({ id: i.id, x, y })
    y += 150
  }
  const beforeLinks = new Set(base.relations.map((r) => r.id))
  showLinks({ ...p, relations: p.relations.filter((r) => !beforeLinks.has(r.id)) }, future)
  const diff = new Map(base.items.map((i) => [i.id, i]))
  const remaining = new Set(p.items.map((i) => i.id))
  return (
    <details className="ea-compare" open>
      <summary>Comparación visual</summary>
      <select
        aria-label="Diagrama para comparar"
        value={view.id}
        onChange={(e) => set(e.target.value)}
      >
        {base.diagrams.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      <p>Rojo: retiro · Verde: alta vinculada · Ámbar: atributos modificados</p>
      <div className="ea-time">
        <div>
          AS-IS
          <Drawing
            p={base}
            d={{
              ...view,
              places: view.places.map((n) => (remaining.has(n.id) ? n : { ...n, color: 4 })),
            }}
            instance="as-is"
          />
        </div>
        <div>
          TO-BE
          <Drawing
            p={p}
            d={{
              ...future,
              places: future.places.map((n) =>
                !original.has(n.id)
                  ? { ...n, color: 2 }
                  : diff.get(n.id) !== p.items.find((i) => i.id === n.id)
                    ? { ...n, color: 3 }
                    : n,
              ),
            }}
            instance="to-be"
          />
        </div>
      </div>
    </details>
  )
}
const phases = [
  'Preliminar',
  'A · Visión',
  'B · Negocio',
  'C · Sistemas de información',
  'D · Tecnología',
  'E · Oportunidades y soluciones',
  'F · Migración',
  'G · Gobierno de implementación',
  'H · Cambio',
  'Gestión de requerimientos',
]
function ADM({ p, edit }: { p: Project; edit: Edit }) {
  const cycles = p.saved.filter((s) => s.category === 'ea.adm')
  const [id, set] = useState('')
  const cycle = cycles.find((s) => s.id === id) || cycles[0]
  return (
    <>
      <div className="bar">
        <select
          aria-label="Ciclo ADM"
          value={cycle?.id || ''}
          onChange={(e) => set(e.target.value)}
        >
          {cycles.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button
          className="primary"
          onClick={() => {
            const name = prompt('Nombre del ciclo ADM')?.trim()
            if (!name) return
            const id = uid()
            edit((a) => a.saved.push({ id, category: 'ea.adm', name, data: '' }))
            set(id)
          }}
        >
          Nuevo ciclo ADM
        </button>
      </div>
      {!cycle ? (
        <p>Creá un ciclo para coordinar fases, actividades y entregables del proyecto.</p>
      ) : (
        phases.map((phase, n) => {
          const category = `ea.phase:${cycle.id}:${n}`
          const tasks = p.saved.filter((s) => s.category === category)
          const done = tasks.filter((t) => JSON.parse(t.data).done).length
          return (
            <details key={category} className="paper ea-phase">
              <summary>
                {phase} · {done}/{tasks.length} <progress max={tasks.length || 1} value={done} />
              </summary>
              {tasks.map((t) => {
                const data = JSON.parse(t.data)
                function patch(k: string, v: string | boolean) {
                  edit((a) => {
                    a.saved.find((s) => s.id === t.id)!.data = JSON.stringify({ ...data, [k]: v })
                  }, t.id + k)
                }
                return (
                  <div className="bar" key={t.id}>
                    <input
                      type="checkbox"
                      aria-label="Completada"
                      checked={!!data.done}
                      onChange={(e) => patch('done', e.target.checked)}
                    />
                    <strong>{t.name}</strong>
                    <input
                      placeholder="Responsable"
                      value={data.owner || ''}
                      onChange={(e) => patch('owner', e.target.value)}
                    />
                    <input
                      aria-label="Vencimiento"
                      type="date"
                      value={data.date || ''}
                      onChange={(e) => patch('date', e.target.value)}
                    />
                    <select
                      aria-label="Artefacto"
                      value={data.asset || ''}
                      onChange={(e) => patch('asset', e.target.value)}
                    >
                      <option value="">Sin artefacto</option>
                      {[...p.diagrams, ...p.items].map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                    </select>
                    <button
                      title="Quitar actividad"
                      onClick={() =>
                        edit((a) => {
                          a.saved = a.saved.filter((s) => s.id !== t.id)
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                )
              })}
              <button
                onClick={() => {
                  const name = prompt('Actividad o entregable')?.trim()
                  if (name) edit((a) => a.saved.push({ id: uid(), category, name, data: '{}' }))
                }}
              >
                + Actividad o entregable
              </button>
            </details>
          )
        })
      )}
    </>
  )
}
function Roadmap({ p, pick }: { p: Project; pick: PickItem }) {
  const list = p.items
    .filter((i) => ['initiative', 'workPackage', 'gap', 'deliverable'].includes(typeOf(i)))
    .map((i) => ({ i, start: attr(i, typeOf(i), 'begin'), end: attr(i, typeOf(i), 'end') }))
    .sort((a, b) => a.start.localeCompare(b.start))
  const valid = list.filter(
    (x) =>
      x.start &&
      x.end &&
      x.end >= x.start &&
      Number.isFinite(Date.parse(x.start) + Date.parse(x.end)),
  )
  const start = Math.min(...valid.map((x) => Date.parse(x.start))),
    span = Math.max(...valid.map((x) => Date.parse(x.end))) - start || 1
  return (
    <div className="paper">
      <h3>Transformación · iniciativas, brechas y entregables</h3>
      {!list.length && <p>Agregá una iniciativa y completá sus fechas de inicio y fin.</p>}
      {list.map((x) => (
        <button key={x.i.id} className="ea-road" onClick={() => pick(x.i)}>
          <strong>{x.i.name}</strong>
          {valid.includes(x) ? (
            <div>
              {x.start} → {x.end} · {attr(x.i, typeOf(x.i), 'progress') || 0}%
              <i
                style={{
                  marginLeft: `${(100 * (Date.parse(x.start) - start)) / span}%`,
                  width: `${(100 * (Date.parse(x.end) - Date.parse(x.start))) / span}%`,
                }}
              />
            </div>
          ) : (
            'Revisar fechas'
          )}
        </button>
      ))}
    </div>
  )
}
export function Architecture({ project: base, diagram, edit, go, open, selected, choose }: Props) {
  const [tab, setTab] = useState<Tab>('Resumen')
  const [scenarioId, setScenario] = useState('')
  const [focus, setFocus] = useState(selected?.id || '')
  const [type, setType] = useState('capability'),
    [query, search] = useState(''),
    [filter, setFilter] = useState('')
  const [relation, rule] = useState('rule25'),
    [destination, target] = useState('')
  const [name, setName] = useState('')
  const scenarios = base.saved
    .filter((s) => s.category === 'ea.scenario')
    .sort((a, b) => a.data.localeCompare(b.data))
  const scenario = scenarios.find((s) => s.id === scenarioId)?.id || ''
  const p = projectAt(base, scenario)
  const { apps, caps, coverage, covered, cost, costCount } = portfolio(p)
  const current = p.items.find((i) => i.id === focus) || p.items[0]
  const future = deltas(base, scenario)
  const definitions = [...p.schemas].sort(
    (a, b) =>
      Number(records.includes(b.id)) - Number(records.includes(a.id)) ||
      a.name.localeCompare(b.name, 'es'),
  )
  const options = definitions.map((s) => (
    <option key={s.id} value={s.id}>
      {s.name}
    </option>
  ))
  const candidates = current
    ? p.items.filter(
        (i) =>
          allowed(p.rules.find((r) => r.id === relation) || p.rules[0], current, i, p) &&
          !p.relations.some(
            (r) => r.type === relation && r.source === current.id && r.target === i.id,
          ),
      )
    : []
  const dest = candidates.find((i) => i.id === destination) || candidates[0]
  const policy = ['adr', 'risk', 'standard', 'exception', 'principle', 'abb', 'sbb']
  const governance = p.items.filter((i) => policy.includes(typeOf(i)))
  const list = p.items.filter(
    (i) =>
      (!filter || isType(p, i, filter)) &&
      `${label(i)} ${i.owner || ''}`.toLowerCase().includes(query.toLowerCase()),
  )
  const pick = (i: Item) => {
    setFocus(i.id)
    setFilter('')
    search('')
    setTab('Catálogo')
    rule(isType(p, i, 'application') ? 'rule25' : 'rule1')
    if (!scenario) choose(i.id)
  }
  function update(key: string, value: string) {
    if (current)
      edit((a) => changeItem(a, scenario, current.id, key, value), scenario + current.id + key)
  }
  function switchTo(t: Tab) {
    setTab(t)
    if (t === 'Aplicaciones') setType('application')
    if (t === 'Capacidades') setType('capability')
    if (t === 'Roadmap') setType('initiative')
    if (t === 'Gobierno') setType('adr')
    if (t === 'Brechas') setType('gap')
  }
  const controls = (
    <form
      className="bar"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        const id = uid()
        edit((a) => {
          newAsset(a, scenario, type, diagram.parent, name.trim(), id)
        })
        if (!scenario) choose(id)
        setName('')
        setFilter('')
        search('')
        setFocus(id)
        setTab('Catálogo')
        rule(type === 'application' ? 'rule25' : 'rule1')
      }}
    >
      <select aria-label="Tipo de activo" value={type} onChange={(e) => setType(e.target.value)}>
        {options}
      </select>
      <input
        placeholder="Nombre del activo"
        value={name}
        required
        onChange={(e) => setName(e.target.value)}
      />
      <button className="primary">
        <Plus />
        Agregar
      </button>
    </form>
  )
  const links = current
    ? p.relations.filter((r) => r.source === current.id || r.target === current.id)
    : []
  const health = apps.flatMap((i) => {
    const support = attr(i, 'application', 'support')
    const flags = [
      !i.owner && 'Sin responsable',
      support && support < new Date().toISOString().slice(0, 10) && 'Fuera de soporte',
      !p.relations.some((r) => r.type === 'rule25' && r.source === i.id) && 'Sin capacidad',
      time(i) === 'Sin evaluar' && 'TIME pendiente',
    ]
    return flags.filter(Boolean).map((f) => ({ i, f }))
  })
  const impactTab = tab === 'Impacto'
  return (
    <div className="enterprise">
      <div className="bar ea-scenario">
        <Layers />
        <strong>Escenario</strong>
        <select
          aria-label="Escenario"
          value={scenario}
          onChange={(e) => setScenario(e.target.value)}
        >
          <option value="">AS-IS · Actual</option>
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              TO-BE · {s.name} {s.data}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            const name = prompt('Nombre del escenario o transición')?.trim()
            if (!name) return
            const id = uid()
            edit((a) => a.saved.push({ id, category: 'ea.scenario', name, data: '' }))
            setScenario(id)
            setTab('Catálogo')
          }}
        >
          + Nuevo TO-BE
        </button>
        {scenario && (
          <>
            <input
              type="date"
              aria-label="Fecha objetivo"
              value={scenarios.find((s) => s.id === scenario)!.data}
              onChange={(e) =>
                edit((a) => {
                  a.saved.find((s) => s.id === scenario)!.data = e.target.value
                })
              }
            />
            <button onClick={() => switchTo('Brechas')}>{future.length} cambios</button>
          </>
        )}
      </div>
      {scenarios.length > 1 && (
        <label className="ea-timeline">
          Horizonte
          <input
            type="range"
            min={0}
            max={scenarios.length}
            step={1}
            value={scenarios.findIndex((s) => s.id === scenario) + 1}
            onChange={(e) => setScenario(scenarios[Number(e.target.value) - 1]?.id || '')}
          />
          {scenario ? scenarios.find((s) => s.id === scenario)?.name : 'AS-IS'}
        </label>
      )}
      {scenario && (
        <p className="ea-notice">
          {tab === 'TOGAF ADM' || tab === 'Metamodelo'
            ? 'Este módulo es común a todo el proyecto.'
            : 'En este panel editás una proyección. Los valores sin cambios siguen al modelo actual. El resto de las ventanas muestra AS-IS.'}
        </p>
      )}
      <div className="ea-tabs">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => switchTo(t)}>
            {t}
          </button>
        ))}
      </div>
      {!['Impacto', 'TOGAF ADM', 'Metamodelo'].includes(tab) && controls}
      {tab === 'Resumen' && (
        <>
          <div className="ea-stats">
            <button onClick={() => switchTo('Capacidades')}>
              <Layers />
              Capacidades<b>{caps.length}</b>
              <small>{covered} con cobertura</small>
            </button>
            <button onClick={() => switchTo('Aplicaciones')}>
              <Boxes />
              Aplicaciones<b>{apps.length}</b>
              <small>{apps.filter((i) => time(i) === 'Migrate').length} para migrar</small>
            </button>
            <button onClick={() => switchTo('Aplicaciones')}>
              <Wallet />
              Costo anual<b>{costCount ? money(cost) : '—'}</b>
              <small>{costCount} apps con costo</small>
            </button>
            <button onClick={() => switchTo('Gobierno')}>
              <AlertTriangle />
              Alertas APM<b>{health.length}</b>
              <small>Ver controles</small>
            </button>
          </div>
          <div className="paper">
            <h3>Cobertura de negocio</h3>
            {!caps.length && (
              <p>
                Creá una capacidad y una aplicación. Desde la ficha de la aplicación, vinculala con
                la capacidad mediante «Soporta».
              </p>
            )}
            {caps.map((i) => (
              <button className="ea-line" key={i.id} onClick={() => pick(i)}>
                {i.name}
                <small>
                  {[...coverage.get(i.id)!]
                    .map((id) => apps.find((a) => a.id === id)?.name)
                    .join(' · ') || 'Sin cobertura'}
                </small>
              </button>
            ))}
          </div>
        </>
      )}
      {tab === 'Capacidades' && <MapView p={p} pick={pick} />}
      {tab === 'Aplicaciones' && <TimeView p={p} pick={pick} />}
      {tab === 'Catálogo' && (
        <div className="ea-catalog">
          <div className="paper">
            <input
              placeholder="Buscar nombre, código o responsable"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filtrar catálogo"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">Todos los tipos</option>
              {options}
            </select>
            <div className="ea-list">
              {list.map((i) => (
                <button
                  key={i.id}
                  aria-pressed={current === i}
                  onClick={() => {
                    setFocus(i.id)
                    if (!scenario) choose(i.id)
                    rule(isType(p, i, 'application') ? 'rule25' : 'rule1')
                  }}
                >
                  {i.name}
                  <small>
                    {i.code} · {schemaOf(p, i).name}
                  </small>
                </button>
              ))}
            </div>
          </div>
          {current && (
            <div className="paper" key={current.id}>
              <div className="bar">
                <strong>
                  {current.code} · {schemaOf(p, current).name}
                </strong>
                <button onClick={() => setTab('Impacto')}>
                  <Network />
                  Impacto
                </button>
                {scenario && (
                  <button
                    onClick={() => {
                      if (confirm(`¿Retirar ${current.name} de este escenario?`))
                        edit((a) => retire(a, scenario, current))
                    }}
                  >
                    Retirar
                  </button>
                )}
              </div>
              <div className="ea-fields">
                <label>
                  Nombre
                  <input value={current.name} onChange={(e) => update('name', e.target.value)} />
                </label>
                <label>
                  Responsable
                  <input
                    value={current.owner || ''}
                    onChange={(e) => update('owner', e.target.value)}
                  />
                </label>
                <label>
                  Estado
                  <select
                    value={current.status || statuses[0]}
                    onChange={(e) => update('status', e.target.value)}
                  >
                    {statuses.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Prioridad
                  <select
                    value={current.priority || 'Media'}
                    onChange={(e) => update('priority', e.target.value)}
                  >
                    {priorities.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Descripción
                  <textarea
                    value={current.description}
                    onChange={(e) => update('description', e.target.value)}
                  />
                </label>
                {fieldsOf(p, current).map((f) => {
                  const k = `field_${f.id}` as const
                  const props = {
                    'aria-label': f.name,
                    value: current[k] || '',
                    onChange: (
                      e: React.ChangeEvent<
                        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
                      >,
                    ) => update(k, e.target.value),
                  }
                  return (
                    <label key={f.id}>
                      {f.name}
                      {f.required ? ' *' : ''}
                      {f.type === 'Lista' || f.type === 'Sí / No' ? (
                        <select {...props}>
                          <option value="">Sin definir</option>
                          {(f.type === 'Lista' ? f.options : 'Sí,No').split(',').map((v) => (
                            <option key={v.trim()}>{v.trim()}</option>
                          ))}
                        </select>
                      ) : f.type === 'Área de texto' ? (
                        <textarea {...props} />
                      ) : (
                        <input
                          {...props}
                          type={
                            f.type === 'Número' ? 'number' : f.type === 'Fecha' ? 'date' : 'text'
                          }
                        />
                      )}
                    </label>
                  )
                })}
              </div>
              <h3>Relaciones · {links.length}</h3>
              <div className="bar">
                <select
                  aria-label="Tipo de vínculo"
                  value={relation}
                  onChange={(e) => {
                    rule(e.target.value)
                    target('')
                  }}
                >
                  {p.rules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Destino del vínculo"
                  value={dest?.id || ''}
                  onChange={(e) => target(e.target.value)}
                >
                  {!dest && <option value="">Sin destinos válidos</option>}
                  {candidates.map((i) => (
                    <option key={i.id} value={i.id}>
                      {label(i)}
                    </option>
                  ))}
                </select>
                <button
                  className="primary"
                  disabled={!dest}
                  onClick={() =>
                    edit((a) => {
                      connect(a, scenario, current.id, dest.id, relation)
                    })
                  }
                >
                  Vincular
                </button>
              </div>
              {links.map((r) => {
                const other = p.items.find(
                  (i) => i.id === (r.source === current.id ? r.target : r.source),
                )!
                return (
                  <div className="bar" key={r.id}>
                    <button onClick={() => pick(other)}>
                      {r.source === current.id ? '→' : '←'}{' '}
                      {p.rules.find((t) => t.id === r.type)?.name} · {other.name}
                    </button>
                    <button
                      title="Quitar vínculo"
                      onClick={() => {
                        if (confirm('¿Quitar esta relación?'))
                          edit((a) => (scenario ? unlink(a, scenario, r) : erase(a, r.id)))
                      }}
                    >
                      ×
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
      {impactTab && current && (
        <>
          <div className="bar">
            <select
              aria-label="Activo inicial"
              value={current.id}
              onChange={(e) => setFocus(e.target.value)}
            >
              {p.items.map((i) => (
                <option key={i.id} value={i.id}>
                  {label(i)}
                </option>
              ))}
            </select>
          </div>
          <NetworkView
            p={p}
            start={current}
            edit={edit}
            pick={(i) => setFocus(i.id)}
            scenario={scenario}
            open={open}
          />
        </>
      )}
      {tab === 'Brechas' && (
        <div className="paper">
          <h3>Comparación con AS-IS</h3>
          {!scenario ? (
            <p>Elegí o creá un escenario TO-BE para comparar.</p>
          ) : (
            <>
              <p>
                Aplicaciones: {portfolio(base).apps.length} → {apps.length} · Costo anual
                registrado: {money(portfolio(base).cost)} → {money(cost)}
              </p>
              <Comparison base={base} p={p} />
              {!future.length && <p>Sin cambios en este escenario.</p>}
              {future.map(({ row, delta: x }) => {
                const original = 'id' in x ? base.items.find((i) => i.id === x.id) : undefined
                const link =
                  x.kind === 'link'
                    ? x.relation
                    : x.kind === 'unlink'
                      ? base.relations.find((r) => r.id === x.id)
                      : undefined
                return (
                  <div key={row.id} className="ea-change">
                    <b>
                      {
                        {
                          add: 'Alta',
                          retire: 'Retiro',
                          change: 'Modificación',
                          link: 'Nuevo vínculo',
                          unlink: 'Vínculo retirado',
                        }[x.kind]
                      }{' '}
                      · {row.name}
                    </b>
                    {x.kind === 'change' &&
                      Object.entries(x.values).map(([key, v]) => (
                        <p key={key}>
                          {p.fields.find((f) => 'field_' + f.id === key)?.name ||
                            (
                              {
                                name: 'Nombre',
                                owner: 'Responsable',
                                description: 'Descripción',
                                status: 'Estado',
                                priority: 'Prioridad',
                              } as Record<string, string>
                            )[key] ||
                            key}
                          : {(original && Reflect.get(original, key)) || '—'} → {String(v) || '—'}
                        </p>
                      ))}
                    {link && (
                      <p>
                        {p.rules.find((r) => r.id === link.type)?.name} ·{' '}
                        {[link.source, link.target]
                          .map((id) => [...p.items, ...base.items].find((i) => i.id === id)?.name)
                          .join(' → ')}
                      </p>
                    )}
                    <button onClick={() => edit((a) => discard(a, scenario, row.id))}>
                      Revertir cambio
                    </button>
                  </div>
                )
              })}
            </>
          )}
          <h3>Brechas registradas</h3>
          {p.items
            .filter((i) => typeOf(i) === 'gap')
            .map((i) => (
              <button key={i.id} onClick={() => pick(i)}>
                {i.name}
              </button>
            ))}
        </div>
      )}
      {tab === 'Roadmap' && <Roadmap p={p} pick={pick} />}
      {tab === 'TOGAF ADM' && <ADM p={base} edit={edit} />}
      {tab === 'Gobierno' && (
        <div className="paper">
          <h3>Principios, decisiones, riesgos y estándares</h3>
          {governance.map((i) => (
            <button key={i.id} onClick={() => pick(i)}>
              {label(i)} · {i.status || 'Borrador'}
            </button>
          ))}
          <h3>Alertas de aplicaciones · {health.length}</h3>
          {health.map(({ i, f }) => (
            <button className="ea-line" key={i.id + f} onClick={() => pick(i)}>
              {i.name}
              <small>{f}</small>
            </button>
          ))}
          <h3>Reglas del metamodelo</h3>
          {p.items.map((i) => {
            const errors = issues(p, i).filter(
              (x) => x.startsWith('Cardinalidad') || x.startsWith('Falta '),
            )
            return errors.length ? (
              <button className="ea-line" key={i.id} onClick={() => pick(i)}>
                {i.name} · {errors.join(', ')}
              </button>
            ) : null
          })}
        </div>
      )}
      {tab === 'Metamodelo' && (
        <div className="paper">
          <div className="bar">
            <h3>
              {p.schemas.length} tipos · {p.rules.length} relaciones
            </h3>
            <button className="primary" onClick={() => go('Plantillas')}>
              Configurar tipos y reglas
            </button>
          </div>
          {p.rules.map((r) => (
            <div className="ea-line" key={r.id}>
              {p.schemas.find((s) => s.id === r.from)?.name || 'Cualquier tipo'}
              <ArrowRight />
              <b>{r.name}</b>
              <ArrowRight />
              {p.schemas.find((s) => s.id === r.to)?.name || 'Cualquier tipo'} [{r.min || 0}..
              {r.max || '*'}]
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
