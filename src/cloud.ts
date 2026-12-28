import { and, asc, desc, eq } from 'drizzle-orm'
import {
  allocated,
  capacity,
  catalog,
  excess,
  kinds,
  labels,
  location,
  type Command,
  type Resource,
  type Workspace,
} from '../shared/cloud'
import { CloudError, membership, usageFor } from './access'
import { events, projects, resources } from './schema'
import type { Db } from './db'

export type Identity = { id: string; name: string; email: string }

function cleanName(value: string) {
  const name = value.trim()
  if (!/^[\p{L}\d][\p{L}\d ._-]{0,39}$/u.test(name))
    throw new CloudError(
      'Введите до 40 символов. Начните с буквы или цифры, используйте пробел, точку, дефис или подчёркивание.',
    )
  return name
}

export function cloud(db: Db, identity: Identity, projectId?: string, command?: Command): Workspace {
  // Count every reserved resource (including stopped ones) across all projects
  // while holding the same SQLite write lock as the create/resize operation.
  return db.transaction(
    () => {
      const { id: owner, name, email } = identity
      const member = membership(db, owner)
      const owned = db
        .select()
        .from(projects)
        .where(eq(projects.owner, owner))
        .orderBy(asc(projects.createdAt))
        .all()
      let selected = projectId ? owned.find((p) => p.id === projectId) : owned[0]
      if (!selected) throw new CloudError('Проект не найден.', 404)
      const now = Date.now()
      if (command?.type === 'addProject' || command?.type === 'renameProject') {
        const title = cleanName(command.name)
        if (owned.some((p) => p.name === title && (command.type === 'addProject' || p.id !== selected!.id)))
          throw new CloudError('Проект с таким именем уже есть.')
        if (command.type === 'addProject') {
          if (owned.length >= 20) throw new CloudError('В аккаунте может быть до 20 проектов.')
          selected = { id: crypto.randomUUID(), name: title, owner, createdAt: now }
          db.insert(projects).values(selected).run()
          owned.push(selected)
        } else {
          db.update(projects).set({ name: title }).where(eq(projects.id, selected.id)).run()
          db.insert(events)
            .values({
              projectId: selected.id,
              title: 'Проект переименован',
              description: `${selected.name} → ${title}`,
              createdAt: now,
            })
            .run()
          selected.name = title
        }
      }
      const pid = selected.id
      const inProject = eq(resources.projectId, pid)
      const list = () => db.select().from(resources).where(inProject).orderBy(desc(resources.createdAt)).all()
      const rows = list()
      const record = (title: string, description: string, resourceId: string) => {
        db.insert(events).values({ projectId: pid, title, description, resourceId, createdAt: now }).run()
      }
      const unique = (value: string, except?: string) => {
        const title = cleanName(value)
        if (rows.some((r) => r.id !== except && r.name.toLowerCase() === title.toLowerCase()))
          throw new CloudError('Ресурс с таким именем уже есть в этом проекте.')
        return title
      }
      function reserve(kind: Resource['kind'], plan: number, previous?: Resource) {
        if (!kinds.includes(kind) || !Number.isInteger(plan) || !catalog[kind].plans[plan])
          throw new CloudError('Проверьте конфигурацию ресурса.')
        const next = allocated(usageFor(db, owner), capacity({ kind, plan }), previous && capacity(previous))
        const over = excess(next, member.limits)
        if (over.length)
          throw new CloudError(`Не хватает лимита: ${over.map((k) => labels[k]).join(', ')}.`, 409)
      }
      if (command?.type === 'read')
        db.update(events).set({ unread: false }).where(eq(events.projectId, pid)).run()
      else if (command?.type === 'create') {
        if (rows.length >= 100) throw new CloudError('В проекте может быть до 100 ресурсов.')
        const { kind, plan, option } = command.config
        reserve(kind, plan)
        if (!catalog[kind].options.some((o) => o === option))
          throw new CloudError('Проверьте конфигурацию ресурса.')
        const title = unique(command.config.name)
        const id = crypto.randomUUID()
        db.insert(resources)
          .values({
            id,
            projectId: pid,
            name: title,
            kind,
            plan,
            option,
            address: `${id.slice(0, 8)}.${location.id}.example`,
            createdAt: now,
            running: true,
          })
          .run()
        record('Ресурс создан', title, id)
      } else if (command && 'id' in command) {
        const r = rows.find((row) => row.id === command.id)
        if (!r) throw new CloudError('Ресурс не найден.', 404)
        const target = and(inProject, eq(resources.id, r.id))
        switch (command.type) {
          case 'delete':
            db.delete(resources).where(target).run()
            record('Ресурс удалён', r.name, r.id)
            break
          case 'rename': {
            const title = unique(command.name, r.id)
            db.update(resources).set({ name: title }).where(target).run()
            record('Ресурс переименован', `${r.name} → ${title}`, r.id)
            break
          }
          case 'changePlan':
            if (command.plan !== r.plan) {
              reserve(r.kind, command.plan, r)
              db.update(resources).set({ plan: command.plan }).where(target).run()
              record('Конфигурация изменена', `${r.name} · ${catalog[r.kind].plans[command.plan].spec}`, r.id)
            }
            break
          case 'start':
          case 'stop': {
            const running = command.type === 'start'
            if (r.running !== running) {
              db.update(resources).set({ running }).where(target).run()
              record(running ? 'Ресурс запущен' : 'Ресурс остановлен', r.name, r.id)
            }
          }
        }
      }
      return {
        profile: { name, email, owner: member.owner },
        limits: member.limits,
        usage: usageFor(db, owner),
        projects: owned.map(({ id, name }) => ({ id, name })),
        project: { id: pid, name: selected.name },
        resources: command && (command.type === 'create' || 'id' in command) ? list() : rows,
        events: db
          .select()
          .from(events)
          .where(eq(events.projectId, pid))
          .orderBy(desc(events.createdAt), desc(events.id))
          .all(),
      }
    },
    { behavior: command ? 'immediate' : 'deferred' },
  )
}
