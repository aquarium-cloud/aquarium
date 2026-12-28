import { expect, test } from 'bun:test'
import { bootstrap } from '../src/access'
import { connect } from '../src/db'
import { createApp } from '../src/index'
import { user } from '../src/schema'

test('HTTP: только одноразовая регистрация, закрытые кабинет и управление', async () => {
  const db = connect(':memory:')
  const app = await createApp(db)
  const origin = new URL(Bun.env.APP_URL || 'http://localhost:5173').origin
  const run = (path: string, data?: unknown) =>
    app.handle(
      new Request(`${origin}/api/${path}`, {
        method: data ? 'POST' : 'GET',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    )
  const credentials = { email: 'host@example.org', password: 'example-password', name: 'Алексей' }
  expect((await run('demo', {})).status).toBe(404)
  expect((await run('workspace')).status).toBe(401)
  expect((await run('access')).status).toBe(401)
  expect((await run('auth/sign-up/email', credentials)).status).toBe(400)
  expect((await run('register', credentials)).status).toBe(400)
  expect((await run('register', { ...credentials, token: 'a'.repeat(43) })).status).toBe(403)
  expect(db.select().from(user).all()).toHaveLength(0)
  const { token } = bootstrap(db)
  expect(await (await run('invitation', { token })).json()).toEqual({ owner: true })
  expect((await run('register', { ...credentials, token })).status).toBe(200)
  expect((await run('invitation', { token })).status).toBe(403)
  expect((await run('register', { ...credentials, token })).status).toBe(403)
  expect(db.select().from(user).all()).toHaveLength(1)
  db.$client.close()
})
