import { test, expect } from 'bun:test'
import { allocated, excess } from '../../src/lib/limits'

test('resize replaces the previous reservation, including fractional RAM', () => {
  const usage = { cpu: 2, ram: 1, disk: 50, count: 2 }
  const result = allocated(
    usage,
    { cpu: 2, ram: 2, disk: 0, count: 1 },
    { cpu: 1, ram: 0.5, disk: 0, count: 1 },
  )
  expect(result).toEqual({ cpu: 3, ram: 2.5, disk: 50, count: 2 })
  expect(excess(result, usage)).toBe('Процессор, Память')
})
