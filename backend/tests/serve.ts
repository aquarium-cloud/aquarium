// Playwright only: start a disposable API with an owner for the test runner.
import { bootstrap, register } from '../src/access'
import { connect } from '../src/db'
import { createApp } from '../src/index'

const password = Bun.env.E2E_OWNER_PASSWORD
if (!password || Bun.env.DATABASE_PATH !== ':memory:') throw new Error('Requires an isolated test database.')
const db = connect(':memory:')
await register(db, { name: 'Владелец', email: 'owner@example.com', password, token: bootstrap(db).token })
const app = await createApp(db, false)
app.listen({ hostname: '127.0.0.1', port: Number(Bun.env.API_PORT) })
