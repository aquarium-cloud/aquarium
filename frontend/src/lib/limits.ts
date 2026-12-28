import type { Limits } from './generated/api'
export const dimensions = ['cpu', 'ram', 'disk', 'count'] as const
export const labels = { cpu: 'Процессор', ram: 'Память', disk: 'Диск и S3', count: 'Ресурсы' }
const units = { cpu: 'vCPU', ram: 'ГБ', disk: 'ГБ', count: '' }
export const quantity = (n: number, key: keyof Limits) =>
  `${n.toLocaleString('ru-RU')}${units[key] ? '\u00a0' + units[key] : ''}`
export const date = (timestamp: number) =>
  new Date(timestamp).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export function allocated(usage: Limits, added: Limits, removed?: Limits) {
  const next = { ...usage }
  for (const key of dimensions) next[key] += added[key] - (removed?.[key] ?? 0)
  return next
}
export function excess(usage: Limits, limits: Limits) {
  return dimensions
    .filter((k) => usage[k] > limits[k])
    .map((k) => labels[k])
    .join(', ')
}
