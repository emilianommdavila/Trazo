import { json } from './auth.mjs'
import { manage, resolve } from '../src/access.ts'

const roles = ['guest', 'reader', 'reviewer', 'editor', 'architect']
const validEmail = (s) =>
  typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
export const log = (db, space, actor, action, detail) =>
  db
    .prepare('INSERT INTO audit(space,actor,action,detail,created) VALUES(?,?,?,?,?)')
    .bind(space, actor, action, detail, Date.now())
export async function home(db, user) {
  const { email, name, subject } = user
  const [spaces, list, rules, pending] = await db.batch([
    db
      .prepare(
        'SELECT id,name,role FROM spaces JOIN members ON space=id WHERE email=? ORDER BY name',
      )
      .bind(email),
    db
      .prepare(
        'SELECT p.*,m.role FROM projects p JOIN members m ON p.space=m.space WHERE m.email=? ORDER BY created DESC',
      )
      .bind(email),
    db.prepare('SELECT * FROM assigned WHERE email=?').bind(email),
    db.prepare('SELECT space FROM requests WHERE email=?').bind(email),
  ])
  const projects = list.results
    .map(({ role, ...p }) => ({
      ...p,
      policy: resolve(
        role,
        rules.results.filter((r) => r.project === p.id),
      ),
    }))
    .filter((p) => p.policy.role !== 'guest')
  return json({
    user: { email, name, subject },
    spaces: spaces.results,
    projects,
    pending: pending.results.map((r) => r.space),
  })
}

async function notify(env, target, space, origin) {
  if (!env.RESEND_API_KEY || !env.INVITE_FROM) return false
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.INVITE_FROM,
        to: [target],
        subject: 'Invitación a Trazo',
        text: `Te habilitaron en el espacio ${space}. Ingresá con esta cuenta de Google en ${origin}/`,
      }),
    })
    return result.ok
  } catch {
    return false
  }
}

export async function access(req, env, email, role, space) {
  const { pathname, origin, searchParams } = new URL(req.url)
  const db = env.DB
  const op = pathname.slice('/api/'.length)
  const denied = () => json('Sin permiso', 403)
  const invalid = () => json('Verificá los datos y el espacio seleccionado.', 400)
  const event = (action, detail) => log(db, space, email, action, detail)
  if (!space) return invalid()
  if (op === 'request' && req.method === 'POST' && !role) {
    if (!(await db.prepare('SELECT id FROM spaces WHERE id=?').bind(space).first()))
      return invalid()
    await db
      .prepare('INSERT OR IGNORE INTO requests VALUES(?,?,?)')
      .bind(space, email, Date.now())
      .run()
    return json(true)
  }
  if (!manage(role)) return denied()
  if (req.method === 'GET') {
    if (op === 'folders') {
      const project = searchParams.get('project')
      if (
        !project ||
        !(await db
          .prepare('SELECT id FROM projects WHERE id=? AND space=?')
          .bind(project, space)
          .first())
      )
        return denied()
      return json(await env.ROOMS.getByName(project).folders())
    }
    if (op !== 'access') return invalid()
    const parts = {
      members: 'SELECT email,role FROM members WHERE space=? ORDER BY email',
      teams: 'SELECT id,name FROM teams WHERE space=? ORDER BY name',
      participants: 'SELECT team,email FROM participants WHERE space=?',
      rules: 'SELECT project,folder,principal,role FROM permissions WHERE space=?',
      requests: 'SELECT email,created FROM requests WHERE space=? ORDER BY created DESC',
      audit: 'SELECT * FROM audit WHERE space=? ORDER BY id DESC LIMIT 100',
    }
    const results = await db.batch(Object.values(parts).map((sql) => db.prepare(sql).bind(space)))
    return json({
      ...Object.fromEntries(Object.keys(parts).map((key, n) => [key, results[n].results])),
      mail: !!(env.RESEND_API_KEY && env.INVITE_FROM),
    })
  }
  const raw = await req.text()
  if (raw.length > 2048) return invalid()
  let input
  try {
    input = raw.startsWith('{') ? JSON.parse(raw) : { email: raw }
  } catch {
    return invalid()
  }
  const target = String(input.email || '')
    .trim()
    .toLowerCase()
  const { team, project, folder = '', principal } = input
  const level = input.role ?? 'editor'
  const member = async (address) =>
    db
      .prepare('SELECT role FROM members WHERE space=? AND email=?')
      .bind(space, address)
      .first('role')
  const isTeam = async (id) =>
    typeof id === 'string' &&
    (await db.prepare('SELECT id FROM teams WHERE space=? AND id=?').bind(space, id).first())
  const writes = []
  let affected,
    onlyProject,
    groupChange = false
  if (['invite', 'remove', 'reject', 'role'].includes(op)) {
    if (!validEmail(target) || email === target) return invalid()
    const existing = await member(target)
    if (existing === 'owner' || (existing === 'admin' && role !== 'owner')) return denied()
    if (op === 'reject') {
      await db.batch([
        db.prepare('DELETE FROM requests WHERE space=? AND email=?').bind(space, target),
        event('Solicitud rechazada', target),
      ])
      return json(true)
    }
    if (op === 'remove') {
      writes.push(
        db
          .prepare("DELETE FROM members WHERE space=? AND email=? AND role!='owner'")
          .bind(space, target),
        db.prepare('DELETE FROM permissions WHERE space=? AND principal=?').bind(space, target),
        event('Acceso revocado', target),
      )
    } else {
      if (!roles.includes(level) && !(level === 'admin' && role === 'owner')) return denied()
      if (op === 'invite' && existing) return json('Esa persona ya pertenece al espacio.', 409)
      if (op === 'role' && !existing) return invalid()
      writes.push(
        op === 'invite'
          ? db.prepare('INSERT INTO members VALUES(?,?,?)').bind(space, target, level)
          : db
              .prepare("UPDATE members SET role=? WHERE space=? AND email=? AND role!='owner'")
              .bind(level, space, target),
        db.prepare('DELETE FROM requests WHERE space=? AND email=?').bind(space, target),
        event(op === 'invite' ? 'Invitación' : 'Rol actualizado', `${target} · ${level}`),
      )
    }
    affected = target
  } else if (op === 'team') {
    const name = String(input.name || '').trim()
    if (!name || name.length > 80) return invalid()
    await db.batch([
      db.prepare('INSERT INTO teams VALUES(?,?,?)').bind(crypto.randomUUID(), space, name),
      event('Grupo creado', name),
    ])
    return json(true)
  } else if (op === 'deleteTeam' && (await isTeam(team))) {
    writes.push(
      db.prepare('DELETE FROM permissions WHERE space=? AND principal=?').bind(space, team),
      db.prepare('DELETE FROM teams WHERE space=? AND id=?').bind(space, team),
      event('Grupo eliminado', team),
    )
    groupChange = true
  } else if (op === 'participant' && (await isTeam(team)) && (await member(target))) {
    writes.push(
      db
        .prepare(
          input.remove
            ? 'DELETE FROM participants WHERE space=? AND team=? AND email=?'
            : 'INSERT OR IGNORE INTO participants VALUES(?,?,?)',
        )
        .bind(space, team, target),
      event(input.remove ? 'Salida de grupo' : 'Alta en grupo', `${target} · ${team}`),
    )
    affected = target
  } else if (op === 'permission') {
    if (
      typeof project !== 'string' ||
      typeof folder !== 'string' ||
      typeof principal !== 'string' ||
      !(await db
        .prepare('SELECT id FROM projects WHERE id=? AND space=?')
        .bind(project, space)
        .first())
    )
      return invalid()
    if ((!roles.includes(level) && level !== 'inherit') || (folder && level === 'guest'))
      return invalid()
    if (validEmail(principal)) {
      if (!roles.includes(await member(principal))) return invalid()
      affected = principal
    } else if (await isTeam(principal)) groupChange = true
    else return invalid()
    if (
      folder &&
      level !== 'inherit' &&
      !(await env.ROOMS.getByName(project).folders()).some((f) => f.id === folder)
    )
      return invalid()
    onlyProject = project
    writes.push(
      level === 'inherit'
        ? db
            .prepare(
              'DELETE FROM permissions WHERE space=? AND project=? AND folder=? AND principal=?',
            )
            .bind(space, project, folder, principal)
        : db
            .prepare('INSERT OR REPLACE INTO permissions VALUES(?,?,?,?,?)')
            .bind(space, project, folder, principal, level),
      event('Permiso actualizado', [principal, project, folder, level].filter(Boolean).join(' · ')),
    )
  } else return invalid()
  const impacted = groupChange
    ? (
        await db
          .prepare('SELECT email FROM participants WHERE space=? AND team=?')
          .bind(space, op === 'deleteTeam' ? team : principal)
          .all()
      ).results.map((row) => row.email)
    : [affected]
  await db.batch(writes)
  if (op === 'invite') {
    const name = await db.prepare('SELECT name FROM spaces WHERE id=?').bind(space).first('name')
    return json({ sent: await notify(env, target, name, origin) })
  }
  const list = onlyProject
    ? [{ id: onlyProject }]
    : (await db.prepare('SELECT id FROM projects WHERE space=?').bind(space).all()).results
  await Promise.all(list.map(({ id }) => env.ROOMS.getByName(id).disconnect('email', impacted)))
  return json(true)
}
