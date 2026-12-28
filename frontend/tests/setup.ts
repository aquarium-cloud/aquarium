import { request } from '@playwright/test'
import { post } from './accounts'
import { rm } from 'node:fs/promises'

export default async function setup() {
  const dir = Bun.env.E2E_DIR!
  if (!/^data\/e2e-[\da-f-]{36}$/.test(dir)) throw new Error('Invalid test directory')
  const api = await request.newContext()
  try {
    const url = new URL(await Bun.file(`../${dir}/owner-link.txt`).text())
    await post(api, 'register', {
      email: 'owner@example.com',
      name: 'Владелец',
      password: Bun.env.E2E_OWNER_PASSWORD,
      token: url.hash.slice(1),
    })
  } finally {
    await api.dispose()
  }
  return async () => rm(`../${dir}`, { recursive: true, force: true })
}
