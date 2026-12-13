import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import sirv from 'sirv'
import { WebSocketServer, WebSocket } from 'ws'
import * as Y from 'yjs'
import * as sync from 'y-protocols/sync'
import * as presence from 'y-protocols/awareness'
import * as enc from 'lib0/encoding'
import * as dec from 'lib0/decoding'

const port = Number(process.env.PORT || 5173)
const dev = process.argv.includes('--dev')
const lan = !dev && process.argv.includes('--lan')
const addresses = lan
  ? Object.entries(networkInterfaces())
      .sort(
        ([a], [b]) =>
          Number(/virtual|vethernet|ethernet \d/i.test(a)) -
          Number(/virtual|vethernet|ethernet \d/i.test(b)),
      )
      .flatMap(([, list]) =>
        list
          .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
          .map((i) => i.address),
      )
  : []
const hosts = new Set(['localhost', '127.0.0.1', ...addresses].map((ip) => `${ip}:${port}`))
const dir = process.env.TRAZO_DATA || '.trazo'
mkdirSync(dir, { recursive: true })
const db = new DatabaseSync(`${dir}/rooms.sqlite`)
db.exec(`PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, snapshot BLOB NOT NULL);
  CREATE TABLE IF NOT EXISTS changes (room TEXT NOT NULL, data BLOB NOT NULL);
  CREATE INDEX IF NOT EXISTS room_changes ON changes(room);`)
const create = db.prepare('INSERT INTO rooms VALUES (?,?)')
const load = db.prepare('SELECT snapshot FROM rooms WHERE id=?')
const changes = db.prepare('SELECT data FROM changes WHERE room=? ORDER BY rowid')
const append = db.prepare('INSERT INTO changes VALUES (?,?)')
const rooms = new Map()
const limit = 16 * 1024 * 1024

function packet(type, write) {
  const out = enc.createEncoder()
  enc.writeVarUint(out, type)
  write(out)
  return enc.toUint8Array(out)
}
function join(id) {
  if (rooms.has(id)) return rooms.get(id)
  const row = load.get(id)
  if (!row) return
  const doc = new Y.Doc()
  Y.applyUpdate(doc, row.snapshot)
  for (const row of changes.iterate(id)) Y.applyUpdate(doc, row.data)
  const awareness = new presence.Awareness(doc)
  awareness.setLocalState(null)
  const clients = new Set()
  function send(data, except) {
    for (const socket of clients)
      if (socket !== except && socket.readyState === WebSocket.OPEN) socket.send(data)
  }
  doc.on('update', (data, origin) => {
    append.run(id, data)
    send(
      packet(0, (out) => sync.writeUpdate(out, data)),
      origin,
    )
  })
  const states = (ids) =>
    packet(1, (out) => enc.writeVarUint8Array(out, presence.encodeAwarenessUpdate(awareness, ids)))
  awareness.on('update', ({ added, updated, removed }, origin) => {
    for (const key of added) origin?.owned?.add(key)
    for (const key of removed) origin?.owned?.delete(key)
    // Echo awareness heartbeats too: a sole client still needs proof of liveness.
    send(states([...added, ...updated, ...removed]))
  })
  const connect = (socket) => {
    clients.add(socket)
    socket.owned = new Set()
    socket.on('error', () => socket.terminate())
    socket.on('message', (data) => {
      try {
        const input = dec.createDecoder(data)
        const type = dec.readVarUint(input)
        if (type === 0) {
          const reply = packet(0, (out) => sync.readSyncMessage(input, out, doc, socket))
          if (reply.length > 1) socket.send(reply)
        } else if (type === 1) {
          presence.applyAwarenessUpdate(awareness, dec.readVarUint8Array(input), socket)
        }
      } catch {
        socket.close(1003)
      }
    })
    socket.on('close', () => {
      clients.delete(socket)
      presence.removeAwarenessStates(awareness, [...socket.owned], null)
      if (clients.size) return
      // Compact only after the last participant leaves. Updates survive a crash.
      db.exec('BEGIN')
      try {
        db.prepare('UPDATE rooms SET snapshot=? WHERE id=?').run(Y.encodeStateAsUpdate(doc), id)
        db.prepare('DELETE FROM changes WHERE room=?').run(id)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        console.error(error)
      }
      doc.destroy()
      rooms.delete(id)
    })
    socket.send(packet(0, (out) => sync.writeSyncStep1(out, doc)))
    socket.send(states([...awareness.getStates().keys()]))
  }
  rooms.set(id, connect)
  return connect
}
const sockets = new WebSocketServer({ noServer: true, maxPayload: limit })
const server = createServer()
const serve = dev
  ? (await import('vite'))
      .createServer({
        server: {
          middlewareMode: true,
          hmr: { server },
          fs: {
            deny: [
              '.env',
              '.env.*',
              '**/.dev.vars*',
              '**/.wrangler/**',
              'wrangler.deploy.json',
              '*.{crt,pem}',
              '**/.git/**',
              '**/.trazo/**',
              '**/*.sqlite*',
            ],
          },
        },
      })
      .then((v) => v.middlewares)
  : sirv('dist')
const files = await serve
server.on('request', async (req, res) => {
  const host = req.headers.host
  if (!hosts.has(host)) {
    res.writeHead(403).end()
    return
  }
  if (req.url === '/api/network') {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(addresses.map((ip) => `http://${ip}:${port}`)))
    return
  }
  if (req.url === '/api/rooms' && req.method === 'POST') {
    if (req.headers.origin !== `http://${host}`) {
      res.writeHead(403).end()
      return
    }
    const doc = new Y.Doc()
    try {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > limit) {
          res.writeHead(413).end()
          return
        }
        chunks.push(chunk)
      }
      Y.applyUpdate(doc, Buffer.concat(chunks))
      if (!doc.getMap('project').has('id')) throw Error()
      const id = randomUUID()
      create.run(id, Y.encodeStateAsUpdate(doc))
      res.writeHead(201).end(id)
    } catch {
      res.writeHead(400).end()
    } finally {
      doc.destroy()
    }
    return
  }
  files(req, res)
})
server.on('upgrade', (req, socket, head) => {
  if (!req.url.startsWith('/sync/')) {
    if (!dev) socket.destroy()
    return
  }
  const match = req.url.match(/^\/sync\/([a-f0-9-]{36})$/)
  if (!match || !hosts.has(req.headers.host) || req.headers.origin !== `http://${req.headers.host}`)
    return socket.destroy()
  const connect = join(match[1])
  if (!connect) return socket.destroy()
  sockets.handleUpgrade(req, socket, head, connect)
})
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('Trazo: http://127.0.0.1:' + port)
  for (const address of addresses) console.log(`Red: http://${address}:${port}`)
})
