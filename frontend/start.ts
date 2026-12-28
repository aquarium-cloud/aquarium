import { address, apiRoutes } from './web'

const index = Bun.file('dist/index.html')
if (!(await index.exists())) throw new Error('Missing dist/index.html. Run bun run build first.')
const assets = new Set(new Bun.Glob('assets/*').scanSync('dist'))
const headers = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' }

const server = Bun.serve({
  ...address,
  development: false,
  routes: {
    ...apiRoutes(),
    '/assets/*': (request) => {
      const path = new URL(request.url).pathname.slice(1)
      if (!assets.has(path)) return new Response(null, { status: 404 })
      return new Response(Bun.file(`dist/${path}`), {
        headers: { ...headers, 'Cache-Control': 'public, max-age=31536000, immutable' },
      })
    },
    '/*': (request) => {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 })
      return new Response(index, { headers: { ...headers, 'Cache-Control': 'no-cache' } })
    },
  },
})
console.log(`LuL Host: ${server.url}`)
