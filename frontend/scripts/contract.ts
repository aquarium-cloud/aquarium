import { backendDir } from './backend'

const write = Bun.argv.includes('--write')
for (const name of ['brand.ts', 'cloud.ts']) {
  const source = Bun.file(`${backendDir}/shared/${name}`)
  if (!(await source.exists()))
    throw new Error(`Missing ${source.name}. Set BACKEND_DIR to the API checkout.`)
  const expected = `// Generated from lul-host/backend. Update with bun run contract:sync.\n${await source.text()}`
  const target = Bun.file(`shared/${name}`)
  if (write) await Bun.write(target, expected)
  else if (!(await target.exists()) || (await target.text()) !== expected) {
    throw new Error(`${target.name} is stale. Run bun run contract:sync and review the diff.`)
  }
}
