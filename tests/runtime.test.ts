import { expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { catalog } from '../shared/cloud'
import { connect } from '../src/db'

test('Чистая база с приглашениями и лимитами, без биллинга и выбора региона', () => {
  const db = connect(':memory:').$client
  const columns = (name: string) => db.query('select name from pragma_table_info(?)').values(name).flat()
  expect(columns('members')).toContain('limits')
  expect(columns('invitations')).toContain('digest')
  expect(columns('projects')).not.toContain('balance')
  for (const column of ['paid_until', 'region', 'next_plan'])
    expect(columns('resources')).not.toContain(column)
  for (const column of ['amount', 'payment_key']) expect(columns('events')).not.toContain(column)
  expect(db.query('pragma foreign_keys').values()).toEqual([[1]])
  expect(db.query('pragma foreign_key_check').all()).toEqual([])
  db.close()
})

test('Миграция меняет только старую среду приложений и сохраняет оплаченный период', async () => {
  using db = new Database(':memory:')
  for (const name of ['0000_initial', '0001_plan_change']) {
    db.exec(await Bun.file(`drizzle/${name}.sql`).text())
  }
  db.run("INSERT INTO projects (id, owner, name, created_at) VALUES ('p', 'user:1', 'Test', 1)")
  const add = db.prepare(`INSERT INTO resources
    (id, name, project_id, kind, region, plan, option, address, running, created_at, paid_until)
    VALUES (?, ?, 'p', ?, 'msk', 0, ?, 'test.example', 1, 1, 12345)`)
  add.run('a', 'first', 'app', 'Node.js 24')
  add.run('b', 'second', 'app', 'Docker')
  add.run('c', 'third', 'server', 'Ubuntu 24.04')
  db.exec(await Bun.file('drizzle/0002_bun_runtime.sql').text())
  expect(db.query('SELECT id, option, paid_until FROM resources ORDER BY id').values()).toEqual([
    ['a', 'Bun 1.4', 12345],
    ['b', 'Docker', 12345],
    ['c', 'Ubuntu 24.04', 12345],
  ])
  expect(catalog.app.options[0]).toBe('Bun 1.4')
})
