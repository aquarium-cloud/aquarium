import { expect, request, type APIRequestContext, type Page } from '@playwright/test'
import type { Kind, Workspace } from '../../src/lib/generated/api'

export const origin = 'http://127.0.0.1:3457'
export const headers = { Origin: origin }
export async function post(api: APIRequestContext, path: string, data: unknown) {
  const res = await api.post(`${origin}/api/${path}`, { headers, data })
  expect(res.ok(), `${path}: ${res.status()}`).toBeTruthy()
  return res.json()
}
export async function owner(api: APIRequestContext) {
  return post(api, 'auth/sign-in/email', { email: 'owner@example.com', password: Bun.env.E2E_OWNER_PASSWORD })
}
let ownerState: Awaited<ReturnType<APIRequestContext['storageState']>> | undefined
export async function invitation(email: string) {
  const api = await request.newContext({ storageState: ownerState })
  try {
    if (!ownerState) {
      await owner(api)
      ownerState = await api.storageState()
    }
    const { link } = await post(api, 'access/invite', {
      email,
      limits: { cpu: 12, ram: 16, disk: 300, count: 10 },
    })
    return new URL(link).hash.slice(1)
  } finally {
    await api.dispose()
  }
}
export async function join(api: APIRequestContext, email = `${crypto.randomUUID()}@example.com`) {
  const account = { email, password: 'before-reset-password' }
  const token = await invitation(email)
  const { id } = await post(api, 'register', { ...account, name: 'Анна', token })
  await post(api, 'auth/sign-in/email', account)
  return id
}
export async function project(page: Page) {
  const api = page.request
  await join(api)
  const { project } = await (await api.get(`${origin}/api/workspace`)).json()
  const { catalog } = await (await api.get(`${origin}/api/catalog`)).json()
  const command = (data: unknown): Promise<Workspace> => post(api, `projects/${project.id}`, data)
  const add = async (kind: Kind, name: string) => {
    const state = await command({
      type: 'create',
      config: { kind, name, option: catalog[kind].options[0], plan: 0 },
    })
    return state.resources.find((r) => r.name === name)!
  }
  await add('app', 'api-gateway')
  const dev = await add('server', 'dev-server')
  await add('database', 'postgres-main')
  await add('storage', 'backups')
  const web = await add('server', 'web-production')
  await command({ type: 'stop', id: dev.id })
  await command({ type: 'stop', id: web.id })
  await command({ type: 'start', id: web.id })
  await command({ type: 'changePlan', id: web.id, plan: 1 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Обзор', level: 1 })).toBeVisible()
  return dev
}
