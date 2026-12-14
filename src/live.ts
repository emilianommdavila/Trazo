import * as Y from 'yjs'
import type { Policy } from './access'
import { WebsocketProvider } from 'y-websocket'
import { IndexeddbPersistence } from 'y-indexeddb'
import {
  upgrade,
  type Project,
  type Diagram,
  type Item,
  type Folder,
  type Place,
  type Link,
} from './model'

type Row = Y.Map<unknown>
type Entity = { id: string }
type Table = Y.Map<Row>

// Diff by stable IDs, never by array offsets: moving a node and editing its
// description, or inserting two new elements, are independent operations.
function write(row: Row, before: object | undefined, after: object) {
  if (before) for (const key of Object.keys(before)) if (!Object.hasOwn(after, key)) row.delete(key)
  for (const [field, value] of Object.entries(after)) {
    const prev = before && Reflect.get(before, field)
    if (value === prev) continue
    if (!Array.isArray(value)) {
      row.set(field, value)
      continue
    }
    let table = row.get(field) as Table | undefined
    if (!table) {
      table = new Y.Map<Row>()
      row.set(field, table)
    }
    const old = new Map<string, Entity>((prev || []).map((a: Entity) => [a.id, a]))
    for (const entity of value as Entity[]) {
      const original = old.get(entity.id)
      old.delete(entity.id)
      if (original === entity) continue
      let child = table.get(entity.id)
      if (!child) {
        if (original) continue // another participant removed this entity
        child = new Y.Map()
        table.set(entity.id, child)
      }
      write(child, original, entity)
    }
    for (const id of old.keys()) table.delete(id)
  }
}
function rows<T>(row: Row, key: string): T[] {
  return Array.from((row.get(key) as Table).values(), (r) => r.toJSON() as T)
}
function read(root: Row): Project {
  const items = rows<Item>(root, 'items')
  const folders = rows<Folder>(root, 'folders')
  const itemIds = new Set(items.map((i) => i.id))
  const diagrams = Array.from((root.get('diagrams') as Table).values(), (row) => {
    const places = rows<Place>(row, 'places').filter((p) => itemIds.has(p.id))
    const ids = new Set(places.map((n) => n.id))
    const links = rows<Link>(row, 'links').filter((l) => ids.has(l.source) && ids.has(l.target))
    const parent = row.get('parent') as string
    return {
      id: row.get('id') as string,
      name: row.get('name') as string,
      palette: row.get('palette') as string | undefined,
      treeOrder: row.get('treeOrder') as number | undefined,
      grid: row.get('grid') as number | undefined,
      parent,
      places,
      links,
    }
  })
  const base = {
    id: root.get('id') as string,
    name: root.get('name') as string,
    items,
    folders,
    diagrams,
  }
  if (!root.has('schemas')) {
    const migrated = upgrade(structuredClone(base) as Project)
    root.doc!.transact(() => write(root, base, migrated))
    return migrated
  }
  const project: Project = {
    ...base,
    schemas: rows(root, 'schemas'),
    fields: rows(root, 'fields'),
    rules: rows(root, 'rules'),
    reports: rows(root, 'reports'),
    saved: rows(root, 'saved'),
    relations: rows(root, 'relations'),
  }
  project.relations = project.relations.filter(
    (r) => itemIds.has(r.source) && itemIds.has(r.target),
  )
  const valid = new Set(project.relations.map((r) => r.id))
  // Undoing another entity's creation can leave concurrent references.
  const types = new Set(project.schemas.map((s) => s.id))
  const rules = new Set(project.rules.map((r) => r.id))
  for (const item of items) if (item.template && !types.has(item.template)) delete item.template
  for (const relation of project.relations) if (!rules.has(relation.type)) relation.type = 'rule0'
  for (const view of project.diagrams) view.links = view.links.filter((l) => valid.has(l.id))
  if (root.get('toolkit') !== 2) {
    const migrated = upgrade(structuredClone(project))
    root.doc!.transact(() => {
      write(root, project, migrated)
      root.set('toolkit', 2)
    })
    return migrated
  }
  return upgrade(project)
}
export async function createRoom(project: Project, space?: string) {
  const doc = new Y.Doc()
  write(doc.getMap('project'), undefined, project)
  doc.getMap('project').set('toolkit', 2)
  const body = Y.encodeStateAsUpdate(doc)
  doc.destroy()
  const result = await fetch('/api/rooms' + (space ? '?space=' + encodeURIComponent(space) : ''), {
    method: 'POST',
    body: new Blob([body.slice()]),
  })
  if (!result.ok) throw Error()
  return result.text()
}

export type Profile = { name: string; color: string }
export type Point = { x: number; y: number }
export type Presence = {
  user: Profile
  diagram: string
  nodes: string[]
  cursor?: Point
  moving?: Record<string, Point>
}
export type Peer = Presence & { id: number }
const own = Symbol('local edits')
export class Room {
  doc = new Y.Doc()
  root = this.doc.getMap('project')
  undo = new Y.UndoManager(this.root, { trackedOrigins: new Set([own]), captureTimeout: 1200 })
  provider: WebsocketProvider
  cache: IndexeddbPersistence
  id: string
  constructor(
    id: string,
    user: Profile,
    readonly account?: string,
    readonly policy?: Policy,
  ) {
    this.id = id
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    this.provider = new WebsocketProvider(`${protocol}://${location.host}/sync`, id, this.doc, {
      disableBc: true,
      connect: false,
    })
    this.cache = new IndexeddbPersistence(
      `trazo-live-${account ? account + '-' : ''}${id}`,
      this.doc,
    )
    this.provider.awareness.setLocalState({ user, diagram: '', nodes: [] })
    this.provider.on('connection-close', (event: CloseEvent | null) => {
      if (account && event?.code === 4003) {
        this.provider.disconnect()
        alert(
          'El servidor rechazó un cambio por permisos. Se volverá a cargar la versión compartida.',
        )
        void this.cache.clearData().finally(() => location.replace('/'))
        return
      }
      if (account && event?.code === 4001) {
        this.provider.disconnect()
        location.replace('/')
        return
      }
      if (this.provider.awareness.getLocalState())
        this.publish({ moving: undefined, cursor: undefined })
    })
    this.provider.connect()
  }
  snapshot() {
    if (!this.root.has('diagrams')) return
    const project = read(this.root)
    // Two participants can each delete a different penultimate diagram.
    if (!project.diagrams.length) {
      const view: Diagram = { id: 'recovered', name: 'Diagrama', parent: '', links: [], places: [] }
      this.doc.transact(() => write(this.root, project, { ...project, diagrams: [view] }))
      return read(this.root)
    }
    return project
  }
  apply(before: Project, after: Project, merge: boolean) {
    if (!merge) this.undo.stopCapturing()
    this.doc.transact(() => write(this.root, before, after), own)
  }
  peers(): Peer[] {
    const peers: Peer[] = []
    for (const [id, state] of this.provider.awareness.getStates()) {
      if (id !== this.doc.clientID && state.user && Array.isArray(state.nodes))
        peers.push({ ...(state as Presence), id })
    }
    return peers
  }
  publish(patch: Partial<Presence>) {
    const a = this.provider.awareness
    a.setLocalState({ ...a.getLocalState(), ...patch })
  }
  close() {
    this.provider.destroy()
    this.doc.destroy()
  }
}
