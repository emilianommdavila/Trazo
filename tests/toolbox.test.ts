import test from 'node:test'
import assert from 'node:assert/strict'
import { empty, importProject, upgrade } from '../src/model'
import { insert, pattern } from '../src/modeling'
import { palettes } from '../src/catalog'
import { produce } from 'immer'

test('el catálogo resuelve todos los tipos y relaciones y migra sin duplicados', () => {
  const p = empty('Modelo')
  p.schemas = p.schemas.slice(0, 15)
  p.rules = p.rules.slice(0, 11)
  upgrade(p)
  upgrade(p)
  for (const t of Object.values(palettes)) {
    for (const id of t.tools) assert.equal(p.schemas.filter((s) => s.id === id).length, 1, id)
    for (const id of t.rules) assert.equal(p.rules.filter((r) => r.id === id).length, 1, id)
  }
})
test('reutilizar mantiene el paquete y el enlace rápido respeta las restricciones', () => {
  const p = empty('Modelo')
  const d = p.diagrams[0]
  const point = { x: 100, y: 100 }
  const source = insert(p, d, 'entity', point).nodes[0]
  p.folders.push({ id: 'pkg', parent: '', name: 'Servicios' })
  const other = { ...d, id: 'vista', parent: 'pkg', places: [], links: [], palette: 'class' }
  p.diagrams.push(other)
  insert(p, other, 'entity', point, source)
  const s = p.schemas.find((s) => s.id === 'interface')!
  s.width = 280
  s.blocked = 'rule7'
  assert.throws(() =>
    produce(p, (a) => {
      insert(a, a.diagrams[1], s.id, point, undefined, { source, type: 'rule7' })
    }),
  )
  assert.equal(p.items.length, 1)
  insert(p, other, s.id, point, undefined, { source, type: 'rule12' })
  const copy = importProject(JSON.stringify(p))
  assert.deepEqual(
    copy.items.map((i) => i.folder),
    [d.parent, 'pkg'],
  )
  assert.equal(copy.diagrams[1].places[1].x, -40)
  assert.equal(copy.diagrams[1].links[0].id, copy.relations[0].id)
  assert.equal(copy.diagrams[1].palette, 'class')
})
test('un patrón se registra completo en el paquete del diagrama', () => {
  const p = empty('Modelo')
  const d = p.diagrams[0]
  pattern(p, d, 'crud', { x: 0, y: 0 })
  assert.equal(d.places.length, 5)
  assert.equal(d.links.length, 4)
  assert.ok(p.items.every((i) => i.folder === d.parent))
  assert.equal(new Set(p.items.map((i) => i.code)).size, 5)
})
