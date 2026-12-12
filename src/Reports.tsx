import { useState, useRef } from 'react'
import { hierarchy } from './hierarchy'
import { FileDown, Plus, Printer, Save } from 'lucide-react'
import {
  colors,
  dimensions,
  represented,
  uid,
  type Project,
  type Item,
  type Diagram,
  schemaOf,
  typeOf,
  importProject,
  statuses,
} from './model'
import type { Props } from './Panel'
import { History } from './History'
import { issues, label, fieldsOf } from './graph'
import { appearance } from './catalog'
import { Tips, routes } from './Notation'

function save(name: string, blob: Blob) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
export async function exportSheet(title: string, rows: string[][]) {
  const { Workbook } = await import('exceljs')
  const book = new Workbook()
  const sheet = book.addWorksheet(title, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] })
  sheet.addRows(rows)
  sheet.columns.forEach((col) => {
    col.width = 28
    col.alignment = { wrapText: true, vertical: 'top' }
  })
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5743D2' } }
  const data = await book.xlsx.writeBuffer()
  save(
    title + '.xlsx',
    new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  )
}
async function png(svg: SVGSVGElement) {
  const img = new Image()
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
  )
  try {
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(2, 4096 / Math.max(img.width, img.height))
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject())),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
export function Drawing({
  p,
  d,
  instance = 'report',
}: {
  p: Project
  d: Diagram
  instance?: string
}) {
  if (!d.places.length) return null
  const boxes = d.places.map((n) => {
    const item = represented(
      p.items.find((i) => i.id === n.id)!,
      n,
    )
    const [w, h] = dimensions(item)
    return { ...n, item, w, h, cx: n.x + w / 2, cy: n.y + h / 2 }
  })
  const left = Math.min(...boxes.map((b) => b.x)) - 65,
    top = Math.min(...boxes.map((b) => b.y)) - 65
  const w = Math.max(...boxes.map((b) => b.x + b.w)) + 65 - left,
    h = Math.max(...boxes.map((b) => b.y + b.h)) + 65 - top
  const prefix = instance + '-' + d.id + '-'
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={Math.ceil(w)}
      height={Math.ceil(h)}
      viewBox={`${left} ${top} ${w} ${h}`}
      fontFamily="Arial"
      fontSize={13}
      textAnchor="middle"
    >
      <Tips prefix={prefix} />
      {routes(d.links, d.places).map((l) => {
        function point(id: string, side: string) {
          const b = boxes.find((x) => x.id === id)!
          return [
            side === 'l' ? b.x : side === 'r' ? b.x + b.w : b.cx,
            side === 't' ? b.y : side === 'b' ? b.y + b.h : b.cy,
          ]
        }
        const [x, y] = point(l.source, l.sourceHandle),
          [tx, ty] = point(l.target, l.targetHandle)
        const relation = p.relations.find((r) => r.id === l.id)!
        const style = appearance(relation.type)
        const bends: { x: number; y: number }[] = l.bends ? JSON.parse(l.bends) : []
        const side = l.sourceHandle === l.targetHandle ? l.sourceHandle : ''
        const mx =
          side === 'l' ? Math.min(x, tx) - 38 : side === 'r' ? Math.max(x, tx) + 38 : (x + tx) / 2
        const my =
          side === 't' ? Math.min(y, ty) - 38 : side === 'b' ? Math.max(y, ty) + 38 : (y + ty) / 2
        return (
          <g key={l.id}>
            <path
              fill="none"
              d={`M${x},${y} ${bends.length ? bends.map((b) => `L${b.x},${b.y}`).join(' ') : !side ? '' : side === 'l' || side === 'r' ? `H${mx}V${ty}` : `V${my}H${tx}`} L${tx},${ty}`}
              strokeWidth={2}
              stroke="#586379"
              strokeDasharray={style.dash ? '7 5' : undefined}
              markerStart={style.start ? `url(#${prefix}${style.start})` : undefined}
              markerEnd={style.end ? `url(#${prefix}${style.end})` : undefined}
            />
            <text x={mx + 10} y={my - 5}>
              {style.caption}{' '}
              {relation.label ||
                (!style.caption && relation.type !== 'rule0'
                  ? p.rules.find((r) => r.id === relation.type)?.name
                  : '')}
            </text>
          </g>
        )
      })}
      {boxes.map(({ x, y, cx, cy, w, h, item: i }) => (
        <g key={i.id} fill={colors[i.color][1]} stroke={colors[i.color][0]}>
          {i.kind === 'decision' ? (
            <polygon points={`${x},${cy} ${cx},${y} ${x + w},${cy} ${cx},${y + h}`} />
          ) : (
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={['start', 'end', 'use'].includes(i.kind) ? h / 2 : 8}
            />
          )}
          {i.image ? (
            <image x={x} y={y} width={w} height={h} href={i.image} />
          ) : (
            <text
              x={cx}
              y={cy + 4}
              fill="#242b40"
              stroke="none"
              textLength={i.name.length * 7 > w - 24 ? w - 24 : undefined}
              lengthAdjust="spacingAndGlyphs"
            >
              {i.name}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}
const tags = [
  'proyecto',
  'fecha',
  'cantidad',
  'codigo',
  'nombre',
  'tipo',
  'estado',
  'prioridad',
  'responsable',
  'descripcion',
  'campos',
  'relaciones',
  'diagramas',
  'calidad',
  'url',
]
export function Reports({ project: p, diagram, edit }: Props) {
  const [id, set] = useState(p.reports[0].id)
  const [type, filter] = useState(''),
    [folder, group] = useState(''),
    [view, choose] = useState(''),
    [single, one] = useState('')
  const report = p.reports.find((r) => r.id === id) || p.reports[0]
  const preview = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLTextAreaElement>(null)
  const [error, warn] = useState('')
  const drawing = p.diagrams.find((v) => v.id === view)
  const h = hierarchy(p)
  const within = (i: Item, id: string) => !id || h.path(i.folder || '').some((n) => n.id === id)
  const filtered = p.items.filter(
    (i) => (!type || typeOf(i) === type) && within(i, folder) && (!single || single === i.id),
  )
  const parts = p.saved.filter((x) => x.category === `section:${report.id}`)
  const groups = parts.map((part) => {
    const q = JSON.parse(part.data) as { type: string; folder: string; single: string }
    return {
      heading: part.name,
      items: p.items.filter(
        (i) =>
          (!q.type || typeOf(i) === q.type) &&
          within(i, q.folder) &&
          (!q.single || q.single === i.id),
      ),
    }
  })
  const list = parts.length ? groups.flatMap((g) => g.items) : filtered
  const fragments = p.saved.filter((s) => s.category === 'fragment')
  const common: Record<string, string> = {
    proyecto: p.name,
    fecha: new Date().toLocaleDateString('es-AR'),
    cantidad: String(list.length),
  }
  function render(text: string, i?: Item) {
    const data: Record<string, string> = { ...common }
    if (i) {
      const fields = fieldsOf(p, i)
      for (const field of fields) data['campo:' + field.name] = i[`field_${field.id}`] || ''
      Object.assign(data, {
        codigo: i.code,
        nombre: i.name,
        tipo: schemaOf(p, i).name,
        estado: i.status || statuses[0],
        prioridad: i.priority || 'Media',
        responsable: i.owner || '—',
        descripcion: i.description,
        url: i.url || '',
        campos: fields.map((f) => `${f.name}: ${data['campo:' + f.name] || '—'}`).join('\n'),
        relaciones:
          p.relations
            .filter((r) => r.source === i.id || r.target === i.id)
            .map(
              (r) =>
                `${r.source === i.id ? '→' : '←'} ${p.rules.find((t) => t.id === r.type)?.name}: ${label(p.items.find((a) => a.id === (r.source === i.id ? r.target : r.source))!)}`,
            )
            .join('; ') || '—',
        diagramas:
          p.diagrams
            .filter((d) => d.places.some((n) => n.id === i.id))
            .map((d) => d.name)
            .join(', ') || '—',
        calidad: issues(p, i).join(', ') || 'Sin observaciones',
      })
    }
    return text
      .replace(
        /\{\{fragmento:([^{}]+)\}\}/g,
        (_, id) => fragments.find((f) => f.id === id)?.data || '',
      )
      .replace(/\{\{#([^{}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, key, block) =>
        Object.hasOwn(data, key) && data[key] ? block : '',
      )
      .replace(/\{\{([^{}]+)\}\}/g, (_, key) => (Object.hasOwn(data, key) ? data[key] : ''))
  }
  function update(key: 'name' | 'title' | 'intro' | 'body' | 'footer', value: string) {
    edit((a) => {
      a.reports.find((r) => r.id === report.id)![key] = value
    }, report.id + key)
  }
  const title = render(report.title),
    intro = render(report.intro),
    footer = render(report.footer)
  const entries = parts.length
    ? groups.flatMap((g, n) => [
        `${n + 1}. ${g.heading}`,
        ...g.items.map((i) => render(report.body, i)),
      ])
    : list.map((i) => render(report.body, i))
  async function word() {
    warn('')
    try {
      const { Document, Paragraph, HeadingLevel, Packer, ImageRun, Footer } = await import('docx')
      const children = [
        new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
        ...intro.split('\n').map((text) => new Paragraph(text)),
      ]
      if (groups.length)
        children.push(
          new Paragraph({ text: 'Índice', heading: HeadingLevel.HEADING_1 }),
          ...groups.map((g, n) => new Paragraph(`${n + 1}. ${g.heading}`)),
        )
      for (const entry of entries) {
        const [head, ...other] = entry.split('\n')
        children.push(
          new Paragraph({ text: head, heading: HeadingLevel.HEADING_2 }),
          ...other.map((text) => new Paragraph(text)),
        )
      }
      const svg = preview.current?.querySelector('svg')
      if (svg && drawing) {
        const { width, height } = svg.viewBox.baseVal
        const scale = Math.min(560 / width, 660 / height)
        children.push(
          new Paragraph({ text: drawing.name, heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            children: [
              new ImageRun({
                type: 'png',
                data: await (await png(svg)).arrayBuffer(),
                transformation: { width: width * scale, height: height * scale },
              }),
            ],
          }),
        )
      }
      const doc = new Document({
        sections: [
          { children, footers: { default: new Footer({ children: [new Paragraph(footer)] }) } },
        ],
      })
      save(report.name + '.docx', await Packer.toBlob(doc))
    } catch {
      warn('No se pudo generar el documento. Probá nuevamente sin el diagrama.')
    }
  }
  return (
    <>
      <div className="bar">
        <select
          aria-label="Plantilla de documento"
          value={report.id}
          onChange={(e) => set(e.target.value)}
        >
          {p.reports.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            const name = prompt('Nombre de la plantilla')?.trim()
            if (!name) return
            const id = uid()
            edit((a) =>
              a.reports.push({
                id,
                name,
                title: '{{proyecto}}',
                intro: '{{fecha}}',
                body: '{{codigo}} · {{nombre}}\n{{descripcion}}',
                footer: 'Trazo',
              }),
            )
            set(id)
          }}
        >
          <Plus />
          Nueva plantilla
        </button>
        <select value={type} onChange={(e) => filter(e.target.value)}>
          <option value="">Todos los tipos</option>
          {p.schemas.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select value={folder} onChange={(e) => group(e.target.value)}>
          <option value="">Todas las carpetas</option>
          {[...h.index.values()]
            .filter((n) => h.children.has(n.id))
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
        </select>
        <select value={single} onChange={(e) => one(e.target.value)}>
          <option value="">Todos los elementos</option>
          {p.items.map((i) => (
            <option key={i.id} value={i.id}>
              {label(i)}
            </option>
          ))}
        </select>
        <button className="primary" onClick={word}>
          <FileDown />
          Word
        </button>
        <button onClick={() => window.print()}>
          <Printer />
          Imprimir / PDF
        </button>
        <button
          onClick={() =>
            save(
              report.name + '.html',
              new Blob(
                [
                  '<!doctype html><meta charset="utf-8"><style>body{font:15px/1.6 system-ui;max-width:800px;margin:auto;white-space:pre-wrap}svg{max-width:100%;height:auto}</style>',
                  preview.current!.innerHTML,
                ],
                { type: 'text/html' },
              ),
            )
          }
        >
          HTML
        </button>
      </div>
      {error && <p className="danger">{error}</p>}
      <div className="split report">
        <div className="paper designer">
          <details>
            <summary>Documento por secciones ({parts.length})</summary>
            <p>
              Agregá secciones con los filtros de la barra superior. Se actualizarán al cambiar el
              modelo.
            </p>
            {parts.map((part, n) => (
              <div className="bar" key={part.id}>
                {n + 1}. {part.name}
                <button
                  title="Quitar sección"
                  onClick={() =>
                    edit((a) => {
                      a.saved = a.saved.filter((s) => s.id !== part.id)
                    })
                  }
                >
                  ×
                </button>
              </div>
            ))}
            <button
              onClick={() => {
                const name = prompt('Título de sección')?.trim()
                if (name)
                  edit((a) =>
                    a.saved.push({
                      id: uid(),
                      name,
                      category: `section:${report.id}`,
                      data: JSON.stringify({ type, folder, single }),
                    }),
                  )
              }}
            >
              <Plus />
              Agregar sección ({filtered.length})
            </button>
          </details>
          <details>
            <summary>Fragmentos reutilizables</summary>
            {fragments.map((f) => (
              <div key={f.id}>
                <label>
                  {f.name}
                  <textarea
                    value={f.data}
                    onChange={(e) =>
                      edit((a) => {
                        a.saved.find((s) => s.id === f.id)!.data = e.target.value
                      }, f.id)
                    }
                  />
                </label>
                <button onClick={() => update('body', report.body + `\n{{fragmento:${f.id}}}`)}>
                  Insertar en bloque
                </button>
              </div>
            ))}
            <button
              onClick={() => {
                const name = prompt('Nombre de fragmento')?.trim()
                if (name)
                  edit((a) => a.saved.push({ id: uid(), name, category: 'fragment', data: '' }))
              }}
            >
              <Plus />
              Crear fragmento
            </button>
            <p>Condicional: {'{{#descripcion}}Detalle: {{descripcion}}{{/descripcion}}'}</p>
          </details>
          <h3>Editor de plantilla · guardado automático</h3>
          <label>
            Nombre
            <input value={report.name} onChange={(e) => update('name', e.target.value)} />
          </label>
          <label>
            Título
            <input value={report.title} onChange={(e) => update('title', e.target.value)} />
          </label>
          <label>
            Introducción
            <textarea value={report.intro} onChange={(e) => update('intro', e.target.value)} />
          </label>
          <label>
            Bloque por elemento · primera línea como título
            <textarea
              ref={body}
              rows={8}
              value={report.body}
              onChange={(e) => update('body', e.target.value)}
            />
          </label>
          <select
            value=""
            aria-label="Insertar variable"
            onChange={(e) => {
              const input = body.current!
              input.setRangeText(
                '{{' + e.target.value + '}}',
                input.selectionStart,
                input.selectionEnd,
                'end',
              )
              update('body', input.value)
              input.focus()
            }}
          >
            <option value="" disabled>
              + Insertar campo en el bloque
            </option>
            {[...new Set([...tags, ...p.fields.map((f) => 'campo:' + f.name)])].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <label>
            Pie de página
            <input value={report.footer} onChange={(e) => update('footer', e.target.value)} />
          </label>
          <label>
            Incluir diagrama
            <select value={view} onChange={(e) => choose(e.target.value)}>
              <option value="">Sin diagrama</option>
              {p.diagrams.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <div className="bar">
            {!drawing ? (
              <button onClick={() => choose(diagram.id)}>Usar diagrama activo</button>
            ) : (
              !!drawing.places.length && (
                <>
                  <button
                    onClick={async () =>
                      save(drawing.name + '.png', await png(preview.current!.querySelector('svg')!))
                    }
                  >
                    PNG
                  </button>
                  <button
                    onClick={() =>
                      save(
                        drawing.name + '.svg',
                        new Blob(
                          [
                            new XMLSerializer().serializeToString(
                              preview.current!.querySelector('svg')!,
                            ),
                          ],
                          { type: 'image/svg+xml' },
                        ),
                      )
                    }
                  >
                    SVG
                  </button>
                </>
              )
            )}
          </div>
        </div>
        <div ref={preview} className="paper preview">
          <h1>{title}</h1>
          <p>{intro}</p>
          {!!groups.length && (
            <>
              <h2>Índice</h2>
              {groups.map((g, n) => (
                <div key={n}>
                  {n + 1}. {g.heading}
                </div>
              ))}
            </>
          )}
          {entries.map((entry, i) => {
            const [heading, ...rest] = entry.split('\n')
            return (
              <section key={i}>
                <h2>{heading}</h2>
                {rest.join('\n')}
              </section>
            )
          })}
          {drawing && (
            <>
              <h2>{drawing.name}</h2>
              <Drawing d={drawing} p={p} />
            </>
          )}
          <p>{footer}</p>
        </div>
      </div>
    </>
  )
}
export function Versions({ project: p, edit }: Props) {
  const list = p.saved.filter((s) => s.category === 'baseline')
  const [id, set] = useState('')
  const current = list.find((x) => x.id === id) || list.at(-1)
  let base: Project | undefined
  if (current)
    try {
      base = importProject(current.data)
    } catch {
      return <p>Versión inválida</p>
    }
  const changes: string[][] = []
  if (base) {
    if (base.name !== p.name) changes.push(['Proyecto', base.name, 'Modificado', p.name])
    const includesEA = current?.id && base.saved.some((s) => s.category === 'ea.snapshot')
    for (const table of [
      'items',
      'diagrams',
      'relations',
      'folders',
      'schemas',
      'fields',
      'reports',
      'rules',
      'saved',
    ] as const) {
      if (table === 'saved' && !includesEA) continue
      const rows = [...base[table], ...p[table]].filter(
        (r) =>
          table !== 'saved' ||
          ('category' in r && r.category?.startsWith('ea.') && r.category !== 'ea.snapshot'),
      )
      for (const key of new Set(rows.map((x) => x.id))) {
        const old = base[table].find((x) => x.id === key)
        const now = p[table].find((x) => x.id === key)
        const row = now || old!
        const name = 'name' in row ? row.name : `${row.source} → ${row.target}`
        if (!old || !now) changes.push([table, name, old ? 'Eliminado' : 'Nuevo', ''])
        else {
          const fields = [...new Set([...Object.keys(old), ...Object.keys(now)])].filter(
            (k) => JSON.stringify(Reflect.get(old, k)) !== JSON.stringify(Reflect.get(now, k)),
          )
          if (fields.length) changes.push([table, name, 'Modificado', fields.join(', ')])
        }
      }
    }
  }
  return (
    <div className="paper">
      <h2>Líneas base</h2>
      <History p={p} />
      <p>
        Guardá una referencia del modelo para comparar cambios posteriores. Restaurar también afecta
        a quienes editan esta sala.
      </p>
      <div className="bar">
        <button
          className="primary"
          onClick={() => {
            const name = prompt('Nombre de la versión', new Date().toLocaleString())?.trim()
            if (!name) return
            const id = uid()
            edit((a) =>
              a.saved.push({
                id,
                name,
                category: 'baseline',
                data: JSON.stringify({
                  ...p,
                  saved: [
                    ...p.saved.filter((s) => s.category.startsWith('ea.')),
                    { id: uid(), category: 'ea.snapshot', name: 'Arquitectura', data: '' },
                  ],
                }),
              }),
            )
            set(id)
          }}
        >
          <Save />
          Guardar línea base
        </button>
        {current && base && (
          <>
            <select value={current.id} onChange={(e) => set(e.target.value)}>
              {list.map((v) => (
                <option value={v.id} key={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                exportSheet('Cambios', [['Grupo', 'Registro', 'Estado', 'Campos'], ...changes])
              }
            >
              Exportar cambios
            </button>
            <button
              className="danger"
              onClick={() => {
                if (confirm('¿Restaurar el modelo completo a esta versión?'))
                  edit((a) => {
                    const saved = base!.saved.some((s) => s.category === 'ea.snapshot')
                      ? [
                          ...a.saved.filter((s) => !s.category.startsWith('ea.')),
                          ...base!.saved.filter(
                            (s) => s.category.startsWith('ea.') && s.category !== 'ea.snapshot',
                          ),
                        ]
                      : a.saved
                    Object.assign(a, base, { id: p.id, saved })
                  })
              }}
            >
              Restaurar modelo
            </button>
          </>
        )}
      </div>
      {current && (
        <>
          <h3>{changes.length} diferencias con la versión seleccionada</h3>
          <table>
            <thead>
              <tr>
                <th>Grupo</th>
                <th>Registro</th>
                <th>Estado</th>
                <th>Campos</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((row, i) => (
                <tr key={i}>
                  {row.map((v, n) => (
                    <td key={n}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
