import type { Item, Relation, Saved } from './model'
export type Delta =
  | { kind: 'add'; item: Item }
  | { kind: 'change'; id: string; values: Partial<Item> }
  | { kind: 'retire'; id: string }
  | { kind: 'link'; relation: Relation }
  | { kind: 'unlink'; id: string }
export const editable = (key: string) =>
  ['name', 'owner', 'description', 'status', 'priority'].includes(key) || key.startsWith('field_')
export function decode(row: Saved): Delta {
  const x = JSON.parse(row.data)
  if (!x || typeof x !== 'object') throw Error('Escenario inválido')
  if (x.kind === 'add') {
    const i = x.item
    if (
      !i ||
      [
        i.id,
        i.name,
        i.template,
        i.code,
        i.description,
        i.folder ?? '',
        i.status ?? '',
        i.owner ?? '',
        i.priority ?? '',
      ].some((v) => typeof v !== 'string')
    )
      throw Error('Alta inválida')
  } else if (x.kind === 'link') {
    const r = x.relation
    if (!r || [r.id, r.source, r.target, r.type, r.label].some((v) => typeof v !== 'string'))
      throw Error('Enlace inválido')
  } else {
    if (typeof x.id !== 'string' || !['change', 'retire', 'unlink'].includes(x.kind))
      throw Error('Cambio inválido')
    if (
      x.kind === 'change' &&
      (Object.keys(x.values).length !== 1 ||
        Object.entries(x.values).some(([key, v]) => !editable(key) || typeof v !== 'string'))
    )
      throw Error('Campo inválido')
  }
  return x
}
