import test from 'node:test'
import assert from 'node:assert/strict'
import { empty, importProject, represented } from '../src/model'
import {
  newAsset,
  connect,
  portfolio,
  time,
  retire,
  projectAt,
  changeItem,
  discard,
  deltas,
  overview,
  unlink,
} from '../src/enterprise'
import { fieldsOf, issues } from '../src/graph'
import { align, autoLayout } from '../src/layout'

function setup() {
  const p = empty('Estrategia')
  p.saved.push({ id: 'target', name: '2028', category: 'ea.scenario', data: '' })
  p.saved.push({ id: 'other', name: '2029', category: 'ea.scenario', data: '' })
  const app = newAsset(p, '', 'application', '', 'ERP')
  const cap = newAsset(p, '', 'capability', '', 'Ventas')
  app.field_ea_application_cost = '25000'
  connect(p, '', app.id, cap.id, 'rule25')
  return { p, app, cap }
}
test('escenarios comparten la identidad sin alterar valores ni relaciones actuales', () => {
  const { p, app, cap } = setup()
  changeItem(p, 'target', app.id, 'name', 'ERP cloud')
  changeItem(p, 'target', app.id, 'field_ea_application_cost', '10000')
  app.owner = 'Equipo'
  const plan = newAsset(p, 'target', 'application', '', 'Portal')
  assert.ok(connect(p, 'target', plan.id, cap.id, 'rule25'))
  unlink(p, 'target', p.relations[0])
  const copy = importProject(JSON.stringify(p))
  const future = projectAt(copy, 'target')
  assert.equal(future.items[0].owner, 'Equipo')
  assert.equal(future.items[0].name, 'ERP cloud')
  assert.equal(portfolio(future).cost, 10000)
  assert.deepEqual([...portfolio(future).coverage.get(cap.id)!], [plan.id])
  assert.deepEqual([...portfolio(projectAt(copy, 'other')).coverage.get(cap.id)!], [app.id])
  assert.equal(portfolio(copy).cost, 25000)
  assert.equal(copy.items[0].name, 'ERP')
  discard(copy, 'target', deltas(copy, 'target').find((x) => x.delta.kind === 'add')!.row.id)
  assert.equal(projectAt(copy, 'target').relations.length, 0)
  assert.equal(copy.relations.length, 1)
})
test('un retiro oculta referencias de la proyección, revertirlo recupera el grafo', () => {
  const { p, app, cap } = setup()
  p.diagrams[0] = overview(p, app.id, 'out', 1, '')
  retire(p, 'target', cap)
  const future = projectAt(p, 'target')
  assert.equal(future.diagrams[0].places.length, 1)
  assert.equal(future.diagrams[0].links.length, 0)
  assert.equal(p.diagrams[0].links.length, 1)
  discard(p, 'target', deltas(p, 'target')[0].row.id)
  assert.equal(projectAt(p, 'target').relations.length, 1)
})
test('los subtipos heredan campos y restricciones de relación', () => {
  const { p, cap } = setup()
  p.schemas.push({
    id: 'erp',
    base: 'application',
    name: 'ERP',
    prefix: 'ERP',
    color: 2,
    kind: 'task',
  })
  const app = newAsset(p, '', 'erp', '', 'SAP')
  const rule = p.rules.find((r) => r.id === 'rule25')!
  rule.min = 1
  rule.max = 1
  assert.ok(fieldsOf(p, app).some((f) => f.id === 'ea_application_cost'))
  assert.ok(issues(p, app).includes('Cardinalidad: Soporta'))
  assert.ok(connect(p, '', app.id, cap.id, rule.id))
  assert.ok(!issues(p, app).includes('Cardinalidad: Soporta'))
  const other = newAsset(p, '', 'capability', '', 'Logística')
  assert.ok(!connect(p, '', app.id, other.id, rule.id))
  assert.equal(portfolio(p).apps.length, 2)
  p.schemas.find((s) => s.id === 'application')!.base = 'erp'
  assert.throws(() => importProject(JSON.stringify(p)))
})
test('TIME distingue valores faltantes de cero y clasifica ambos ejes', () => {
  const { app } = setup()
  assert.equal(time(app), 'Sin evaluar')
  for (const [f, t, expected] of [
    ['0', '0', 'Eliminate'],
    ['49', '80', 'Tolerate'],
    ['50', '30', 'Migrate'],
    ['80', '70', 'Invest'],
    ['101', '0', 'Sin evaluar'],
  ]) {
    app.field_ea_application_functional = f
    app.field_ea_application_technical = t
    assert.equal(time(app), expected)
  }
})
test('la distribución y el formato respetan el bloqueo y las otras vistas', async () => {
  const { p, app } = setup()
  const d = overview(p, app.id, 'out', 2, '')
  const first = d.places[0]
  first.locked = true
  first.width = 325
  first.color = 4
  first.x = 32
  assert.equal(represented(app, first).width, 325)
  assert.notEqual(app.color, 4)
  const run = await autoLayout(p, d, 'DOWN')
  run(d)
  assert.equal(first.x, 32)
  assert.equal(d.links[0].sourceHandle, 'b')
  assert.ok(d.places[1].y > first.y)
  align(
    p,
    d,
    d.places.map((n) => n.id),
    'Izquierda',
  )
  assert.equal(first.x, 32)
})
