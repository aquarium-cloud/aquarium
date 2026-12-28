import index from './index.html'
import { address, apiRoutes } from './web'

const server = Bun.serve({
  ...address,
  development: { hmr: true },
  routes: { ...apiRoutes(), '/*': index },
})
console.log(`LuL Host: ${server.url}`)
