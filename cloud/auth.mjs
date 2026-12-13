import { createRemoteJWKSet, jwtVerify } from 'jose'

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export const json = (data, status = 200, cookie) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...(cookie ? { 'Set-Cookie': cookie } : {}),
    },
  })
const cookie = (name, value, seconds) =>
  `${name}=${value}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seconds}`
function value(req, key) {
  return req.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((s) => s.startsWith(key + '='))
    ?.slice(key.length + 1)
}
async function hash(s) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(bytes)].map((n) => n.toString(16).padStart(2, '0')).join('')
}
export function challenge(env) {
  const nonce = crypto.randomUUID()
  return json(
    { client: env.GOOGLE_CLIENT_ID || '', nonce },
    200,
    cookie('__Host-nonce', nonce, 300),
  )
}
export async function login(req, env) {
  const nonce = value(req, '__Host-nonce')
  if (!nonce || !env.GOOGLE_CLIENT_ID || !env.ADMIN_EMAIL) return json('Acceso sin configurar', 403)
  let payload
  try {
    const credential = await req.text()
    if (credential.length > 8192) throw Error()
    ;({ payload } = await jwtVerify(credential, keys, {
      issuer: ['accounts.google.com', 'https://accounts.google.com'],
      audience: env.GOOGLE_CLIENT_ID,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'email', 'exp', 'iat'],
      maxTokenAge: '5m',
    }))
    if (
      payload.nonce !== nonce ||
      payload.email_verified !== true ||
      typeof payload.email !== 'string'
    )
      throw Error()
  } catch {
    return json('No se pudo validar tu identidad. Recargá e intentá de nuevo.', 401)
  }
  const email = payload.email.toLowerCase()
  const db = env.DB
  const first = await db.prepare('SELECT space FROM members WHERE email=?').bind(email).first()
  const admin = env.ADMIN_EMAIL.trim().toLowerCase() === email
  if (!first && !admin) return json('Pedile al propietario que habilite tu correo.', 403)
  const token = crypto.randomUUID() + crypto.randomUUID()
  const seconds = 86400
  const writes = [
    db.prepare('DELETE FROM sessions WHERE expires<=?').bind(Date.now()),
    db
      .prepare(
        `INSERT INTO users VALUES(?,?,?) ON CONFLICT(subject) DO UPDATE SET name=excluded.name,email=excluded.email`,
      )
      .bind(payload.sub, email, payload.name || email),
    db
      .prepare('INSERT INTO sessions VALUES(?,?,?)')
      .bind(await hash(token), payload.sub, Date.now() + seconds * 1000),
  ]
  if (admin) {
    writes.push(
      db.prepare("INSERT OR IGNORE INTO spaces VALUES('default','Mi organización')"),
      db.prepare("INSERT OR IGNORE INTO members VALUES('default',?,'owner')").bind(email),
    )
  }
  await db.batch(writes)
  return json(true, 200, cookie('__Host-trazo', token, seconds))
}
export async function session(req, db) {
  const token = value(req, '__Host-trazo')
  if (!token) return
  return db
    .prepare(
      `SELECT digest,expires,email,name,subject FROM sessions JOIN users USING(subject)
    WHERE digest=? AND expires>?`,
    )
    .bind(await hash(token), Date.now())
    .first()
}
export const clearCookie = () => cookie('__Host-trazo', '', 0)
