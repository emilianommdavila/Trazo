import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import * as Y from 'yjs'
import * as sync from 'y-protocols/sync'
import * as enc from 'lib0/encoding'
import * as dec from 'lib0/decoding'

const origin = 'https://trazo.example'
const options = {
  modules: true,
  scriptPath: '.wrangler/check/worker.js',
  compatibilityDate: '2026-06-01',
  d1Databases: ['DB'],
  durableObjects: { ROOMS: { className: 'ProjectRoom', useSQLite: true } },
  bindings: { ADMIN_EMAIL: 'admin@example.test' },
}
function packet(write) {
  const out = enc.createEncoder()
  enc.writeVarUint(out, 0)
  write(out)
  return enc.toUint8Array(out)
}
function message(socket) {
  return new Promise((resolve) =>
    socket.addEventListener('message', (e) => resolve(new Uint8Array(e.data)), { once: true }),
  )
}
test(
  'privacidad, sincronización y recuperación de una sala cloud',
  { timeout: 30000 },
  async (t) => {
    const mf = new Miniflare(convertV4MiniflareOptions({ workers: [options] }))
    t.after(() => mf.dispose())
    const db = await mf.getD1Database('DB')
    for (const statement of readFileSync('cloud/migrations/0001_spaces.sql', 'utf8').split(';')) {
      if (statement.trim()) await db.prepare(statement).run()
    }
    async function account(name) {
      const token = randomUUID(),
        digest = createHash('sha256').update(token).digest('hex')
      await db
        .prepare('INSERT INTO users VALUES(?,?,?)')
        .bind(name, name + '@example.test', name)
        .run()
      await db
        .prepare('INSERT INTO sessions VALUES(?,?,?)')
        .bind(digest, name, Date.now() + 3600000)
        .run()
      return (path, body, headers = {}) =>
        mf.dispatchFetch(origin + path, {
          method: body === undefined ? 'GET' : 'POST',
          body,
          headers: { origin, cookie: '__Host-trazo=' + token, ...headers },
        })
    }
    const admin = await account('admin'),
      editor = await account('editor')
    assert.equal(
      (await mf.dispatchFetch(origin + '/api/rooms', { method: 'POST', headers: { origin } }))
        .status,
      401,
    )
    assert.equal(
      (await admin('/api/spaces', 'Test', { origin: 'https://other.example' })).status,
      403,
    )
    const space = await (await admin('/api/spaces', 'Test')).json()
    const doc = new Y.Doc()
    const model = doc.getMap('project')
    model.set('name', 'Comercial')
    model.set('id', randomUUID())
    model.set('diagrams', new Y.Map([['first', new Y.Map()]]))
    model.set('large', new Uint8Array(1100000))
    const create = await admin('/api/rooms?space=' + space, Y.encodeStateAsUpdate(doc))
    assert.equal(create.status, 201)
    const id = await create.text()
    const join = (account) => account('/sync/' + id, undefined, { Upgrade: 'websocket' })
    assert.equal((await join(editor)).status, 403)
    assert.equal((await editor('/api/invite?space=' + space, 'x@example.test')).status, 403)
    assert.equal((await admin('/api/invite?space=' + space, 'editor@example.test')).status, 200)
    const first = (await join(editor)).webSocket
    const ready = message(first)
    first.accept()
    await ready
    const second = (await join(admin)).webSocket
    const connected = message(second)
    second.accept()
    await connected
    const vector = Y.encodeStateVector(doc)
    model.set('name', 'Ventas')
    const update = message(second)
    first.send(packet((out) => sync.writeUpdate(out, Y.encodeStateAsUpdate(doc, vector))))
    const input = dec.createDecoder(await update)
    assert.equal(dec.readVarUint(input), 0)
    assert.equal(dec.readVarUint(input), sync.messageYjsUpdate)
    const closed = new Promise((resolve) => first.addEventListener('close', (e) => resolve(e.code)))
    assert.equal((await admin('/api/remove?space=' + space, 'editor@example.test')).status, 200)
    assert.equal(await closed, 4001)
    assert.equal((await join(editor)).status, 403)
    second.close()
    await mf.setOptions(
      convertV4MiniflareOptions({
        workers: [{ ...options, bindings: { ...options.bindings, RESTART: '1' } }],
      }),
    )
    const fresh = (await join(admin)).webSocket
    const opening = message(fresh)
    fresh.accept()
    await opening
    const copy = new Y.Doc()
    const response = message(fresh)
    fresh.send(packet((out) => sync.writeSyncStep1(out, copy)))
    const data = dec.createDecoder(await response)
    assert.equal(dec.readVarUint(data), 0)
    sync.readSyncMessage(data, enc.createEncoder(), copy, null)
    assert.equal(copy.getMap('project').get('name'), 'Ventas')
    assert.equal(copy.getMap('project').get('large').length, 1100000)
    fresh.close()
    assert.equal((await admin('/api/logout', '')).status, 200)
    assert.equal((await join(admin)).status, 401)
  },
)
