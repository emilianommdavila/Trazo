import { useState, useEffect } from 'react'
import { Star, Pin, Settings2, Search, Download, Upload, Workflow, ArrowRight } from 'lucide-react'
import { appearance, contextual, palettes, patternNames, standard } from './catalog'
import {
  shapes,
  colors,
  statuses,
  priorities,
  dimensions,
  importProject,
  empty,
  type Schema,
  type Project,
  type Edit,
  type Diagram,
} from './model'
import { allowed } from './graph'
import './toolbox.css'

const entries = Object.entries(palettes)
const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
export function paletteKey(d: Diagram) {
  return d.palette && Object.hasOwn(palettes, d.palette) ? d.palette : 'free'
}
export function PaletteOptions() {
  return entries.map(([id, p]) => (
    <option key={id} value={id}>
      {p.name}
    </option>
  ))
}
export function Wizard({ recent, suggested }: { recent: string[]; suggested?: string }) {
  const [family, set] = useState('Todas')
  const [key, choose] = useState(suggested || recent[0] || 'free')
  return (
    <div className="wizard">
      <div>
        {['Todas', 'Recientes', 'UML', 'C4', 'Arquitectura', 'Negocio', 'Libre'].map((f) => (
          <button type="button" key={f} aria-pressed={family === f} onClick={() => set(f)}>
            {f}
          </button>
        ))}
      </div>
      <div className="types">
        {entries
          .filter(
            ([id, p]) =>
              family === 'Todas' ||
              (family === 'Recientes'
                ? recent.includes(id)
                : family === 'C4'
                  ? id.startsWith('c4')
                  : family === 'Arquitectura'
                    ? ['archimate', 'strategy', 'portfolio', 'governance'].includes(id)
                    : family === 'UML'
                      ? p.name.startsWith('UML')
                      : family === 'Libre'
                        ? ['free', 'custom'].includes(id)
                        : !p.name.startsWith('UML') && !['free', 'custom'].includes(id)),
          )
          .map(([id, p]) => (
            <button key={id} type="button" aria-pressed={key === id} onClick={() => choose(id)}>
              <Workflow />
              {p.name}
            </button>
          ))}
      </div>
      <input type="hidden" name="palette" value={key} />
      <p>{palettes[key].name} · Nombre del diagrama</p>
    </div>
  )
}
type Prefs = { favorites: string[]; recent: string[]; bar: string[]; diagrams: string[] }
const initial: Prefs = {
  favorites: [],
  recent: [],
  bar: ['task', 'decision', 'start', 'end', 'note', 'text'],
  diagrams: [],
}
function validate(value: Prefs) {
  for (const k of Object.keys(initial) as (keyof Prefs)[])
    if (!Array.isArray(value[k]) || value[k].some((x) => typeof x !== 'string')) throw Error()
  if (value.bar.length > 6 || value.diagrams.some((x) => !Object.hasOwn(palettes, x))) throw Error()
  return value
}
export function useKit(storage: string) {
  const key = storage + ':kit'
  function read() {
    try {
      return validate(JSON.parse(localStorage.getItem(key) || 'null'))
    } catch {
      return initial
    }
  }
  const [prefs, set] = useState(read)
  useEffect(() => set(read()), [key])
  function save(patch: Partial<Prefs>) {
    const next = { ...prefs, ...patch }
    set(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* Session only */
    }
  }
  function remember(id: string, list: 'recent' | 'diagrams' = 'recent') {
    save({ [list]: [id, ...prefs[list].filter((x) => x !== id)].slice(0, 6) })
  }
  return { prefs, save, remember }
}
export function icon(s: Pick<Schema, 'kind' | 'icon'>) {
  return shapes[
    s.icon && Object.hasOwn(shapes, s.icon) ? (s.icon as keyof typeof shapes) : s.kind
  ][1]
}
export function ToolSettings({ s, p, edit }: { s: Schema; p: Project; edit: Edit }) {
  const update = (patch: Partial<Schema>) =>
    edit(
      (a) =>
        Object.assign(
          a.schemas.find((t) => t.id === s.id)!,
          patch,
        ),
      s.id + Object.keys(patch)[0],
    )
  const [w, h] = dimensions(s)
  const blocked = s.blocked?.split(',').filter(Boolean) || []
  const visible = entries.filter(([k]) => contextual(s, k)).map(([k]) => k)
  return (
    <details className="tool-settings">
      <summary>Personalizar herramienta</summary>
      <div className="settings-grid">
        <label>
          Categoría
          <input
            value={s.category || ''}
            placeholder="Automática"
            onChange={(e) => update({ category: e.target.value })}
          />
        </label>
        <label>
          Orden
          <input
            type="number"
            value={s.order ?? 0}
            onChange={(e) => update({ order: Number(e.target.value) })}
          />
        </label>
        <label>
          Icono
          <select value={s.icon || ''} onChange={(e) => update({ icon: e.target.value })}>
            <option value="">Automático</option>
            {Object.entries(shapes).map(([k, [name]]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {(['width', 'height'] as const).map((k, i) => (
          <label key={k}>
            {i ? 'Alto' : 'Ancho'} (px)
            <input
              type="number"
              min={30}
              max={1500}
              placeholder={String(i ? h : w)}
              defaultValue={s[k]}
              onBlur={(e) => {
                const n = Number(e.target.value)
                update({ [k]: n ? Math.min(1500, Math.max(30, n)) : undefined })
              }}
            />
          </label>
        ))}
        {(['status', 'priority'] as const).map((k, i) => (
          <label key={k}>
            {i ? 'Prioridad' : 'Estado'}
            <select value={s[k] || ''} onChange={(e) => update({ [k]: e.target.value })}>
              <option value="">Predeterminado</option>
              {(i ? priorities : statuses).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <label>
        Descripción inicial
        <textarea
          value={s.description || ''}
          onChange={(e) => update({ description: e.target.value })}
        />
      </label>
      <details>
        <summary>Diagramas disponibles</summary>
        {entries.map(([id, t]) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={visible.includes(id)}
              onChange={() => update({ palettes: toggle(visible, id).join(',') })}
            />
            {t.name}
          </label>
        ))}
      </details>
      <details>
        <summary>Relaciones permitidas</summary>
        {p.rules.map((r) => (
          <label key={r.id}>
            <input
              type="checkbox"
              checked={!blocked.includes(r.id)}
              onChange={() => update({ blocked: toggle(blocked, r.id).join(',') })}
            />
            {r.name}
          </label>
        ))}
      </details>
    </details>
  )
}
function Line({ id }: { id: string }) {
  const { start, end, dash } = appearance(id)
  return (
    <svg viewBox="0 0 40 16" width="40" stroke="currentColor" fill="none">
      <path d="M1 8H38" strokeDasharray={dash ? '4 3' : undefined} />
      {start && (
        <path d="M1 8L8 3L15 8L8 13Z" fill={start === 'diamond' ? 'white' : 'currentColor'} />
      )}
      {end && (
        <path
          d={'M29 2L39 8L29 14' + (end === 'open' ? '' : 'Z')}
          fill={end === 'triangle' ? 'white' : end === 'arrow' ? 'currentColor' : 'none'}
        />
      )}
    </svg>
  )
}
export function Toolbox({
  p,
  d,
  tool,
  choose,
  edit,
  kit,
  settings,
}: {
  p: Project
  d: Diagram
  tool: string
  choose: (id: string) => void
  edit: Edit
  kit: ReturnType<typeof useKit>
  settings: () => void
}) {
  const [overrides, set] = useState<Record<string, string>>({})
  const manual = Object.hasOwn(overrides, d.id) ? overrides[d.id] : ''
  const [query, search] = useState('')
  const { prefs, save } = kit
  const key = manual || paletteKey(d),
    palette = palettes[key]
  const groups = new Map<string, string[]>()
  function group(name: string, id: string) {
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name)!.push(id)
  }
  const schemas = [...p.schemas].sort((a, b) => (a.order || 0) - (b.order || 0))
  for (const s of schemas) {
    const common = ['note', 'text', 'image'].includes(s.id)
    if (!query && !contextual(s, key) && !(common && s.palettes === undefined)) continue
    group(
      s.category || (!standard.has(s.id) ? 'Personalizadas' : common ? 'Comunes' : 'Elementos'),
      s.id,
    )
  }
  for (const r of p.rules)
    group(
      palette.rules.includes(r.id) || !/^rule\d+$/.test(r.id) ? 'Relaciones' : 'Otras relaciones',
      'rel:' + r.id,
    )
  for (const id of Object.keys(patternNames)) group('Patrones', 'pattern:' + id)
  function row(id: string) {
    const s = p.schemas.find((s) => s.id === id),
      r = p.rules.find((r) => 'rel:' + r.id === id)
    const name = s?.name || r?.name || (id.startsWith('pattern:') && patternNames[id.slice(8)])
    if (
      !name ||
      typeof name !== 'string' ||
      !norm(name + ' ' + (s?.prefix || '') + ' ' + (r ? appearance(r.id).caption : '')).includes(
        norm(query),
      )
    )
      return null
    const Icon = s ? icon(s) : Workflow
    return (
      <div className="tool-row" key={id}>
        <button
          draggable={!r}
          aria-pressed={id === tool}
          onDragStart={(e) => e.dataTransfer.setData('shape', id)}
          onClick={() => choose(tool === id ? 'move' : id)}
        >
          {r ? <Line id={r.id} /> : <Icon color={s ? colors[s.color][2] : undefined} />}
          <span>{name}</span>
        </button>
        {s && (
          <button
            title="Barra rápida (máximo 6)"
            aria-pressed={prefs.bar.includes(id)}
            onClick={() => save({ bar: toggle(prefs.bar, id).slice(-6) })}
          >
            <Pin />
          </button>
        )}
        <button
          title="Favorito"
          aria-pressed={prefs.favorites.includes(id)}
          onClick={() => save({ favorites: toggle(prefs.favorites, id) })}
        >
          <Star />
        </button>
      </div>
    )
  }
  async function load(file: File) {
    try {
      const data = JSON.parse(await file.text())
      if (
        data.format !== 'trazo-kit-1' ||
        ![data.schemas, data.rules, data.fields].every(Array.isArray)
      )
        throw Error()
      const prefs = validate(data.prefs)
      const source = importProject(
        JSON.stringify({
          ...empty('Herramientas'),
          schemas: data.schemas,
          rules: data.rules,
          fields: data.fields,
        }),
      )
      if (
        !confirm(
          '¿Importar la caja y actualizar las plantillas y reglas con el mismo identificador?',
        )
      )
        return
      edit((a) => {
        for (const key of ['schemas', 'rules', 'fields'] as const) {
          const list: { id: string }[] = a[key]
          for (const entry of source[key]) {
            const n = list.findIndex((t) => t.id === entry.id)
            if (n < 0) list.push(entry)
            else list[n] = entry
          }
        }
      })
      save(prefs)
    } catch {
      alert('Archivo de herramientas inválido.')
    }
  }
  return (
    <div className="toolbox">
      <div className="kit-header">
        <select
          aria-label="Caja de herramientas"
          value={manual}
          onChange={(e) => {
            set({ ...overrides, [d.id]: e.target.value })
            search('')
            choose('move')
          }}
        >
          <option value="">Auto · {palettes[paletteKey(d)].name}</option>
          <PaletteOptions />
        </select>
        <label>
          <Search />
          <input
            placeholder="Buscar herramientas…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <div className="kit-list" key={key + !!query}>
        {[
          ...new Map<string, string[]>([
            ['Favoritos', prefs.favorites],
            ['Recientes', prefs.recent],
            ...groups,
          ]),
        ].map(([name, ids]) => {
          const rows = ids.map(row).filter(Boolean)
          return rows.length ? (
            <details
              key={name}
              open={
                !!query || !['Recientes', 'Comunes', 'Patrones', 'Otras relaciones'].includes(name)
              }
            >
              <summary>
                {name} <small>{rows.length}</small>
              </summary>
              {rows}
            </details>
          ) : null
        })}
      </div>
      <footer>
        <button onClick={settings}>
          <Settings2 />
          Personalizar
        </button>
        <button
          title="Exportar caja"
          onClick={() => {
            const a = document.createElement('a')
            a.href = URL.createObjectURL(
              new Blob(
                [
                  JSON.stringify({
                    format: 'trazo-kit-1',
                    prefs,
                    schemas: p.schemas,
                    fields: p.fields,
                    rules: p.rules,
                  }),
                ],
                { type: 'application/json' },
              ),
            )
            a.download = 'Trazo-herramientas.json'
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 1000)
          }}
        >
          <Download />
        </button>
        <label title="Importar caja">
          <Upload />
          <input
            type="file"
            hidden
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) load(f)
              e.target.value = ''
            }}
          />
        </label>
      </footer>
    </div>
  )
}
export function QuickLink({
  p,
  d,
  id,
  apply,
  close,
}: {
  p: Project
  d: Diagram
  id: string
  apply: (key: string, existing: string | undefined, rule: string) => void
  close: () => void
}) {
  const [target, set] = useState('')
  const [rule, choose] = useState('')
  const source = p.items.find((i) => i.id === id)
  const key = paletteKey(d)
  const existing = p.items.find((i) => 'item:' + i.id === target)
  const schema =
    p.schemas.find((s) => s.id === target) ||
    p.schemas.find((s) => contextual(s, key) && s.id !== 'image') ||
    p.schemas[0]
  if (!source) return null
  const rules = p.rules
    .filter((r) =>
      allowed(r, source, existing || { id: '', template: schema.id, kind: schema.kind }, p),
    )
    .sort(
      (a, b) =>
        Number(palettes[key].rules.includes(b.id)) - Number(palettes[key].rules.includes(a.id)),
    )
  const value = rules.find((r) => r.id === rule)?.id || rules[0]?.id
  return (
    <div className="quick-link floating">
      <strong>Crear relacionado</strong>
      <select
        aria-label="Destino rápido"
        value={existing ? target : schema.id}
        onChange={(e) => set(e.target.value)}
      >
        <optgroup label="Nuevo elemento">
          {p.schemas
            .filter((s) => s.id !== 'image')
            .sort((a, b) => Number(contextual(b, key)) - Number(contextual(a, key)))
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </optgroup>
        <optgroup label="Elemento existente">
          {p.items
            .filter((i) => i.id !== id)
            .map((i) => (
              <option key={i.id} value={'item:' + i.id}>
                {i.code} · {i.name}
              </option>
            ))}
        </optgroup>
      </select>
      <select
        aria-label="Relación rápida"
        value={value || ''}
        onChange={(e) => choose(e.target.value)}
      >
        {rules.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <div>
        <button onClick={close}>Cancelar</button>
        <button
          className="primary"
          disabled={!value}
          onClick={() => apply(schema.id, existing?.id, value)}
        >
          <ArrowRight />
          {existing ? 'Vincular' : 'Crear'}
        </button>
      </div>
    </div>
  )
}
