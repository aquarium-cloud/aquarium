import { describe, expect, test } from 'bun:test'
import { DAY, MAX_BALANCE, MAX_TOPUP, tariff, type Command, type Configuration } from '../shared/cloud'
import { cloud, CloudError } from '../src/cloud'
import { connect } from '../src/db'

const user = { owner: 'user:1', demo: false, email: 'test@example.com', name: 'Иван' }
const other = { ...user, owner: 'user:2' }
const config: Configuration = {
  kind: 'server',
  region: 'msk',
  plan: 1,
  option: 'Ubuntu 24.04',
  name: 'test-vm',
}
const topup = (amount: number) => ({ type: 'topup', key: crypto.randomUUID(), amount }) as const
const start = 1_800_000_000_000
function setup() {
  const db = connect(':memory:')
  const { project } = cloud(db, user, undefined, undefined, start)
  const run = (command?: Command, time = start) => cloud(db, user, project.id, command, time)
  return { db, project, run }
}

describe('Учёт ресурсов и баланс проекта', () => {
  test('регистрация начинает пустой проект, демо содержит отдельный сбалансированный журнал', () => {
    const { db, run } = setup()
    expect(run().resources).toHaveLength(0)
    expect(run().project.balance).toBe(0)
    const demo = cloud(db, { ...user, owner: 'demo:a', demo: true })
    expect(demo.resources).toHaveLength(5)
    expect(demo.events.reduce((sum, e) => sum + e.amount, 0)).toEqual(demo.project.balance)
    for (const resource of demo.resources) {
      const charges = demo.events.filter((e) => e.resourceId === resource.id && e.amount < 0)
      expect(charges.length).toBe((resource.paidUntil - resource.createdAt) / DAY)
      expect(charges.every((e) => e.amount === -tariff(resource).daily)).toBe(true)
    }
    expect(() => cloud(db, user, demo.project.id)).toThrow(CloudError)
  })
  test('повтор запроса пополнения по одному ключу не удваивает сумму', () => {
    const { run } = setup()
    const add = topup(100)
    run(add)
    const state = run(add)
    expect(state.events).toHaveLength(1)
    expect(state.project.balance).toBe(100)
    expect(() => run({ ...add, amount: 200 })).toThrow('уже проведено')
    expect(() => run(topup(-1))).toThrow(CloudError)
    expect(() => run(topup(0.1))).toThrow(CloudError)
  })
  test('лимиты одного платежа и баланса проверяются до записи в журнал', () => {
    const { run } = setup()
    expect(() => run(topup(MAX_TOPUP + 1))).toThrow(CloudError)
    for (let i = 0; i < MAX_BALANCE / MAX_TOPUP; i++) run(topup(MAX_TOPUP))
    expect(run().project.balance).toBe(MAX_BALANCE)
    expect(() => run(topup(1))).toThrow(CloudError)
    expect(run().events).toHaveLength(MAX_BALANCE / MAX_TOPUP)
  })
  test('при нехватке средств, недопустимой конфигурации и дубле имени нет частичных изменений', () => {
    const { run } = setup()
    expect(() => run({ type: 'create', config })).toThrow('Недостаточно')
    expect(run().events).toHaveLength(0)
    run(topup(60))
    expect(() => run({ type: 'create', config: { ...config, plan: 22 } })).toThrow('конфигурацию')
    expect(() => run({ type: 'create', config: { ...config, option: 'Unknown' } })).toThrow('конфигурацию')
    run({ type: 'create', config })
    expect(() => run({ type: 'create', config: { ...config, name: ' Test-vm ' } })).toThrow('именем')
    expect(run().project.balance).toBe(30)
    expect(run().resources).toHaveLength(1)
  })
  test('списания через каждые 24 часа, в том числе за пропущенное время, без овердрафта', () => {
    const { run } = setup()
    run(topup(95))
    const id = run({ type: 'create', config }).resources[0].id
    expect(run(undefined, start + DAY - 1).project.balance).toBe(65)
    expect(run(undefined, start + DAY).project.balance).toBe(35)
    const later = run(topup(100), start + DAY * 7)
    expect(later.project.balance).toBe(105)
    expect(later.resources[0].running).toBe(false)
    expect(later.events.filter((e) => e.amount < 0)).toHaveLength(3)
    const next = run({ type: 'start', id }, start + DAY * 7)
    expect(next.resources[0].paidUntil).toBe(start + DAY * 8)
    expect(next.project.balance).toBe(75)
    expect(next.events.reduce((sum, e) => sum + e.amount, 0)).toBe(next.project.balance)
  })
  test('при остановке сохраняются оплаченные сутки, после удаления сохраняется история', () => {
    const { run } = setup()
    run(topup(100))
    const { id } = run({ type: 'create', config }).resources[0]
    run({ type: 'stop', id }, start + 20)
    const again = run({ type: 'start', id }, start + 40)
    expect(again.project.balance).toBe(70)
    expect(again.resources[0].paidUntil).toBe(start + DAY)
    run({ type: 'stop', id }, start + 80)
    expect(run(undefined, start + 5 * DAY).project.balance).toBe(70)
    run({ type: 'rename', name: 'demo', id }, start + 5 * DAY)
    run({ type: 'delete', id }, start + 5 * DAY)
    const state = run(undefined, start + 6 * DAY)
    expect(state.resources).toHaveLength(0)
    expect(state.events[0].description).toBe('demo')
    expect(state.events.filter((e) => e.amount !== 0)).toHaveLength(2)
  })
  test('списания разных ресурсов проходят по времени, даже после перерыва', () => {
    const { run } = setup()
    run(topup(90))
    run({ type: 'create', config })
    run({ type: 'create', config: { ...config, name: 'second' } }, start + 1000)
    const result = run(undefined, start + 4 * DAY)
    const payments = result.events.filter((e) => e.amount < 0)
    expect(payments.map((e) => e.createdAt)).toEqual([start + DAY, start + 1000, start])
    expect(payments[0].description).toBe('test-vm')
    expect(result.project.balance).toBe(0)
    expect(result.resources.every((r) => !r.running)).toBe(true)
  })
  test('тариф меняется при следующей оплате и может быть отменён', () => {
    const { run } = setup()
    run(topup(100))
    const { id } = run({ type: 'create', config }).resources[0]
    const next = run({ type: 'changePlan', id, plan: 2 })
    expect(next.resources[0].plan).toBe(1)
    expect(next.resources[0].nextPlan).toBe(2)
    expect(next.project.balance).toBe(70)
    const cancelled = run({ type: 'changePlan', id, plan: 1 })
    expect(cancelled.resources[0].nextPlan).toBeNull()
    run({ type: 'changePlan', id, plan: 0 })
    const renewed = run(undefined, start + DAY)
    expect(renewed.project.balance).toBe(55)
    expect(renewed.resources[0].plan).toBe(0)
    expect(renewed.resources[0].nextPlan).toBeNull()
    run({ type: 'stop', id }, start + DAY + 10)
    run({ type: 'changePlan', id, plan: 2 }, start + DAY + 20)
    expect(() => run({ type: 'start', id }, start + DAY * 2)).toThrow('Недостаточно')
    run(topup(5), start + DAY * 2)
    expect(run({ type: 'start', id }, start + DAY * 2).resources[0].plan).toBe(2)
  })
  test('пользователь и проект не могут прочитать или изменить чужие записи', () => {
    const { db, project, run } = setup()
    run(topup(100))
    const { id } = run({ type: 'create', config }).resources[0]
    const second = run({ type: 'addProject', name: 'Второй проект' })
    expect(second.projects).toHaveLength(2)
    expect(second.project.balance).toBe(0)
    expect(() => cloud(db, user, second.project.id, { type: 'delete', id })).toThrow(CloudError)
    expect(() => cloud(db, other, project.id)).toThrow(CloudError)
    expect(() => cloud(db, other, project.id, topup(100))).toThrow(CloudError)
    expect(() => cloud(db, other, project.id, { type: 'stop', id })).toThrow(CloudError)
    expect(run().resources[0].running).toBe(true)
    expect(run().project.balance).toBe(70)
    expect(run({ type: 'read' }).events.every((e) => !e.unread)).toBe(true)
  })
})
