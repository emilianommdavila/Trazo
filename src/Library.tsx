import { useEffect, useState } from 'react'
import { get, set } from 'idb-keyval'
import { Plus, BookOpen } from 'lucide-react'
import { type Project, uid, nextCode, typeOf, schemaOf, empty, upgrade } from './model'
import type { Props } from './Panel'
import { label } from './graph'

type Edition = { id: string; name: string; project: Project; format: 'catalog' | 'structure' }
const key = 'trazo-library-v1'
const suite = [
  'Objetivos',
  'Actores',
  'Requerimientos',
  'Reglas de negocio',
  'Casos de uso',
  'Modelo de dominio',
  'Procesos',
  'Interfaces',
  'Casos de prueba',
  'Documentación',
]

// A structure contains only empty diagrams and reusable definitions.
function structure(project: Project): Project {
  return {
    ...project,
    items: [],
    relations: [],
    diagrams: project.diagrams.map((d) => ({ ...d, links: [], places: [] })),
    saved: project.saved.filter((s) => s.category === 'fragment'),
  }
}
function functional() {
  const project = empty('Análisis funcional')
  project.folders = suite.map((name) => ({ id: uid(), name, parent: '' }))
  project.diagrams = [4, 5, 6].map((n) => ({
    id: uid(),
    parent: project.folders[n].id,
    name: suite[n],
    palette: n === 4 ? 'usecase' : n === 5 ? 'class' : 'activity',
    places: [],
    links: [],
  }))
  return project
}
export function Library({ project: p, go, edit, insert, diagram }: Props) {
  const [list, change] = useState<Edition[]>([])
  const [selection, select] = useState<string[]>([])
  const [only, filter] = useState('')
  const [error, warn] = useState('')
  const [loading, busy] = useState(true)
  useEffect(() => {
    get<Edition[]>(key)
      .then((data) => {
        change(data || [])
        busy(false)
      })
      .catch(() => warn('Biblioteca local no disponible'))
  }, [])
  async function save(next: Edition[]) {
    try {
      await set(key, next)
      change(next)
      warn('')
    } catch {
      warn('No se pudo guardar en este navegador.')
    }
  }
  function publish(format: Edition['format']) {
    const name = prompt('Nombre y versión', `${p.name} · ${new Date().toLocaleDateString()}`)?.trim()
    if (!name) return
    const project = structure(p)
    if (format === 'catalog') {
      project.items = p.items.filter((i) => selection.includes(i.id))
      project.relations = p.relations.filter(
        (r) => selection.includes(r.source) && selection.includes(r.target),
      )
    }
    save([{ id: uid(), name, project, format }, ...list])
  }
  function newFrom(project: Project) {
    const name = prompt('Nombre del proyecto')?.trim()
    if (name && insert) insert(upgrade({ ...structuredClone(project), id: uid(), name }))
  }
  function apply(source: Project) {
    const overlap = source.items.filter((i) => p.items.some((other) => other.id === i.id))
    if (
      !confirm(
        `Vincular ${source.items.length - overlap.length} elementos y actualizar ${overlap.length} existentes con esta edición. ¿Continuar?`,
      )
    )
      return
    edit((a) => {
      for (const s of source.schemas) if (!a.schemas.some((t) => t.id === s.id)) a.schemas.push(s)
      for (const f of source.fields) if (!a.fields.some((t) => t.id === f.id)) a.fields.push(f)
      for (const r of source.rules) if (!a.rules.some((t) => t.id === r.id)) a.rules.push(r)
      for (const i of source.items) {
        const existing = a.items.find((t) => t.id === i.id)
        const updated = {
          ...i,
          folder: existing?.folder ?? diagram.parent,
          detail: existing?.detail || '',
        }
        if (existing) Object.assign(existing, updated, { code: existing.code })
        else {
          if (a.items.some((t) => t.code === i.code))
            updated.code = nextCode(a, schemaOf(source, i).prefix)
          a.items.push(updated)
        }
      }
      for (const r of source.relations) {
        const existing = a.relations.find((t) => t.id === r.id)
        if (existing) Object.assign(existing, r)
        else a.relations.push(r)
      }
    })
    go('Especificaciones')
  }
  const items = p.items.filter((i) => !only || typeOf(i) === only)
  return (
    <div className="split">
      <div className="paper">
        <h2>Biblioteca de este navegador</h2>
        <p>
          Publicá una edición para usarla en otros proyectos del mismo navegador. Cada actualización es
          manual y conserva los identificadores. Los cambios aplicados en una sala se comparten con sus
          participantes.
        </p>
        {error && <p className="danger">{error}</p>}
        {!insert && <p>Para iniciar un proyecto desde una estructura, volvé a tus proyectos locales.</p>}
        <div className="bar">
          <button disabled={!insert} onClick={() => newFrom(functional())}>
            <BookOpen />
            Nuevo proyecto de análisis funcional
          </button>
          <button disabled={loading} onClick={() => publish('structure')}>
            <Plus />
            Guardar estructura actual
          </button>
        </div>
        {list.map((e) => (
          <div className="edition" key={e.id}>
            <h3>{e.name}</h3>
            <p>
              {e.format === 'structure'
                ? `Plantilla · ${e.project.folders.length} carpetas, ${e.project.diagrams.length} diagramas vacíos y ${e.project.reports.length} plantillas de documentos`
                : `Catálogo · ${e.project.items.length} elementos y ${e.project.relations.length} relaciones`}
            </p>
            <div className="bar">
              {e.format === 'structure' ? (
                <button className="primary" disabled={!insert} onClick={() => newFrom(e.project)}>
                  Crear proyecto
                </button>
              ) : (
                <button className="primary" onClick={() => apply(e.project)}>
                  Incorporar / actualizar
                </button>
              )}
              <button
                className="danger"
                onClick={() => {
                  if (confirm('¿Quitar esta edición de la biblioteca local?'))
                    save(list.filter((t) => t.id !== e.id))
                }}
              >
                Quitar edición
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="paper">
        <h2>Publicar elementos</h2>
        <label>
          Tipo
          <select value={only} onChange={(e) => filter(e.target.value)}>
            <option value="">Todos</option>
            {p.schemas.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => select(items.map((i) => i.id))}>Seleccionar visibles</button>
        {items.map((i) => (
          <label key={i.id}>
            <input
              type="checkbox"
              checked={selection.includes(i.id)}
              onChange={(e) =>
                select(e.target.checked ? [...selection, i.id] : selection.filter((id) => id !== i.id))
              }
            />{' '}
            {label(i)}
          </label>
        ))}
        <button
          className="primary"
          disabled={!selection.length || loading}
          onClick={() => publish('catalog')}
        >
          Publicar edición ({selection.length})
        </button>
      </div>
    </div>
  )
}
