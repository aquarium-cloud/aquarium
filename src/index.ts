import { mkdirSync, writeFileSync } from 'node:fs'
import { Elysia, t } from 'elysia'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { cloud, type Identity } from './cloud'
import { CloudError, checkInvitation, directory, invite, register, revoke, setLimits } from './access'
import { connect, type Db } from './db'
import { passwordRecovery } from './mail'
import * as schema from './schema'
import { APP_NAME, CLIENT_IP_HEADER } from '../shared/brand'
import { maximum, type Command } from '../shared/cloud'

const production = Bun.env.NODE_ENV === 'production'
const port = Number(Bun.env.API_PORT || 3001)
if (production && (!Bun.env.APP_URL || !Bun.env.BETTER_AUTH_SECRET))
  throw new Error('Production requires APP_URL and BETTER_AUTH_SECRET.')
const url = new URL(Bun.env.APP_URL || 'http://localhost:5173')
const origins = [url.origin]
if (!production) origins.push('http://127.0.0.1:5173', 'http://localhost:5173')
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
export async function createApp(db: Db, rateLimit = true) {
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
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      sendResetPassword: recovery.send,
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
    },
    rateLimit: { enabled: rateLimit },
  })

  async function identify(request: Request): Promise<Identity> {
    const session = await auth.api.getSession({ headers: request.headers })
    if (!session) throw new CloudError('Войдите в аккаунт.', 401)
    return session.user
  }

  const id = t.String({ format: 'uuid' })
  const name = t.String({ minLength: 1, maxLength: 40 })
  const email = t.String({ format: 'email', maxLength: 254 })
  const token = t.String({ pattern: '^[a-zA-Z0-9_-]{43}$' })
  const limits = t.Object({
    cpu: t.Integer({ minimum: 0, maximum: maximum.cpu }),
    ram: t.Number({ minimum: 0, maximum: maximum.ram, multipleOf: 0.5 }),
    disk: t.Integer({ minimum: 0, maximum: maximum.disk }),
    count: t.Integer({ minimum: 0, maximum: maximum.count }),
  })
  const commandSchema = t.Union([
    t.Object({ type: t.Union([t.Literal('addProject'), t.Literal('renameProject')]), name }),
    t.Object({
      type: t.Literal('create'),
      config: t.Object({
        name,
        kind: t.String(),
        plan: t.Integer({ minimum: 0, maximum: 2 }),
        option: t.String(),
      }),
    }),
    t.Object({ type: t.Literal('rename'), id, name }),
    t.Object({ type: t.Literal('changePlan'), id, plan: t.Integer({ minimum: 0, maximum: 2 }) }),
    t.Object({ type: t.Union([t.Literal('start'), t.Literal('stop'), t.Literal('delete')]), id }),
    t.Object({ type: t.Literal('read') }),
  ])

  return new Elysia()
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
    .post('/api/invitation', ({ body }) => checkInvitation(db, body.token), { body: t.Object({ token }) })
    .post('/api/register', ({ body }) => register(db, body), {
      body: t.Object({
        email,
        name: t.String({ minLength: 1, maxLength: 60 }),
        password: t.String({ minLength: 8, maxLength: 128 }),
        token,
      }),
    })
    .get('/api/access', async ({ request }) => directory(db, (await identify(request)).id))
    .post(
      '/api/access/invite',
      async ({ request, body }) => {
        const { token, expiresAt } = invite(db, (await identify(request)).id, body.email, body.limits)
        const link = new URL('/register', url)
        link.hash = token
        return { link: link.href, expiresAt }
      },
      { body: t.Object({ email, limits }) },
    )
    .post(
      '/api/access/revoke',
      async ({ request, body }) => {
        revoke(db, (await identify(request)).id, body.id)
        return { ok: true }
      },
      { body: t.Object({ id }) },
    )
    .post(
      '/api/access/limits',
      async ({ request, body }) => {
        setLimits(db, (await identify(request)).id, body.id, body.limits)
        return { ok: true }
      },
      { body: t.Object({ id, limits }) },
    )
    .get('/api/workspace', async ({ request, query }) => cloud(db, await identify(request), query.project))
    .post(
      '/api/projects/:id',
      async ({ request, params, body }) => cloud(db, await identify(request), params.id, body as Command),
      { body: commandSchema, params: t.Object({ id }) },
    )
}

if (import.meta.main) {
  const app = await createApp(connect(Bun.env.DATABASE_PATH || './data/cloud.sqlite'))
  app.listen({ port, hostname: Bun.env.API_HOST || '127.0.0.1' })
  console.log(`${APP_NAME}: ${url.origin} (API :${port})`)
}
