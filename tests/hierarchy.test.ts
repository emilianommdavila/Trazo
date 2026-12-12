import { test } from 'node:test'
import assert from 'node:assert/strict'
import { empty, createItem, importProject, upgrade } from '../src/model'
import { hierarchy, internal, move, spaceForPreviews } from '../src/hierarchy'
import { insert } from '../src/modeling'

test('el diagrama interno conserva hijos, referencias y expansión independiente al exportar', () => {
  const p = empty('Proyecto')
  const root = p.diagrams[0]
  const id = insert(p, root, 'subprocess', { x: 0, y: 0 }).nodes[0]
  root.places[0].expanded = true
  const detail = { id: 'detail', name: 'Detalle', parent: id, links: [], places: [] }
  p.diagrams.push(detail)
  const child = insert(p, detail, 'task', { x: 0, y: 0 }).nodes[0]
  insert(p, root, 'task', { x: 200, y: 0 }, child)
  p.folders.push({ id: 'nested', parent: child, name: 'Anidado' })
  const saved = importProject(JSON.stringify(p))
  const h = hierarchy(saved)
  assert.equal(saved.items[1].folder, id)
  assert.equal(h.up(saved.diagrams[1])?.id, root.id)
  assert.equal(internal(saved, saved.items[0])?.id, 'detail')
  assert.equal(saved.diagrams[0].places[0].expanded, true)
  assert.equal(move(saved, id, 'nested'), false)
  assert.equal(move(saved, 'detail', 'nested'), true)
  assert.equal(move(saved, 'nested', 'detail'), false)
})
test('el importador rechaza ciclos y las ediciones concurrentes se recuperan en un orden estable', () => {
  const p = empty('Proyecto')
  createItem(p, p.schemas[0], 'b', 'A', 'a')
  createItem(p, p.schemas[0], 'a', 'B', 'b')
  assert.throws(() => importProject(JSON.stringify(p)), /Jerarquía/)
  upgrade(p)
  assert.deepEqual(
    hierarchy(p)
      .path('b')
      .map((n) => n.id),
    ['a', 'b'],
  )
})
test('las vistas expandidas desplazan los vecinos sin modificar las posiciones guardadas', () => {
  const original = [0, 100, 200].map((y) => ({ x: 0, y }))
  const nodes = original.map((position, i) => ({
    id: String(i),
    position,
    width: 100,
    height: i ? 60 : 270,
  }))
  spaceForPreviews(nodes, new Set(['0']))
  assert.ok(nodes[1].position.y > 270)
  assert.ok(nodes[2].position.y > nodes[1].position.y + 60)
  assert.equal(original[1].y, 100)
})
