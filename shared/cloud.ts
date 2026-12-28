// Generated from lul-host/backend. Update with bun run contract:sync.
export const DAY = 86_400_000
export const MAX_BALANCE = 1_000_000
export const MAX_TOPUP = 100_000
export const regions = {
  msk: { city: 'Москва' },
  spb: { city: 'Санкт-Петербург' },
  ams: { city: 'Амстердам' },
  fra: { city: 'Франкфурт' },
  hel: { city: 'Хельсинки' },
}

// Prices are whole test rubles per 24 hours, always resolved on the server.
export const catalog = {
  server: {
    title: 'Облачный сервер',
    plural: 'Серверы',
    example: 'web-server',
    options: ['Ubuntu 24.04', 'Debian 13', 'AlmaLinux 9'],
    plans: [
      { title: 'Start', spec: '1 vCPU · 2 ГБ RAM · 30 ГБ SSD', daily: 15 },
      { title: 'Standard', spec: '2 vCPU · 4 ГБ RAM · 60 ГБ SSD', daily: 30 },
      { title: 'Pro', spec: '4 vCPU · 8 ГБ RAM · 120 ГБ SSD', daily: 60 },
    ],
  },
  database: {
    title: 'База данных',
    plural: 'Базы данных',
    example: 'main-db',
    options: ['PostgreSQL 17', 'MySQL 8.4', 'Redis 7'],
    plans: [
      { title: 'Start', spec: '1 vCPU · 1 ГБ RAM · 10 ГБ SSD', daily: 10 },
      { title: 'Standard', spec: '2 vCPU · 2 ГБ RAM · 30 ГБ SSD', daily: 20 },
      { title: 'Pro', spec: '4 vCPU · 4 ГБ RAM · 60 ГБ SSD', daily: 40 },
    ],
  },
  storage: {
    title: 'S3-хранилище',
    plural: 'Хранилища S3',
    example: 'media-storage',
    options: ['S3'],
    plans: [
      { title: 'Start', spec: '50 ГБ · 100 ГБ трафика', daily: 5 },
      { title: 'Standard', spec: '100 ГБ · 500 ГБ трафика', daily: 10 },
      { title: 'Pro', spec: '500 ГБ · 1 ТБ трафика', daily: 35 },
    ],
  },
  app: {
    title: 'Приложение',
    plural: 'Приложения',
    example: 'frontend',
    options: ['Bun 1.4', 'Python 3.13', 'Docker'],
    plans: [
      { title: 'Start', spec: '1 vCPU · 512 МБ RAM', daily: 5 },
      { title: 'Standard', spec: '1 vCPU · 1 ГБ RAM', daily: 10 },
      { title: 'Pro', spec: '2 vCPU · 2 ГБ RAM', daily: 20 },
    ],
  },
} as const

export type Kind = keyof typeof catalog
export type Region = keyof typeof regions
export const kinds = Object.keys(catalog) as Kind[]
export const locations = Object.keys(regions) as Region[]
export type Configuration = { kind: Kind; region: Region; name: string; plan: number; option: string }
export type Resource = Configuration & {
  id: string
  createdAt: number
  paidUntil: number
  running: boolean
  address: string
  nextPlan: number | null
}
export type EventItem = {
  id: number
  createdAt: number
  title: string
  description: string
  amount: number
  resourceId: string | null
  unread: boolean
}
export type Project = { id: string; name: string }
export type Workspace = {
  profile: { name: string; email: string; demo: boolean }
  projects: Project[]
  project: Project & { balance: number }
  resources: Resource[]
  events: EventItem[]
  now: number
}
export type Command =
  | { type: 'addProject'; name: string }
  | { type: 'renameProject'; name: string }
  | { type: 'create'; config: Configuration }
  | { type: 'rename'; id: string; name: string }
  | { type: 'changePlan'; id: string; plan: number }
  | { type: 'start' | 'stop' | 'delete'; id: string }
  | { type: 'topup'; amount: number; key: string }
  | { type: 'read' }

export const tariff = (resource: Configuration) => catalog[resource.kind].plans[resource.plan]
export const nextTariff = (resource: Resource) =>
  catalog[resource.kind].plans[resource.nextPlan ?? resource.plan]
export const dailyCost = (resources: Resource[]) =>
  resources.reduce((sum, item) => sum + (item.running ? nextTariff(item).daily : 0), 0)
export const rub = (amount: number) =>
  `${new Intl.NumberFormat('ru-RU', { useGrouping: 'always' }).format(amount)}\u00a0₽`
export const date = (timestamp: number, withTime = false) =>
  new Date(timestamp).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime && { hour: '2-digit', minute: '2-digit' }),
  })
