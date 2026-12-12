import type { Kind, Schema, Rule, Field } from './model'

export const palettes: Record<string, { name: string; tools: string[]; rules: string[] }> = {}
function palette(id: string, name: string, tools: string, rules: string) {
  palettes[id] = {
    name,
    tools: tools.split(' ').filter(Boolean),
    rules: rules.split(' ').map((n) => 'rule' + n),
  }
}
palette(
  'free',
  'Libre',
  'task decision start end note text entity actor use rectangle ellipse image',
  '0 7 11 1',
)
palette(
  'class',
  'UML · Clases',
  'entity abstract interface enum datatype package object',
  '7 11 8 10 9 1 12',
)
palette('usecase', 'UML · Casos de uso', 'actor use boundary package', '7 5 6 8 1')
palette('activity', 'UML · Actividades', 'task action decision fork join lane start end', '0 15')
palette('sequence', 'UML · Secuencia', 'actor lifeline message activation fragment', '16 17')
palette('state', 'UML · Estados', 'state composite start end decision', '18')
palette('component', 'UML · Componentes', 'component interface port artifact package', '12 1 7 11')
palette('deployment', 'UML · Despliegue', 'node device environment artifact component', '1 7 11')
palette('bpmn', 'BPMN', 'start event end task subprocess gateway pool lane data', '0 16 7')
palette(
  'requirements',
  'Requerimientos',
  'requirement quality business story objective',
  '13 2 14 3 1',
)
palette(
  'analysis',
  'Análisis funcional',
  'story actor use scenario acceptance requirement business',
  '5 6 7 13 2',
)
palette('testing', 'Testing', 'test defect scenario requirement quality', '4 14 13 1')
palette('database', 'Base de datos', 'table entity view procedure', '7 11 1 9')
palette(
  'archimate',
  'ArchiMate',
  'stakeholder driver objective principle requirement capability resource valueStream businessActor businessRole process service businessObject application appService appInterface dataObject technology infrastructure device artifact plateau gap workPackage deliverable',
  '9 10 19 12 20 21 22 23 24 8 7 25 26 27',
)
palette(
  'strategy',
  'Estrategia y capacidades',
  'driver objective capability resource valueStream initiative application process',
  '25 26 12 22 9',
)
palette(
  'portfolio',
  'Portafolio de aplicaciones',
  'application capability process appService appInterface integration dataObject product technology',
  '25 26 27 21 20 1',
)
palette('c4context', 'C4 · Contexto', 'person system external', '28 29')
palette(
  'c4container',
  'C4 · Contenedores',
  'person system external container databaseC4 boundary',
  '28 29 30',
)
palette(
  'c4component',
  'C4 · Componentes',
  'container databaseC4 component appInterface boundary',
  '28 29 30',
)
palette('c4code', 'C4 · Código', 'component entity interface enum abstract', '7 8 12 1 9')
palette(
  'governance',
  'Gobierno y transformación',
  'principle standard adr risk exception abb sbb initiative gap workPackage deliverable plateau',
  '12 13 2 1 22',
)
palette('custom', 'Personalizada', '', '0 7 13')

const extra: [string, string, string, Kind, number][] = [
  ['capability', 'Capacidad', 'CAP', 'entity', 3],
  ['resource', 'Recurso', 'RSC', 'task', 3],
  ['valueStream', 'Flujo de valor', 'VAL', 'task', 3],
  ['driver', 'Motivador', 'DRV', 'task', 0],
  ['stakeholder', 'Interesado', 'STK', 'actor', 0],
  ['principle', 'Principio', 'PR', 'note', 0],
  ['businessRole', 'Rol de negocio', 'ROL', 'task', 3],
  ['businessObject', 'Objeto de negocio', 'OBN', 'entity', 3],
  ['dataObject', 'Objeto de datos empresarial', 'ODA', 'entity', 1],
  ['appInterface', 'Interfaz de aplicación', 'API', 'task', 1],
  ['integration', 'Integración', 'INT', 'entity', 1],
  ['product', 'Producto tecnológico', 'TEC', 'entity', 2],
  ['initiative', 'Iniciativa', 'INV', 'task', 4],
  ['plateau', 'Estado arquitectónico', 'PLT', 'entity', 4],
  ['gap', 'Brecha', 'GAP', 'task', 4],
  ['deliverable', 'Entregable', 'ENT', 'note', 4],
  ['workPackage', 'Paquete de trabajo', 'WPK', 'task', 4],
  ['adr', 'Decisión arquitectónica', 'ADR', 'note', 0],
  ['risk', 'Riesgo', 'RSK', 'entity', 4],
  ['standard', 'Estándar', 'STD', 'note', 2],
  ['exception', 'Excepción', 'EXC', 'note', 4],
  ['abb', 'Bloque de arquitectura (ABB)', 'ABB', 'entity', 0],
  ['sbb', 'Bloque de solución (SBB)', 'SBB', 'entity', 1],
  ['person', 'Persona', 'PER', 'actor', 1],
  ['system', 'Sistema de software', 'SYS', 'entity', 1],
  ['external', 'Sistema externo', 'EXT', 'entity', 5],
  ['container', 'Contenedor', 'CTR', 'entity', 1],
  ['databaseC4', 'Almacén de datos', 'DB', 'entity', 1],
  ['abstract', 'Clase abstracta', 'ABS', 'entity', 0],
  ['interface', 'Interfaz', 'IF', 'entity', 1],
  ['enum', 'Enumeración', 'ENUM', 'entity', 3],
  ['datatype', 'Tipo de dato', 'TD', 'entity', 5],
  ['package', 'Paquete', 'PKG', 'task', 3],
  ['object', 'Objeto', 'OBJ', 'entity', 2],
  ['boundary', 'Límite de sistema', 'LIM', 'entity', 5],
  ['action', 'Acción', 'ACC', 'task', 1],
  ['fork', 'Bifurcación', 'BIF', 'task', 5],
  ['join', 'Sincronización', 'SIN', 'task', 5],
  ['lane', 'Carril', 'LAN', 'entity', 5],
  ['lifeline', 'Línea de vida', 'LV', 'task', 1],
  ['message', 'Mensaje', 'MSG', 'task', 0],
  ['activation', 'Activación', 'ATV', 'task', 1],
  ['fragment', 'Fragmento', 'FRG', 'entity', 5],
  ['state', 'Estado', 'EST', 'task', 1],
  ['composite', 'Estado compuesto', 'EC', 'entity', 1],
  ['port', 'Puerto', 'PTO', 'task', 0],
  ['artifact', 'Artefacto', 'ART', 'note', 3],
  ['node', 'Nodo', 'NOD', 'entity', 1],
  ['device', 'Dispositivo', 'DIS', 'entity', 2],
  ['environment', 'Entorno de ejecución', 'ENV', 'entity', 0],
  ['event', 'Evento intermedio', 'EV', 'use', 3],
  ['subprocess', 'Subproceso', 'SUB', 'task', 1],
  ['gateway', 'Gateway', 'GW', 'decision', 3],
  ['pool', 'Pool', 'POOL', 'entity', 1],
  ['data', 'Objeto de datos', 'DAT', 'note', 5],
  ['objective', 'Objetivo', 'META', 'task', 2],
  ['scenario', 'Escenario', 'ESC', 'task', 1],
  ['acceptance', 'Criterio de aceptación', 'CA', 'note', 2],
  ['defect', 'Defecto', 'DEF', 'task', 4],
  ['table', 'Tabla', 'TAB', 'entity', 1],
  ['view', 'Vista', 'VST', 'entity', 2],
  ['procedure', 'Procedimiento', 'SP', 'entity', 0],
  ['businessActor', 'Actor de negocio', 'AN', 'actor', 3],
  ['process', 'Proceso de negocio', 'PN', 'task', 3],
  ['service', 'Servicio de negocio', 'SN', 'task', 3],
  ['application', 'Aplicación', 'APP', 'entity', 1],
  ['appService', 'Servicio de aplicación', 'SA', 'task', 1],
  ['technology', 'Nodo tecnológico', 'NT', 'entity', 2],
  ['infrastructure', 'Infraestructura', 'INF', 'entity', 2],
  ['rectangle', 'Rectángulo', 'REC', 'task', 5],
  ['ellipse', 'Elipse', 'EL', 'use', 0],
  ['image', 'Imagen', 'IMG', 'entity', 5],
]
const sizes: Record<string, [number, number]> = {
  pool: [540, 235],
  lane: [500, 140],
  boundary: [470, 330],
  fragment: [445, 230],
  composite: [320, 195],
  lifeline: [160, 300],
  activation: [32, 110],
  fork: [180, 30],
  join: [180, 30],
  port: [56, 56],
  event: [85, 85],
  ellipse: [170, 100],
  image: [240, 160],
}
export const extraSchemas: Schema[] = extra.map(([id, name, prefix, kind, color]) => ({
  id,
  name,
  prefix,
  kind,
  color,
  width: sizes[id]?.[0],
  height: sizes[id]?.[1],
}))
export const extraRules: Rule[] = [
  'Asociación dirigida',
  'Realización',
  'Trazabilidad',
  'Verifica',
  'Flujo de control',
  'Mensaje',
  'Retorno',
  'Transición',
  'Asignación',
  'Servicio',
  'Acceso',
  'Influencia',
  'Disparador',
  'Flujo de información',
  'Soporta',
  'Realiza capacidad',
  'Utiliza tecnología',
  'Usa',
  'Se comunica con',
  'Contiene',
].map((name, n) => ({ id: `rule${n + 11}`, name, from: '', to: '' }))
for (const r of extraRules) {
  if (r.id === 'rule25') Object.assign(r, { from: 'application', to: 'capability' })
  if (r.id === 'rule26') Object.assign(r, { from: 'process', to: 'capability' })
  if (r.id === 'rule27') r.from = 'application'
}
export const enterpriseFields: Field[] = []
function fields(types: string, definitions: Record<string, string>) {
  for (const schema of types.split(' '))
    for (const [key, definition] of Object.entries(definitions)) {
      const [name, format = 'Texto'] = definition.split('|')
      const list = format.includes(',')
      enterpriseFields.push({
        id: `ea_${schema}_${key}`,
        name,
        schema,
        type: list ? 'Lista' : format,
        options: list ? format : '',
        required: false,
      })
    }
}
fields('application capability technology product integration risk', {
  risk: 'Riesgo|Bajo,Medio,Alto,Crítico',
  critical: 'Criticidad|Baja,Media,Alta,Muy alta',
})
fields('capability', {
  maturity: 'Madurez|1,2,3,4,5',
  goal: 'Madurez objetivo|1,2,3,4,5',
  group: 'Grupo|Estratégica,Principal,Soporte',
})
fields('application technology product', {
  vendor: 'Proveedor',
  version: 'Versión',
  support: 'Fin de soporte|Fecha',
  lifecycle: 'Ciclo de vida|Planificada,En desarrollo,Productiva,En retiro,Retirada',
  cost: 'Costo anual (USD)|Número',
})
fields('application', {
  functional: 'Adecuación funcional (%)|Número',
  technical: 'Adecuación técnica (%)|Número',
  users: 'Usuarios|Número',
  platform: 'Tecnología',
})
fields('person system external container databaseC4 component', {
  platform: 'Tecnología',
  repo: 'Repositorio',
})
fields('integration appInterface', {
  protocol: 'Protocolo',
  contract: 'Contrato',
  sla: 'SLA',
  frequency: 'Frecuencia',
})
fields('dataObject', {
  domain: 'Dominio',
  classification: 'Clasificación',
  steward: 'Data steward',
  retention: 'Retención',
})
fields('adr principle standard exception', {
  reason: 'Justificación|Área de texto',
  impact: 'Implicancias|Área de texto',
  expires: 'Fecha de revisión|Fecha',
})
fields('adr', { alternatives: 'Alternativas|Área de texto', decision: 'Decisión|Área de texto' })
fields('initiative gap workPackage deliverable', {
  begin: 'Inicio|Fecha',
  end: 'Fin|Fecha',
  budget: 'Presupuesto (USD)|Número',
  progress: 'Avance (%)|Número',
})
fields('gap', { current: 'Situación actual', target: 'Situación objetivo' })
export const standard = new Set(Object.values(palettes).flatMap((p) => p.tools))
export function contextual(s: Schema, key: string) {
  if (s.palettes !== undefined) return s.palettes.split(',').includes(key)
  return palettes[key]?.tools.includes(s.id) || !standard.has(s.id)
}
export const patternNames: Record<string, string> = {
  crud: 'CRUD de entidad',
  flow: 'Flujo con decisión',
  coverage: 'Requerimiento y prueba',
}
export function appearance(id: string) {
  const dash = [
    'rule1',
    'rule2',
    'rule3',
    'rule4',
    'rule5',
    'rule6',
    'rule12',
    'rule13',
    'rule14',
    'rule16',
    'rule17',
    'rule21',
    'rule22',
  ].includes(id)
  const start = id === 'rule9' ? 'solidDiamond' : id === 'rule10' ? 'diamond' : ''
  const end =
    start || id === 'rule7'
      ? ''
      : id === 'rule8' || id === 'rule12'
        ? 'triangle'
        : dash || id === 'rule11'
          ? 'open'
          : 'arrow'
  const tag: Record<string, string> = {
    rule5: 'include',
    rule6: 'extend',
    rule13: 'trace',
    rule2: 'satisfy',
    rule14: 'verify',
    rule3: 'implement',
  }
  return { start, end, dash, caption: tag[id] ? `«${tag[id]}»` : '' }
}
