import { integer, sqliteTable, text, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import type { Kind, Limits } from '../shared/cloud'

const id = () => text('id').primaryKey()
const timestamps = () => ({
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
export const user = sqliteTable('user', {
  id: id(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  ...timestamps(),
})
const authUserId = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' })
export const session = sqliteTable(
  'session',
  {
    id: id(),
    token: text('token').notNull().unique(),
    userId: authUserId(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    ...timestamps(),
  },
  (t) => [index('sessions_by_user').on(t.userId)],
)
export const account = sqliteTable(
  'account',
  {
    id: id(),
    userId: authUserId(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    password: text('password'),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    ...timestamps(),
  },
  (t) => [index('accounts_by_user').on(t.userId)],
)
export const verification = sqliteTable(
  'verification',
  {
    id: id(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ...timestamps(),
  },
  (t) => [index('verification_identifier').on(t.identifier)],
)

export const projects = sqliteTable(
  'projects',
  {
    id: id(),
    owner: text('owner').notNull(),
    name: text('name').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('owner_name').on(t.owner, t.name)],
)
const projectId = () =>
  text('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' })
export const resources = sqliteTable(
  'resources',
  {
    id: id(),
    projectId: projectId(),
    name: text('name').notNull(),
    kind: text('kind').$type<Kind>().notNull(),
    plan: integer('plan').notNull(),
    option: text('option').notNull(),
    address: text('address').notNull(),
    running: integer('running', { mode: 'boolean' }).notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('resource_name').on(t.projectId, t.name)],
)
export const events = sqliteTable(
  'events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: projectId(),
    resourceId: text('resource_id'),
    title: text('title').notNull(),
    description: text('description').notNull(),
    createdAt: integer('created_at').notNull(),
    unread: integer('unread', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [index('events_by_project').on(t.projectId, t.createdAt)],
)

export const members = sqliteTable('members', {
  userId: authUserId().primaryKey(),
  owner: integer('owner', { mode: 'boolean' }).notNull().default(false),
  limits: text('limits', { mode: 'json' }).$type<Limits>().notNull(),
})

export const invitations = sqliteTable('invitations', {
  id: id(),
  digest: text('digest').notNull().unique(),
  email: text('email').unique(),
  limits: text('limits', { mode: 'json' }).$type<Limits>().notNull(),
  expiresAt: integer('expires_at').notNull(),
})
