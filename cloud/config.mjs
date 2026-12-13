import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const config = JSON.parse(readFileSync('wrangler.json', 'utf8'))
const id = process.env.TRAZO_D1_ID
if (
  !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ||
  id === config.d1_databases[0].database_id
)
  throw Error('Configurá TRAZO_D1_ID')
config.d1_databases[0].database_id = id
const { ADMIN_EMAIL, GOOGLE_CLIENT_ID } = process.env
if (!ADMIN_EMAIL?.includes('@') || !GOOGLE_CLIENT_ID?.endsWith('.apps.googleusercontent.com'))
  throw Error('Configurá ADMIN_EMAIL y GOOGLE_CLIENT_ID')
mkdirSync('.wrangler', { recursive: true })
writeFileSync('.wrangler/cloud-secrets.json', JSON.stringify({ ADMIN_EMAIL, GOOGLE_CLIENT_ID }), {
  mode: 0o600,
})
writeFileSync('wrangler.deploy.json', JSON.stringify(config))
