import { mkdirSync, writeFileSync } from 'node:fs'
import { bootstrap, CloudError } from './access'
import { connect } from './db'

const db = connect(Bun.env.DATABASE_PATH || './data/cloud.sqlite')
const address = new URL('/register', Bun.env.APP_URL || 'http://localhost:5173')
try {
  const { token, expiresAt } = bootstrap(db)
  address.hash = token
  mkdirSync('data', { recursive: true, mode: 0o700 })
  writeFileSync('data/owner-link.txt', `${address.href}\n`, { mode: 0o600 })
  console.log(
    `Личная ссылка владельца записана в data/owner-link.txt. Действует до ${new Date(expiresAt).toLocaleString('ru-RU')}.`,
  )
} catch (error) {
  if (!(error instanceof CloudError)) throw error
  console.error(error.message)
  process.exitCode = 1
} finally {
  db.$client.close()
}
