import { mkdirSync, writeFileSync } from 'node:fs'
import { Elysia, t } from 'elysia'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { and, eq, like, lt, sql } from 'drizzle-orm'
import { cloud, CloudError, type Identity } from './cloud'
import { connect } from './db'
import { passwordRecovery } from './mail'
import * as schema from './schema'
import { APP_NAME, CLIENT_IP_HEADER } from '../shared/brand'
import { DAY, MAX_TOPUP, type Command } from '../shared/cloud'

const production = Bun.env.NODE_ENV === 'production'
const port = Number(Bun.env.API_PORT || 3001)
if (production && (!Bun.env.APP_URL || !Bun.env.BETTER_AUTH_SECRET))
  throw new Error('Production requires APP_URL and BETTER_AUTH_SECRET.')
const url = new URL(Bun.env.APP_URL || 'http://localhost:5173')
const origins = [url.origin]
if (!production) origins.push('http://127.0.0.1:5173', 'http://localhost:5173')
const db = connect(Bun.env.DATABASE_PATH || './data/cloud.sqlite')
function randomToken(size: number) {
  return crypto.getRandomValues(new Uint8Array(size)).toBase64({ alphabet: 'base64url', omitPadding: true })
}
async function developmentSecret() {
  const file = Bun.file('data/dev-secret')
  if (!(await file.exists())) {
    mkdirSync('data', { recursive: true, mode: 0o700 })
    // Exclusive create: a second dev server must never overwrite an existing secret.
    writeFileSync('data/dev-secret', randomToken(48), { flag: 'wx', mode: 0o600 })
  }
  return (await file.text()).trim()
}
const recovery = passwordRecovery(url)
const auth = betterAuth({
  appName: APP_NAME,
  baseURL: url.origin,
  trustedOrigins: origins,
  secret: Bun.env.BETTER_AUTH_SECRET || (await developmentSecret()),
  advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    sendResetPassword: recovery.send,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
  },
  rateLimit: { enabled: true },
})

const demoOwner = (token: string) => `demo:${Bun.SHA256.hash(token, 'hex')}`
const demoProfile = { demo: true, name: 'Алексей Смирнов', email: 'alex@example.com' }
const expireDemos = () => {
  const { projects } = schema
  const expired = db
    .select({ owner: projects.owner })
    .from(projects)
    .where(like(projects.owner, 'demo:%'))
    .groupBy(projects.owner)
    .having(lt(sql`min(${projects.createdAt})`, Date.now() - 7 * DAY))
  db.delete(projects)
    .where(and(like(projects.owner, 'demo:%'), sql`${projects.owner} IN (${expired})`))
    .run()
}
expireDemos()
setInterval(expireDemos, 60 * 60 * 1000).unref()
async function identify(request: Request, token: unknown): Promise<Identity | null> {
  const session = await auth.api.getSession({ headers: request.headers })
  if (session) {
    const { id, name, email } = session.user
    return { owner: `user:${id}`, demo: false, name, email }
  }
  if (typeof token === 'string') {
    const owner = demoOwner(token)
    const first = db
      .select({ createdAt: schema.projects.createdAt })
      .from(schema.projects)
      .where(eq(schema.projects.owner, owner))
      .orderBy(schema.projects.createdAt)
      .get()
    if (first && first.createdAt > Date.now() - 7 * DAY) return { owner, ...demoProfile }
  }
  return null
}

const id = t.String({ format: 'uuid' })
const name = t.String({ minLength: 1, maxLength: 40 })
const commandSchema = t.Union([
  t.Object({ type: t.Union([t.Literal('addProject'), t.Literal('renameProject')]), name }),
  t.Object({
    type: t.Literal('create'),
    config: t.Object({
      name,
      kind: t.String(),
      region: t.String(),
      plan: t.Integer({ minimum: 0, maximum: 2 }),
      option: t.String(),
    }),
  }),
  t.Object({ type: t.Literal('rename'), id, name }),
  t.Object({ type: t.Literal('changePlan'), id, plan: t.Integer({ minimum: 0, maximum: 2 }) }),
  t.Object({ type: t.Union([t.Literal('start'), t.Literal('stop'), t.Literal('delete')]), id }),
  t.Object({ type: t.Literal('topup'), amount: t.Integer({ minimum: 1, maximum: MAX_TOPUP }), key: id }),
  t.Object({ type: t.Literal('read') }),
])

const app = new Elysia()
  .onError(({ error, code, status }) => {
    if (error instanceof CloudError) return status(error.status, { message: error.message })
    if (code === 'VALIDATION' || code === 'PARSE')
      return status(400, { message: 'Проверьте введённые данные.' })
    if (code === 'NOT_FOUND') return status(404, { message: 'Страница не найдена.' })
    console.error(error)
    return status(500, { message: 'Не удалось выполнить операцию. Попробуйте ещё раз.' })
  })
  .onRequest(({ request, status, set }) => {
    set.headers['cache-control'] = 'no-store'
    set.headers['x-content-type-options'] = 'nosniff'
    set.headers['x-frame-options'] = 'DENY'
    if (
      request.method !== 'GET' &&
      request.method !== 'HEAD' &&
      !origins.includes(request.headers.get('origin') ?? '')
    )
      return status(403, { message: 'Запрос с неизвестного сайта.' })
  })
  .get('/api/recovery', () => ({ delivery: recovery.delivery }))
  .all(
    '/api/auth/*',
    ({ request, server }) => {
      const peer = server?.requestIP(request)?.address ?? '127.0.0.1'
      const forwarded = peer === Bun.env.TRUSTED_PROXY_IP && request.headers.get(CLIENT_IP_HEADER)
      request.headers.set(CLIENT_IP_HEADER, forwarded || peer)
      return auth.handler(request)
    },
    { parse: 'none' },
  )
  .post('/api/demo', async ({ request, cookie }) => {
    const existing = await identify(request, cookie.demo.value)
    if (existing) {
      if (!existing.demo && cookie.demo.value) cookie.demo.remove()
      return cloud(db, existing)
    }
    const token = randomToken(32)
    cookie.demo.set({
      value: token,
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: url.protocol === 'https:',
      maxAge: 7 * 86400,
    })
    return cloud(db, { owner: demoOwner(token), ...demoProfile })
  })
  .get('/api/workspace', async ({ request, query, cookie, status }) => {
    const identity = await identify(request, cookie.demo.value)
    if (!identity) return status(401, { message: 'Войдите в аккаунт.' })
    if (!identity.demo && cookie.demo.value) cookie.demo.remove()
    return cloud(db, identity, query.project)
  })
  .post(
    '/api/projects/:id',
    async ({ request, params, body, cookie, status }) => {
      const identity = await identify(request, cookie.demo.value)
      if (!identity) return status(401, { message: 'Войдите в аккаунт.' })
      return cloud(db, identity, params.id, body as Command)
    },
    { body: commandSchema, params: t.Object({ id }) },
  )

app.listen({ port, hostname: Bun.env.API_HOST || '127.0.0.1' })
console.log(`${APP_NAME}: ${url.origin} (API :${port})`)
