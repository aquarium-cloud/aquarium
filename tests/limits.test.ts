import { expect, test } from 'bun:test'
import { bootstrap, checkInvitation, directory, invite, register, revoke, setLimits } from '../src/access'
import { connect } from '../src/db'
import { cloud } from '../src/cloud'
import { invitations } from '../src/schema'
import { blank, defaults, type Configuration } from '../shared/cloud'

const email = 'friend@example.org'
const account = { name: 'Миша', email, password: 'test-password' }
const server: Configuration = { kind: 'server', name: 'test-vm', plan: 0, option: 'Ubuntu 24.04' }
const file: Configuration = { kind: 'storage', name: 'files', plan: 0, option: 'S3' }
async function setup() {
  const db = connect(':memory:')
  const { id: admin } = await register(db, {
    ...account,
    email: 'owner@example.org',
    token: bootstrap(db).token,
  })
  const join = async () => {
    const { token } = invite(db, admin, email, defaults)
    const { id } = await register(db, { ...account, token })
    const friend = { id, name: account.name, email }
    const project = cloud(db, friend).project.id
    return { friend, project }
  }
  return { db, admin, join }
}

test('Локальная ссылка выдаётся до регистрации первого владельца, предыдущая отзывается', async () => {
  const db = connect(':memory:')
  const old = bootstrap(db)
  const next = bootstrap(db)
  expect(checkInvitation(db, next.token)).toEqual({ owner: true })
  await expect(register(db, { ...account, token: old.token })).rejects.toThrow('Ссылка не действует')
  const owner = await register(db, { ...account, token: next.token })
  expect(directory(db, owner.id).members[0].owner).toBe(true)
  expect(() => bootstrap(db)).toThrow('владелец')
})
test('Отзыв и истечение срока блокируют регистрацию; ссылка не хранится в базе в открытом виде', async () => {
  const { db, admin } = await setup()
  const first = invite(db, admin, email, defaults)
  expect(JSON.stringify(db.select().from(invitations).all())).not.toContain(first.token)
  const list = directory(db, admin)
  expect(list.invitations[0]).not.toHaveProperty('digest')
  expect(() => invite(db, admin, email, defaults)).toThrow('уже есть')
  revoke(db, admin, list.invitations[0].id)
  await expect(register(db, { ...account, token: first.token })).rejects.toThrow('Ссылка не действует')
  const { token } = invite(db, admin, email, defaults)
  db.update(invitations)
    .set({ expiresAt: Date.now() - 1 })
    .run()
  await expect(register(db, { ...account, token })).rejects.toThrow('Ссылка не действует')
  expect(directory(db, admin).invitations).toHaveLength(0)
})
test('Приглашение привязано к адресу и используется один раз, даже при двух одновременных запросах', async () => {
  const { db, admin } = await setup()
  const { token } = invite(db, admin, email.toUpperCase(), defaults)
  expect(checkInvitation(db, token)).toEqual({ owner: false })
  await expect(register(db, { ...account, email: 'wrong@example.org', token })).rejects.toThrow(
    'Проверьте почту',
  )
  const result = await Promise.allSettled([
    register(db, { ...account, token }),
    register(db, { ...account, token }),
  ])
  expect(result.filter((item) => item.status === 'fulfilled')).toHaveLength(1)
  expect(directory(db, admin).members).toHaveLength(2)
  expect(directory(db, admin).invitations).toHaveLength(0)
  await expect(register(db, { ...account, token })).rejects.toThrow('Ссылка не действует')
})
test('Только владелец видит пользователей, выдаёт и отзывает ссылки, меняет лимиты', async () => {
  const { db, admin, join } = await setup()
  const { friend } = await join()
  expect(cloud(db, friend).profile.owner).toBe(false)
  expect(() => directory(db, friend.id)).toThrow('владельцу')
  expect(() => invite(db, friend.id, 'new@example.org', defaults)).toThrow('владельцу')
  expect(() => revoke(db, friend.id, 'any')).toThrow('владельцу')
  expect(() => setLimits(db, friend.id, friend.id, defaults)).toThrow('владельцу')
  for (const invalid of [{ count: -1 }, { disk: 1.5 }, { cpu: NaN }, { ram: 0.1 }]) {
    expect(() => setLimits(db, admin, friend.id, { ...defaults, ...invalid })).toThrow('лимит')
  }
  setLimits(db, admin, friend.id, blank())
  expect(cloud(db, friend).limits).toEqual(blank())
})
test('Создание и смена размера учитывают все проекты, в том числе остановленные ресурсы и место S3', async () => {
  const { db, admin, join } = await setup()
  const { friend, project } = await join()
  const first = cloud(db, friend, project, { type: 'create', config: server })
  expect(first.usage).toEqual({ cpu: 1, ram: 2, disk: 30, count: 1 })
  const id = first.resources[0].id
  cloud(db, friend, project, { type: 'stop', id })
  const second = cloud(db, friend, project, { type: 'addProject', name: 'QA' }).project.id
  expect(cloud(db, friend, second, { type: 'create', config: file }).usage.disk).toBe(80)
  expect(() => cloud(db, friend, second, { type: 'create', config: server })).toThrow('Диск')
  expect(() => cloud(db, friend, project, { type: 'changePlan', id, plan: 1 })).toThrow('Диск')
  expect(cloud(db, friend, project).events).toHaveLength(2)
  expect(() => setLimits(db, admin, friend.id, { ...defaults, disk: 70 })).toThrow('Уже занято')
  setLimits(db, admin, friend.id, { ...defaults, disk: 110 })
  expect(cloud(db, friend, project, { type: 'changePlan', id, plan: 1 }).usage.disk).toBe(110)
  expect(cloud(db, friend, project, { type: 'start', id }).usage.disk).toBe(110)
  expect(cloud(db, friend, project, { type: 'delete', id }).usage).toEqual({
    cpu: 0,
    ram: 0,
    disk: 50,
    count: 1,
  })
  expect(cloud(db, friend, second, { type: 'create', config: server }).resources).toHaveLength(2)
})
test('Каждый лимит проверяется до записи. Для приложения доступна половина гигабайта', async () => {
  const { db, admin, join } = await setup()
  const { friend, project } = await join()
  for (const key of ['count', 'disk', 'cpu', 'ram']) {
    setLimits(db, admin, friend.id, { ...defaults, [key]: 0 })
    expect(() => cloud(db, friend, project, { type: 'create', config: server })).toThrow('лимита')
  }
  setLimits(db, admin, friend.id, { ...defaults, ram: 0.5 })
  const state = cloud(db, friend, project, {
    type: 'create',
    config: { ...server, kind: 'app', option: 'Bun 1.4' },
  })
  expect(state.usage.ram).toBe(0.5)
  expect(state.events).toHaveLength(1)
  expect(state.project).not.toHaveProperty('balance')
})
test('Изоляция проектов, имена, смена статуса, история и проверка конфигурации', async () => {
  const { db, admin, join } = await setup()
  const { friend, project } = await join()
  for (const invalid of [{ plan: 4 }, { option: 'Unknown' }, { name: '***' }])
    expect(() => cloud(db, friend, project, { type: 'create', config: { ...server, ...invalid } })).toThrow()
  const id = cloud(db, friend, project, { type: 'create', config: server }).resources[0].id
  expect(() =>
    cloud(db, friend, project, { type: 'create', config: { ...server, name: ' Test-vm ' } }),
  ).toThrow('именем')
  const other = cloud(db, friend, project, { type: 'addProject', name: 'QA' })
  expect(() => cloud(db, friend, other.project.id, { type: 'delete', id })).toThrow('не найден')
  expect(() => cloud(db, { ...friend, id: admin }, project)).toThrow('не найден')
  cloud(db, friend, project, { type: 'rename', name: 'renamed', id })
  expect(cloud(db, friend, project, { type: 'stop', id }).resources[0].running).toBe(false)
  expect(cloud(db, friend, project, { type: 'read' }).events.every((e) => !e.unread)).toBe(true)
  expect(cloud(db, friend, project, { type: 'delete', id }).events[0].description).toBe('renamed')
})
