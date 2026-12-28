import { and, asc, desc, eq } from 'drizzle-orm'
import {
  DAY,
  MAX_BALANCE,
  MAX_TOPUP,
  catalog,
  kinds,
  locations,
  nextTariff,
  rub,
  tariff,
  type Command,
  type Resource,
  type Workspace,
} from '../shared/cloud'
import { events, projects, resources } from './schema'
import type { Db } from './db'

export class CloudError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

export type Identity = Workspace['profile'] & { owner: string }

function cleanName(value: string) {
  const name = value.trim()
  if (!/^[\p{L}\d][\p{L}\d ._-]{0,39}$/u.test(name))
    throw new CloudError(
      'Введите до 40 символов. Начните с буквы или цифры, используйте пробел, точку, дефис или подчёркивание.',
    )
  return name
}

function seedDemo(db: Db, projectId: string, now: number) {
  const sample: [string, Resource['kind'], number, Resource['region'], string, boolean][] = [
    ['web-production', 'server', 2, 'msk', '192.0.2.48', true],
    ['postgres-main', 'database', 1, 'fra', '198.51.100.12', true],
    ['media-assets', 'storage', 1, 'ams', 's3.ams.example', true],
    ['dev-server', 'server', 0, 'spb', '192.0.2.96', false],
    ['api-gateway', 'app', 2, 'hel', 'api.hel.example', true],
  ]
  const rows = sample.map(([name, kind, plan, region, address, running], i) => ({
    id: crypto.randomUUID(),
    projectId,
    name,
    kind,
    plan,
    region,
    address,
    running,
    option: catalog[kind].options[0],
    paidUntil: running ? now + DAY : now,
    createdAt: now - i * DAY,
  }))
  db.insert(resources).values(rows).run()
  // Keep the detail view, project ledger and chart consistent in the demo too.
  const archived = [
    35, 40, 50, 45, 40, 45, 60, 55, 55, 70, 75, 65, 55, 50, 60, 60, 80, 95, 90, 65, 75, 75, 85, 90, 105, 75,
    55, 30, 30,
  ]
  const charges = [
    ...archived.map((amount, i) => ({
      projectId,
      title: 'Облачные услуги',
      description: 'Архивные ресурсы',
      amount: -amount,
      createdAt: now - (archived.length - i) * DAY,
      unread: false,
    })),
    ...rows.flatMap((row) =>
      Array.from({ length: (row.paidUntil - row.createdAt) / DAY }, (_, i) => ({
        projectId,
        title: 'Оплата за сутки',
        description: row.name,
        resourceId: row.id,
        amount: -tariff(row).daily,
        createdAt: row.createdAt + i * DAY,
        unread: false,
      })),
    ),
  ]
  const balance = 12480
  db.update(projects).set({ balance }).where(eq(projects.id, projectId)).run()
  db.insert(events)
    .values([
      {
        projectId,
        title: 'Пополнение баланса',
        description: 'Тестовое пополнение',
        amount: balance - 5000 - charges.reduce((sum, e) => sum + e.amount, 0),
        createdAt: now - 30 * DAY,
        unread: false,
      },
      ...charges,
      ...rows.map((row) => ({
        projectId,
        title: 'Ресурс создан',
        description: row.name,
        resourceId: row.id,
        createdAt: row.createdAt,
        unread: false,
      })),
      {
        projectId,
        title: 'Пополнение баланса',
        description: 'Тестовое пополнение',
        amount: 5000,
        createdAt: now - DAY / 3,
      },
      {
        projectId,
        title: 'Ресурс остановлен',
        description: 'dev-server',
        resourceId: rows[3].id,
        createdAt: now - DAY / 12,
      },
    ])
    .run()
}

export function cloud(
  db: Db,
  identity: Identity,
  projectId?: string,
  command?: Command,
  now = Date.now(),
): Workspace {
  const { owner, ...profile } = identity
  // Bun's synchronous transaction holds the write lock through debits, resource
  // changes and the corresponding event. No external calls occur inside it.
  return db.transaction(
    () => {
      const list = () =>
        db.select().from(projects).where(eq(projects.owner, owner)).orderBy(asc(projects.createdAt)).all()
      let owned = list()
      function newProject(name: string) {
        if (owned.length >= 20) throw new CloudError('В аккаунте может быть до 20 проектов.')
        if (owned.some((p) => p.name === name)) throw new CloudError('Проект с таким именем уже есть.')
        const id = crypto.randomUUID()
        db.insert(projects).values({ id, name, owner, createdAt: now }).run()
        return id
      }
      if (!owned.length && !command) {
        const id = newProject('Мой проект')
        if (profile.demo) seedDemo(db, id, now)
        owned = list()
      }
      const selected = projectId ? owned.find((p) => p.id === projectId) : owned[0]
      if (!selected) throw new CloudError('Проект не найден.', 404)
      if (command?.type === 'addProject') {
        const id = newProject(cleanName(command.name))
        return cloud(db, identity, id, undefined, now)
      }
      const pid = selected.id
      const inProject = eq(resources.projectId, pid)
      const items = () =>
        db.select().from(resources).where(inProject).orderBy(desc(resources.createdAt)).all()
      const rows = items()
      let balance = selected.balance
      function record(
        title: string,
        description: string,
        amount = 0,
        resourceId?: string,
        createdAt = now,
        paymentKey?: string,
      ) {
        if (balance + amount < 0) throw new CloudError('Недостаточно средств. Пополните баланс проекта.')
        balance += amount
        db.insert(events)
          .values({
            projectId: pid,
            title,
            description,
            amount,
            resourceId,
            createdAt,
            paymentKey,
            unread: amount >= 0,
          })
          .run()
      }
      function update(id: string, values: Partial<Resource>) {
        db.update(resources)
          .set(values)
          .where(and(inProject, eq(resources.id, id)))
          .run()
      }
      function renew(r: Resource, at: number) {
        const plan = nextTariff(r)
        record('Оплата за сутки', r.name, -plan.daily, r.id, at)
        if (r.nextPlan !== null) {
          r.plan = r.nextPlan
          r.nextPlan = null
          record('Тариф изменён', `${r.name} · ${plan.title}`, 0, r.id, at)
        }
        r.paidUntil = at + DAY
        update(r.id, { plan: r.plan, nextPlan: r.nextPlan, paidUntil: r.paidUntil })
      }

      // Settle elapsed 24h periods in chronological order, also after downtime.
      // Stopping does not forfeit a paid interval. New funds cannot pay past debt.
      const due = rows.filter((r) => r.running && r.paidUntil <= now)
      while (due.length) {
        due.sort((a, b) => a.paidUntil - b.paidUntil || a.id.localeCompare(b.id))
        const r = due[0]
        const cost = nextTariff(r).daily
        if (balance < cost) {
          r.running = false
          update(r.id, { running: false })
          record('Недостаточно средств', `${r.name} остановлен`, 0, r.id, r.paidUntil)
        } else {
          renew(r, r.paidUntil)
        }
        if (!r.running || r.paidUntil > now) due.shift()
      }

      const uniqueName = (value: string, except?: string) => {
        const name = cleanName(value)
        if (rows.some((r) => r.id !== except && r.name.toLowerCase() === name.toLowerCase()))
          throw new CloudError('Ресурс с таким именем уже есть в этом проекте.')
        return name
      }
      if (command) {
        switch (command.type) {
          case 'read':
            db.update(events).set({ unread: false }).where(eq(events.projectId, pid)).run()
            break
          case 'renameProject': {
            const name = cleanName(command.name)
            if (owned.some((p) => p.name === name && p.id !== pid))
              throw new CloudError('Проект с таким именем уже есть.')
            db.update(projects).set({ name }).where(eq(projects.id, pid)).run()
            record('Проект переименован', `${selected.name} → ${name}`)
            selected.name = name
            break
          }
          case 'topup': {
            const previous = db
              .select()
              .from(events)
              .where(and(eq(events.projectId, pid), eq(events.paymentKey, command.key)))
              .get()
            if (previous) {
              if (previous.amount !== command.amount)
                throw new CloudError(
                  'Пополнение с другой суммой уже проведено. Проверьте историю операций.',
                  409,
                )
              break
            }
            if (
              !Number.isInteger(command.amount) ||
              command.amount < 1 ||
              command.amount > MAX_TOPUP ||
              balance + command.amount > MAX_BALANCE
            )
              throw new CloudError(`Сумма от 1 до ${rub(MAX_TOPUP)}. Лимит баланса — ${rub(MAX_BALANCE)}.`)
            record('Пополнение баланса', 'Тестовое пополнение', command.amount, undefined, now, command.key)
            break
          }
          case 'create': {
            if (rows.length >= 100) throw new CloudError('В проекте может быть до 100 ресурсов.')
            const { kind, plan, region, option } = command.config
            if (
              !kinds.includes(kind) ||
              !locations.includes(region) ||
              !Number.isInteger(plan) ||
              !catalog[kind].plans[plan] ||
              !catalog[kind].options.some((o) => o === option)
            )
              throw new CloudError('Проверьте конфигурацию ресурса.')
            const name = uniqueName(command.config.name)
            const id = crypto.randomUUID()
            const address = `${id.slice(0, 8)}.${region}.example`
            record('Оплата за сутки', name, -tariff(command.config).daily, id)
            db.insert(resources)
              .values({
                id,
                projectId: pid,
                name,
                kind,
                plan,
                region,
                option,
                address,
                createdAt: now,
                running: true,
                paidUntil: now + DAY,
              })
              .run()
            record('Ресурс создан', name, 0, id)
            break
          }
          default: {
            const r = rows.find((row) => row.id === command.id)
            if (!r) throw new CloudError('Ресурс не найден.', 404)
            if (command.type === 'delete') {
              db.delete(resources)
                .where(and(inProject, eq(resources.id, r.id)))
                .run()
              record('Ресурс удалён', r.name, 0, r.id)
            } else if (command.type === 'rename') {
              const name = uniqueName(command.name, r.id)
              update(r.id, { name })
              record('Ресурс переименован', `${r.name} → ${name}`, 0, r.id)
            } else if (command.type === 'changePlan') {
              const plan = catalog[r.kind].plans[command.plan]
              if (!Number.isInteger(command.plan) || !plan) throw new CloudError('Тариф не найден.')
              if (command.plan === (r.nextPlan ?? r.plan)) break
              const cancel = command.plan === r.plan
              update(r.id, { nextPlan: cancel ? null : command.plan })
              record(
                cancel ? 'Смена тарифа отменена' : 'Смена тарифа запланирована',
                `${r.name} · ${plan.title}`,
                0,
                r.id,
              )
            } else if (command.type === 'start' && !r.running) {
              if (r.paidUntil <= now) renew(r, now)
              update(r.id, { running: true })
              record('Ресурс запущен', r.name, 0, r.id)
            } else if (command.type === 'stop' && r.running) {
              update(r.id, { running: false })
              record('Ресурс остановлен', r.name, 0, r.id)
            }
          }
        }
      }
      if (balance !== selected.balance) db.update(projects).set({ balance }).where(eq(projects.id, pid)).run()
      const history = db
        .select()
        .from(events)
        .where(eq(events.projectId, pid))
        .orderBy(desc(events.createdAt), desc(events.id))
        .all()
      return {
        profile,
        projects: owned.map(({ id, name }) => ({ id, name })),
        project: { id: pid, name: selected.name, balance },
        resources: items(),
        events: history.map(({ paymentKey: _, ...event }) => event),
        now,
      }
    },
    { behavior: 'immediate' },
  )
}
