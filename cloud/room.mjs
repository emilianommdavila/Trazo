import { DurableObject } from 'cloudflare:workers'
import * as Y from 'yjs'
import * as sync from 'y-protocols/sync'
import * as enc from 'lib0/encoding'
import * as dec from 'lib0/decoding'
import { resolve, restricted, mayChange } from '../src/access.ts'
import { log } from './access.mjs'

const limit = 16 * 1024 * 1024
const chunk = 1024 * 1024
function packet(write) {
  const out = enc.createEncoder()
  enc.writeVarUint(out, 0)
  write(out)
  return enc.toUint8Array(out)
}

// One object per project. No intervals: idle sockets may hibernate.
export class ProjectRoom extends DurableObject {
  policies = new WeakMap()
  folders() {
    const table = this.load().getMap('project').get('folders')
    return table ? [...table.values()].map((f) => ({ id: f.get('id'), name: f.get('name') })) : []
  }
  async authorize(id, session) {
    const member = await this.env.DB.prepare(
      `SELECT u.email,s.expires,m.role,p.space,p.name FROM sessions s
        JOIN users u USING(subject) JOIN members m ON u.email=m.email JOIN projects p ON m.space=p.space
        WHERE p.id=? AND s.digest=? AND s.expires>?`,
    )
      .bind(id, session, Date.now())
      .first()
    if (!member) return
    const rules = await this.env.DB.prepare(
      'SELECT folder,role,direct FROM assigned WHERE project=? AND email=?',
    )
      .bind(id, member.email)
      .all()
    const policy = resolve(member.role, rules.results)
    if (policy.role !== 'guest') return { ...member, policy }
  }
  // Validate the entire resulting transaction before touching the live document.
  allowed(doc, bytes, policy) {
    if (!restricted(policy)) return true
    const input = dec.createDecoder(bytes)
    dec.readVarUint(input)
    const kind = dec.readVarUint(input)
    if (kind === sync.messageYjsSyncStep1) return true
    if (kind !== sync.messageYjsSyncStep2 && kind !== sync.messageYjsUpdate) return false
    const trial = new Y.Doc()
    try {
      const root = trial.getMap('project')
      Y.applyUpdate(trial, Y.encodeStateAsUpdate(doc))
      const before = root.toJSON()
      Y.applyUpdate(trial, dec.readVarUint8Array(input))
      if (trial.store.pendingStructs || trial.store.pendingDs || trial.share.size !== 1)
        return false
      return mayChange(policy, before, root.toJSON())
    } finally {
      trial.destroy()
    }
  }
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS journal (seq INTEGER PRIMARY KEY, data BLOB NOT NULL)',
    )
  }
  snapshot(data) {
    // Split snapshots below SQLite's per-row limit, replacing the journal atomically.
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM journal')
      for (let i = 0; i < data.length; i += chunk)
        this.sql.exec(
          'INSERT INTO journal(seq,data) VALUES(?,?)',
          i / chunk - Math.ceil(data.length / chunk),
          data.slice(i, i + chunk),
        )
    })
    this.changes = 0
  }
  initialize(buffer) {
    if (
      buffer.byteLength > limit ||
      this.sql.exec('SELECT seq FROM journal LIMIT 1').toArray().length
    )
      return
    const doc = new Y.Doc()
    try {
      Y.applyUpdate(doc, new Uint8Array(buffer))
      const root = doc.getMap('project')
      const title = root.get('name')
      if (
        !root.has('id') ||
        !root.get('diagrams')?.size ||
        typeof title !== 'string' ||
        !title.trim()
      )
        return
      this.snapshot(Y.encodeStateAsUpdate(doc))
      return title
    } finally {
      doc.destroy()
    }
  }
  load() {
    if (this.doc) return this.doc
    const doc = new Y.Doc()
    const parts = this.sql.exec('SELECT data FROM journal WHERE seq<0 ORDER BY seq').toArray()
    if (!parts.length) throw Error('Missing snapshot')
    const snapshot = new Uint8Array(parts.reduce((n, row) => n + row.data.byteLength, 0))
    parts.forEach(({ data }, i) => snapshot.set(new Uint8Array(data), i * chunk))
    Y.applyUpdate(doc, snapshot)
    this.changes = 0
    for (const row of this.sql.exec('SELECT data FROM journal WHERE seq>=0 ORDER BY seq')) {
      Y.applyUpdate(doc, new Uint8Array(row.data))
      this.changes++
    }
    doc.on('update', (data, source) => {
      try {
        if (data.length > chunk || this.changes >= 128) this.snapshot(Y.encodeStateAsUpdate(doc))
        else {
          this.sql.exec('INSERT INTO journal(seq,data) VALUES(?,?)', this.changes, data)
          this.changes++
        }
      } catch (error) {
        this.doc = undefined
        for (const ws of this.ctx.getWebSockets()) ws.close(1011, 'Error de almacenamiento')
        throw error
      }
      this.send(
        packet((out) => sync.writeUpdate(out, data)),
        source,
      )
      const actor = source?.deserializeAttachment()
      if (actor?.space && !actor.edited) {
        source.serializeAttachment({ ...actor, edited: true })
        this.ctx.waitUntil(
          log(
            this.env.DB,
            actor.space,
            actor.email,
            'Primera modificación de la sesión',
            actor.id,
          ).run(),
        )
      }
    })
    this.doc = doc
    return doc
  }
  send(data, except) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && ws.readyState === 1) ws.send(data)
    }
  }
  async fetch(req) {
    const session = req.headers.get('X-Session'),
      id = req.headers.get('X-Project')
    // Serialize authorization and acceptance with concurrent revocations.
    return this.ctx.blockConcurrencyWhile(async () => {
      const member = await this.authorize(id, session)
      if (!member) return new Response('Sin acceso', { status: 403 })
      const doc = this.load()
      const [client, server] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server)
      server.serializeAttachment({
        email: member.email,
        space: member.space,
        expires: member.expires,
        session,
        id,
      })
      this.policies.set(server, member.policy)
      await log(this.env.DB, member.space, member.email, 'Proyecto abierto', member.name).run()
      const alarm = await this.ctx.storage.getAlarm()
      if (!alarm || alarm > member.expires) await this.ctx.storage.setAlarm(member.expires)
      server.send(packet((out) => sync.writeSyncStep1(out, doc)))
      this.send(new Uint8Array([3]), server)
      return new Response(null, { status: 101, webSocket: client })
    })
  }
  disconnect(key, value) {
    for (const ws of this.ctx.getWebSockets()) {
      const current = ws.deserializeAttachment()[key]
      if (Array.isArray(value) ? value.includes(current) : current === value)
        ws.close(4001, 'Acceso finalizado')
    }
  }
  async alarm() {
    let next = Infinity
    for (const ws of this.ctx.getWebSockets()) {
      const { expires } = ws.deserializeAttachment()
      if (Date.now() >= expires) ws.close(4001, 'Sesión vencida')
      else next = Math.min(next, expires)
    }
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next)
  }
  async webSocketMessage(ws, message) {
    if (ws.readyState !== 1) return
    const { expires, id, session } = ws.deserializeAttachment()
    if (Date.now() >= expires) return ws.close(4001, 'Sesión vencida')
    if (typeof message === 'string' || message.byteLength > limit) return ws.close(1009)
    try {
      const bytes = new Uint8Array(message)
      const input = dec.createDecoder(bytes)
      const type = dec.readVarUint(input)
      // Presence is ephemeral. Echo heartbeats but never persist cursor positions.
      if (type === 1) return this.send(bytes)
      if (type !== 0) return
      let policy = this.policies.get(ws)
      if (!policy) {
        policy = (await this.authorize(id, session))?.policy
        if (!policy || ws.readyState !== 1) return ws.close(4001, 'Acceso finalizado')
        this.policies.set(ws, policy)
      }
      const doc = this.load()
      if (!this.allowed(doc, bytes, policy)) return ws.close(4003, 'Cambio sin permiso')
      const root = doc.getMap('project'),
        before = root.get('name')
      const reply = packet((out) => sync.readSyncMessage(input, out, doc, ws))
      if (reply.length > 1) ws.send(reply)
      const title = root.get('name')
      if (title !== before && typeof title === 'string') {
        await this.env.DB.prepare('UPDATE projects SET name=? WHERE id=?').bind(title, id).run()
      }
    } catch {
      ws.close(1003, 'Mensaje inválido')
    }
  }
  webSocketClose(ws, code, reason) {
    if (ws.readyState === 2) ws.close(code === 1006 ? 1000 : code, reason)
  }
  webSocketError(ws) {
    ws.close(1011)
  }
}
