// Generated from lul-host/backend. Update with bun run contract:sync.
export const location = { id: 'msk', city: 'Москва' }
export const DAY = 86_400_000
export const dimensions = ['cpu', 'ram', 'disk', 'count'] as const
export type Dimension = (typeof dimensions)[number]
export type Limits = Record<Dimension, number>
export const labels = { cpu: 'Процессор', ram: 'Память', disk: 'Диск и S3', count: 'Ресурсы' }
export const units = { cpu: 'vCPU', ram: 'ГБ', disk: 'ГБ', count: '' }
export const defaults: Limits = { cpu: 4, ram: 8, disk: 100, count: 6 }
export const maximum: Limits = { cpu: 8192, ram: 16384, disk: 1_000_000, count: 2000 }

function size(title: string, cpu: number, ram: number, disk: number) {
  const memory = ram === 0.5 ? '512 МБ' : `${ram} ГБ`
  const spec = [cpu && `${cpu} vCPU`, ram && `${memory} RAM`, disk && `${disk} ГБ ${cpu ? 'SSD' : 'S3'}`]
    .filter(Boolean)
    .join(' · ')
  return { title, spec, cpu, ram, disk, count: 1 }
}

export const catalog = {
  server: {
    title: 'Облачный сервер',
    plural: 'Серверы',
    example: 'web-server',
    options: ['Ubuntu 24.04', 'Debian 13', 'AlmaLinux 9'],
    plans: [size('S', 1, 2, 30), size('M', 2, 4, 60), size('L', 4, 8, 120)],
  },
  database: {
    title: 'База данных',
    plural: 'Базы данных',
    example: 'main-db',
    options: ['PostgreSQL 17', 'MySQL 8.4', 'Redis 7'],
    plans: [size('S', 1, 1, 10), size('M', 2, 2, 30), size('L', 4, 4, 60)],
  },
  storage: {
    title: 'S3-хранилище',
    plural: 'Хранилища S3',
    example: 'media-storage',
    options: ['S3'],
    plans: [size('S', 0, 0, 50), size('M', 0, 0, 100), size('L', 0, 0, 500)],
  },
  app: {
    title: 'Приложение',
    plural: 'Приложения',
    example: 'frontend',
    options: ['Bun 1.4', 'Python 3.13', 'Docker'],
    plans: [size('S', 1, 0.5, 0), size('M', 1, 1, 0), size('L', 2, 2, 0)],
  },
} as const

export type Kind = keyof typeof catalog
export const kinds = Object.keys(catalog) as Kind[]
export type Configuration = { kind: Kind; name: string; plan: number; option: string }
export type Resource = Configuration & { id: string; createdAt: number; running: boolean; address: string }
export type EventItem = {
  id: number
  createdAt: number
  title: string
  description: string
  resourceId: string | null
  unread: boolean
}
export type Project = { id: string; name: string }
export type Profile = { name: string; email: string; owner: boolean }
export type Allocation = { usage: Limits; limits: Limits }
export type Workspace = Allocation & {
  profile: Profile
  projects: Project[]
  project: Project
  resources: Resource[]
  events: EventItem[]
}
export type Member = Profile & Allocation & { id: string }
export type Invitation = { id: string; email: string; expiresAt: number; limits: Limits }
export type Directory = { members: Member[]; invitations: Invitation[] }
export type Command =
  | { type: 'addProject' | 'renameProject'; name: string }
  | { type: 'create'; config: Configuration }
  | { type: 'rename'; id: string; name: string }
  | { type: 'changePlan'; id: string; plan: number }
  | { type: 'start' | 'stop' | 'delete'; id: string }
  | { type: 'read' }

export const capacity = (r: Pick<Configuration, 'kind' | 'plan'>) => catalog[r.kind].plans[r.plan]
export const blank = (): Limits => ({ cpu: 0, ram: 0, disk: 0, count: 0 })
export function allocated(usage: Limits, added: Limits, removed: Limits = blank()) {
  const next = blank()
  for (const key of dimensions) next[key] = usage[key] + added[key] - removed[key]
  return next
}
export const excess = (usage: Limits, limits: Limits) => dimensions.filter((d) => usage[d] > limits[d])
export const quantity = (n: number, key: Dimension) =>
  `${n.toLocaleString('ru-RU')}${units[key] ? '\u00a0' + units[key] : ''}`
export const date = (timestamp: number, withTime = false) =>
  new Date(timestamp).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime && { hour: '2-digit', minute: '2-digit' }),
  })
