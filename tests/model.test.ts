import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo, importProject, type Diagram } from '../src/model'
import { impact, insertRelated, relate, erase, allowed } from '../src/graph'
import { readItems } from '../src/Exchange'
import { record } from '../src/History'
import { produce } from 'immer'

test('la importación asigna códigos, preserva campos de escenarios y rechaza duplicados', () => {
  const p = demo()
  const rows = readItems(
    p,
    [
      ['Nombre', 'Tipo', 'Flujo principal'],
      ['Registrar', 'Caso de uso', 'Abrir\nGuardar'],
      ['Buscar', 'Caso de uso', 'Consultar'],
    ],
    'task',
  )
  assert.deepEqual(
    rows.map((i) => i.code),
    ['CU-001', 'CU-002'],
  )
  assert.equal(rows[0].field_use2, 'Abrir\nGuardar')
  assert.throws(
    () =>
      readItems(
        p,
        [
          ['Nombre', 'Código'],
          ['Copia', p.items[0].code!],
        ],
        'task',
      ),
    /ya existe/,
  )
})
test('el historial agrupa la edición de texto y conserva los otros registros', () => {
  const p = demo()
  const first = record(
    p,
    produce(p, (d) => {
      d.items[0].name = 'A'
    }),
    'A',
    'edit1',
  )
  const second = record(
    first,
    produce(first, (d) => {
      d.items[1].status = 'Aprobado'
    }),
    'B',
    'edit2',
  )
  const last = record(
    second,
    produce(second, (d) => {
      d.items[0].name = 'Alta'
    }),
    'A',
    'edit1',
  )
  assert.equal(last.saved.length, 2)
  assert.match(last.saved[0].data, /Inicio → Alta/)
  assert.equal(importProject(JSON.stringify(last)).saved.length, 2)
})

test('una relación sobrevive a quitar una vista y se elimina globalmente por su ID', () => {
  const p = demo()
  const first = p.diagrams[0]
  const original = first.links[0]
  const other: Diagram = { id: 'vista', name: 'Vista', parent: '', places: [], links: [] }
  p.diagrams.push(other)
  insertRelated(p, other, impact(p, original.source, 'out', 1))
  assert.equal(other.links[0].id, original.id)
  const copy = importProject(JSON.stringify(p))
  first.links.shift()
  assert.equal(impact(p, original.source, 'out', 1).length, 2)
  erase(copy, original.id)
  assert.ok(copy.diagrams.every((v) => !v.links.some((l) => l.id === original.id)))
  assert.equal(impact(copy, original.source).length, 1)
})

test('migración de proyectos anteriores sin perder conexiones ni etiquetas', () => {
  const { id, name, items, diagrams, folders } = demo()
  const p = importProject(JSON.stringify({ id, name, items, diagrams, folders }))
  assert.equal(p.relations.length, diagrams.flatMap((v) => v.links).length)
  assert.ok(p.relations.some((l) => l.label === 'Sí'))
  assert.equal(new Set(p.items.map((i) => i.code)).size, p.items.length)
})

test('impacto dirigido y acotado con ciclos y reglas semánticas', () => {
  const p = demo()
  const [a, b, c] = p.items
  const rule = { id: 'valida', name: 'Valida', from: 'start', to: 'task' }
  assert.ok(allowed(rule, a, b, p))
  assert.ok(!allowed(rule, b, a, p))
  relate(p, a.id, b.id, 'rule1')
  relate(p, b.id, c.id, 'rule1')
  relate(p, c.id, a.id, 'rule1')
  assert.deepEqual(
    impact(p, a.id, 'out', 10, 'rule1').map((h) => h.id),
    [a.id, b.id, c.id],
  )
  assert.deepEqual(
    impact(p, a.id, 'in', 1, 'rule1').map((h) => h.id),
    [a.id, c.id],
  )
})
