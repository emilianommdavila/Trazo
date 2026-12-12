import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import {
  nextCode,
  priorities,
  statuses,
  uid,
  type Item,
  type Edit,
  type Project,
  type Diagram,
} from './model'
import { relate, showLinks } from './graph'
import type { Props } from './Panel'

function normal(x: string) {
  return x
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
}
async function spreadsheet(file: File) {
  if (file.name.toLowerCase().endsWith('.csv')) {
    const { default: csv } = await import('papaparse')
    const result = csv.parse<string[]>(await file.text(), { skipEmptyLines: 'greedy' })
    if (result.errors.some((e) => e.type === 'Quotes')) throw Error('Revisá las comillas del CSV.')
    return result.data
  }
  const { Workbook } = await import('exceljs')
  const book = new Workbook()
  await book.xlsx.load(await file.arrayBuffer())
  const data: string[][] = []
  book.worksheets[0].eachRow((row) => {
    const cells: string[] = []
    row.eachCell({ includeEmpty: true }, (cell) => cells.push(cell.text))
    data.push(cells)
  })
  return data
}
export function readItems(p: Project, rows: string[][], fallback: string) {
  const [head, ...lines] = rows
  if (!head || !lines.length) throw Error('No hay filas de datos.')
  const fields = head.map(normal)
  if (!fields.includes('nombre')) throw Error('Falta la columna Nombre.')
  const result: Item[] = []
  const draft = { ...p, items: [...p.items] }
  const used = new Set(p.items.map((i) => i.code))
  for (const [index, row] of lines.entries()) {
    const read = (key: string) => row[fields.indexOf(normal(key))]?.trim() || ''
    const name = read('Nombre')
    const kind = read('Tipo')
    const schema = p.schemas.find((s) => (kind ? normal(s.name) === normal(kind) : s.id === fallback))
    const error = (reason: string) => Error(`Fila ${index + 2}: ${reason}`)
    if (!name) throw error('falta el nombre.')
    if (!schema) throw error(`tipo desconocido: ${kind}. Crealo primero en Plantillas.`)
    const code = read('Código') || nextCode(draft, schema.prefix)
    if (used.has(code)) throw error(`el código ${code} ya existe.`)
    const status = read('Estado') || schema.status || statuses[0],
      priority = read('Prioridad') || schema.priority || 'Media'
    if (!priorities.includes(priority) || !statuses.includes(status))
      throw error('estado o prioridad incorrectos.')
    const item: Item = {
      id: uid(),
      template: schema.id,
      kind: schema.kind,
      color: schema.color,
      name,
      code,
      status,
      priority,
      owner: read('Responsable'),
      description: read('Descripción') || schema.description || '',
      width: schema.width,
      height: schema.height,
      icon: schema.icon,
    }
    for (const f of p.fields)
      if (f.schema === schema.id && read(f.name)) item[`field_${f.id}`] = read(f.name)
    used.add(code)
    result.push(item)
    draft.items.push(item)
  }
  return result
}
export function ImportRows({
  p,
  edit,
  schema,
  folder,
}: {
  p: Project
  edit: Edit
  schema: string
  folder: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [notice, set] = useState('')
  const [rows, preview] = useState<string[][]>()
  return (
    <>
      <button title="Importar Excel o CSV" onClick={() => input.current?.click()}>
        <Upload />
        Importar Excel / CSV
      </button>
      <input
        type="file"
        accept=".xlsx,.csv"
        ref={input}
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          preview(undefined)
          try {
            const data = await spreadsheet(file)
            const items = readItems(p, data, schema)
            preview(data)
            set(
              `${items.length} elementos nuevos · ${items
                .slice(0, 3)
                .map((i) => i.name)
                .join(', ')}`,
            )
          } catch (error) {
            set((error as Error).message)
          }
        }}
      />
      {notice && (
        <div className="bar">
          {notice}
          {rows && (
            <button
              className="primary"
              onClick={() => {
                try {
                  const items = readItems(p, rows, schema)
                  edit((a) => a.items.push(...items.map((i) => ({ ...i, folder }))))
                  set(`${items.length} importados`)
                } catch (error) {
                  set((error as Error).message)
                }
                preview(undefined)
              }}
            >
              Confirmar importación
            </button>
          )}
          <button
            onClick={() => {
              set('')
              preview(undefined)
            }}
          >
            Cerrar
          </button>
        </div>
      )}
    </>
  )
}
export function Scenario({
  i,
  edit,
  choose,
  open,
}: { i: Item } & Pick<Props, 'edit' | 'choose' | 'open'>) {
  const steps = (i.field_use2 || '')
    .split('\n')
    .map((v) => v.trim())
    .filter(Boolean)
  if (!steps.length)
    return <p>Ingresá un paso por línea en Flujo principal para generar actividades y pruebas.</p>
  return (
    <details>
      <summary>Escenario · {steps.length} pasos</summary>
      <ol>
        {steps.map((step, n) => (
          <li key={n}>{step}</li>
        ))}
      </ol>
      <button
        onClick={() => {
          const id = uid()
          edit((p) => {
            const view: Diagram = {
              id,
              name: `Escenario · ${i.code}`,
              palette: 'activity',
              parent: i.folder || '',
              links: [],
              places: [],
            }
            let previous = ''
            for (const [n, step] of steps.entries()) {
              const current = uid()
              p.items.push({
                id: current,
                kind: 'task',
                name: step,
                color: 0,
                description: '',
                code: nextCode(p, 'ACT'),
                folder: i.folder,
              })
              view.places.push({ id: current, x: 0, y: n * 135 })
              if (previous) relate(p, previous, current, 'rule0')
              relate(p, current, i.id, 'rule3')
              previous = current
            }
            showLinks(p, view)
            p.diagrams.push(view)
            p.items.find((t) => t.id === i.id)!.detail = id
          })
          open(id)
        }}
      >
        Generar diagrama de actividades
      </button>
      <button
        onClick={() => {
          const id = uid()
          edit((p) => {
            p.items.push({
              id,
              kind: 'task',
              template: 'test',
              name: `Validar ${i.name}`,
              color: 2,
              code: nextCode(p, 'CP'),
              description: `Escenario principal de ${i.code}`,
              folder: i.folder,
              field_test0: i.field_use1 || '',
              field_test1: steps.join('\n'),
              field_test2: i.field_use5 || '',
            })
            relate(p, id, i.id, 'rule4')
          })
          choose(id)
        }}
      >
        Generar caso de prueba
      </button>
    </details>
  )
}
