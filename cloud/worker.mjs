import { challenge, clearCookie, json, login, session } from './auth.mjs'
export { ProjectRoom } from './room.mjs'

async function route(req, env) {
  const { pathname: path, origin, searchParams } = new URL(req.url)
  const db = env.DB
  const post = req.method === 'POST'
  const sync = path.match(/^\/sync\/([a-f0-9-]{36})$/)
  if ((post || sync) && req.headers.get('origin') !== origin) return json('Origen inválido', 403)
  if (!post && req.method !== 'GET') return json('Método inválido', 405)
  if (path === '/api/login' && post) return login(req, env)
  const user = await session(req, db)
  if (!user) return path === '/api/home' && !post ? challenge(env) : json('Iniciá sesión', 401)
  const { email, name, subject, digest } = user
  const room = (id) => env.ROOMS.getByName(id)
  const space = searchParams.get('space')
  const projects = `SELECT p.* FROM projects p JOIN members m ON p.space=m.space WHERE m.email=?`
  if (path === '/api/logout' && post) {
    await db.prepare('DELETE FROM sessions WHERE digest=?').bind(digest).run()
    const list = await db.prepare(projects).bind(email).all()
    await Promise.all(list.results.map((p) => room(p.id).disconnect('session', digest)))
    return json(true, 200, clearCookie())
  }
  if (path === '/api/home' && !post) {
    const [spaces, list, members] = await db.batch([
      db
        .prepare(
          'SELECT id,name,role FROM spaces JOIN members ON space=id WHERE email=? ORDER BY name',
        )
        .bind(email),
      db.prepare(projects + ' ORDER BY created DESC').bind(email),
      db
        .prepare(
          `SELECT space,email,role FROM members WHERE space IN
        (SELECT space FROM members WHERE email=? AND role='owner')`,
        )
        .bind(email),
    ])
    return json({
      user: { name, email, subject },
      spaces: spaces.results,
      projects: list.results,
      members: members.results,
    })
  }
  if (path === '/api/network') return json([])
  if (sync && !post && req.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
    const id = sync[1]
    return room(id).fetch('https://room/socket', {
      headers: { Upgrade: 'websocket', 'X-Session': digest, 'X-Project': id },
    })
  }
  if (!post) return json('No encontrado', 404)
  const role = await db
    .prepare('SELECT role FROM members WHERE space=? AND email=?')
    .bind(space || '', email)
    .first('role')
  if (path === '/api/rooms' && role) {
    if (Number(req.headers.get('Content-Length')) > 16 * 1024 * 1024)
      return json('Proyecto demasiado grande', 413)
    const id = crypto.randomUUID()
    const title = await room(id).initialize(await req.arrayBuffer())
    if (!title) return json('Modelo inválido o demasiado grande', 400)
    await db
      .prepare('INSERT INTO projects VALUES(?,?,?,?)')
      .bind(id, space, title, Date.now())
      .run()
    return new Response(id, { status: 201 })
  }
  if (path === '/api/spaces' && email === env.ADMIN_EMAIL?.trim().toLowerCase()) {
    const title = (await req.text()).trim()
    if (!title || title.length > 100) return json('Nombre inválido', 400)
    const id = crypto.randomUUID()
    await db.batch([
      db.prepare('INSERT INTO spaces VALUES(?,?)').bind(id, title),
      db.prepare("INSERT INTO members VALUES(?,?,'owner')").bind(id, email),
    ])
    return json(id)
  }
  if (role !== 'owner') return json('Sin permiso', 403)
  if (path === '/api/invite' || path === '/api/remove') {
    const target = (await req.text()).trim().toLowerCase()
    if (target.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target) || target === email)
      return json('Correo inválido', 400)
    if (path === '/api/invite') {
      await db
        .prepare("INSERT OR IGNORE INTO members VALUES(?,?,'editor')")
        .bind(space, target)
        .run()
    } else {
      await db
        .prepare("DELETE FROM members WHERE space=? AND email=? AND role='editor'")
        .bind(space, target)
        .run()
      const list = await db.prepare('SELECT id FROM projects WHERE space=?').bind(space).all()
      await Promise.all(list.results.map((p) => room(p.id).disconnect('email', target)))
    }
    return json(true)
  }
  return json('No encontrado', 404)
}
export default {
  async fetch(req, env) {
    try {
      return await route(req, env)
    } catch (error) {
      console.error(error.message)
      return json('No se pudo completar la operación.', 503)
    }
  },
}
