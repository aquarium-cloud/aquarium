import { hashPassword } from 'better-auth/crypto'
import { and, eq, gt, isNotNull, isNull, lte } from 'drizzle-orm'
import {
  allocated,
  blank,
  capacity,
  DAY,
  dimensions,
  excess,
  labels,
  maximum,
  type Directory,
  type Limits,
} from '../shared/cloud'
import { account, invitations, members, projects, resources, user } from './schema'
import type { Db } from './db'

export class CloudError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

export function membership(db: Db, id: string) {
  const member = db.select().from(members).where(eq(members.userId, id)).get()
  if (!member) throw new CloudError('Нет доступа к хостингу.', 403)
  return member
}

function requireOwner(db: Db, id: string) {
  if (!membership(db, id).owner) throw new CloudError('Доступно только владельцу.', 403)
}

export function usageFor(db: Db, id: string) {
  const rows = db
    .select({ kind: resources.kind, plan: resources.plan })
    .from(resources)
    .innerJoin(projects, eq(projects.id, resources.projectId))
    .where(eq(projects.owner, id))
    .all()
  return rows.reduce((usage, r) => allocated(usage, capacity(r)), blank())
}

function validate(limits: Limits) {
  for (const key of dimensions) {
    const n = limits[key]
    if (typeof n !== 'number' || n < 0 || n > maximum[key] || !Number.isInteger(key === 'ram' ? n * 2 : n))
      throw new CloudError(`Проверьте лимит: ${labels[key]}.`)
  }
  return { cpu: limits.cpu, ram: limits.ram, disk: limits.disk, count: limits.count }
}

export function directory(db: Db, actor: string): Directory {
  requireOwner(db, actor)
  const rows = db
    .select({ id: user.id, name: user.name, email: user.email, owner: members.owner, limits: members.limits })
    .from(members)
    .innerJoin(user, eq(user.id, members.userId))
    .orderBy(user.createdAt)
    .all()
  const pending = db
    .select()
    .from(invitations)
    .where(and(isNotNull(invitations.email), gt(invitations.expiresAt, Date.now())))
    .all()
  return {
    members: rows.map((row) => ({ ...row, usage: usageFor(db, row.id) })),
    invitations: pending.map(({ id, email, limits, expiresAt }) => ({
      id,
      email: email!,
      limits,
      expiresAt,
    })),
  }
}

export function setLimits(db: Db, actor: string, id: string, limits: Limits) {
  db.transaction(
    () => {
      requireOwner(db, actor)
      membership(db, id)
      const next = validate(limits)
      const over = excess(usageFor(db, id), next)
      if (over.length)
        throw new CloudError(`Уже занято больше: ${over.map((k) => labels[k]).join(', ')}.`, 409)
      db.update(members).set({ limits: next }).where(eq(members.userId, id)).run()
    },
    { behavior: 'immediate' },
  )
}

// Only the local bootstrap command can issue a link without a bound address.
function issue(db: Db, email: string | null, limits: Limits) {
  const token = crypto
    .getRandomValues(new Uint8Array(32))
    .toBase64({ alphabet: 'base64url', omitPadding: true })
  const expiresAt = Date.now() + 7 * DAY
  db.insert(invitations)
    .values({
      id: crypto.randomUUID(),
      email,
      limits: validate(limits),
      expiresAt,
      digest: Bun.SHA256.hash(token, 'hex'),
    })
    .run()
  return { token, expiresAt }
}

export function bootstrap(db: Db) {
  return db.transaction(
    () => {
      if (db.select().from(members).where(eq(members.owner, true)).get())
        throw new CloudError('У этого хостинга уже есть владелец.')
      db.delete(invitations).where(isNull(invitations.email)).run()
      return issue(db, null, { cpu: 16, ram: 32, disk: 1000, count: 32 })
    },
    { behavior: 'immediate' },
  )
}

export function invite(db: Db, actor: string, address: string, limits: Limits) {
  return db.transaction(
    () => {
      requireOwner(db, actor)
      const email = address.trim().toLowerCase()
      if (!email) throw new CloudError('Укажите почту.')
      if (db.select().from(user).where(eq(user.email, email)).get())
        throw new CloudError('Этот пользователь уже зарегистрирован.', 409)
      db.delete(invitations).where(lte(invitations.expiresAt, Date.now())).run()
      if (db.select().from(invitations).where(eq(invitations.email, email)).get())
        throw new CloudError(
          'Для этой почты уже есть приглашение. Чтобы создать новое, отзовите предыдущее.',
          409,
        )
      return issue(db, email, limits)
    },
    { behavior: 'immediate' },
  )
}

export function revoke(db: Db, actor: string, id: string) {
  requireOwner(db, actor)
  const result = db
    .delete(invitations)
    .where(and(eq(invitations.id, id), isNotNull(invitations.email)))
    .returning({ id: invitations.id })
    .get()
  if (!result) throw new CloudError('Приглашение уже недоступно.', 404)
}

function findInvitation(db: Db, token: string) {
  const digest = Bun.SHA256.hash(token, 'hex')
  const row = db
    .select()
    .from(invitations)
    .where(and(eq(invitations.digest, digest), gt(invitations.expiresAt, Date.now())))
    .get()
  if (!row) throw new CloudError('Ссылка не действует. Попросите владельца прислать новую.', 403)
  return row
}

export function checkInvitation(db: Db, token: string) {
  // A link preview never reveals the recipient or consumes the invitation.
  return { owner: findInvitation(db, token).email === null }
}

export async function register(
  db: Db,
  input: { email: string; name: string; password: string; token: string },
) {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  if (!name || !email || input.password.length < 8 || input.password.length > 128)
    throw new CloudError('Проверьте имя, почту и пароль.')
  const valid = () => {
    const row = findInvitation(db, input.token)
    if (row.email !== null && row.email !== email)
      throw new CloudError('Проверьте почту. Приглашение оформлено для другого адреса.', 403)
    return row
  }
  valid()
  const password = await hashPassword(input.password)
  // Hash outside the write transaction, then recheck expiry, use and revocation under the lock.
  return db.transaction(
    () => {
      const grant = valid()
      const owner = grant.email === null
      if (owner && db.select().from(members).where(eq(members.owner, true)).get())
        throw new CloudError('У этого хостинга уже есть владелец.', 409)
      if (db.select().from(user).where(eq(user.email, email)).get())
        throw new CloudError('Аккаунт уже существует. Войдите в него.', 409)
      const id = crypto.randomUUID()
      const now = new Date()
      db.insert(user).values({ id, email, name, createdAt: now, updatedAt: now }).run()
      db.insert(account)
        .values({
          id: crypto.randomUUID(),
          userId: id,
          accountId: id,
          providerId: 'credential',
          password,
          createdAt: now,
          updatedAt: now,
        })
        .run()
      db.insert(members).values({ userId: id, owner, limits: grant.limits }).run()
      db.insert(projects)
        .values({ id: crypto.randomUUID(), owner: id, name: 'Мой проект', createdAt: now.getTime() })
        .run()
      db.delete(invitations).where(eq(invitations.id, grant.id)).run()
      return { id }
    },
    { behavior: 'immediate' },
  )
}
