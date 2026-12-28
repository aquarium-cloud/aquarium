import { CLIENT_IP_HEADER } from './shared/brand'

export const address = {
  hostname: Bun.env.WEB_HOST || '127.0.0.1',
  port: Number(Bun.env.WEB_PORT || 5173),
}

export function apiRoutes(apiURL = Bun.env.API_URL || 'http://127.0.0.1:3001') {
  const api = new URL(apiURL)
  if (!['http:', 'https:'].includes(api.protocol) || api.href !== `${api.origin}/`) {
    throw new Error('API_URL must be an HTTP(S) origin without a path or credentials.')
  }
  async function proxy(request: Request, server: Bun.Server<unknown>) {
    const { pathname, search } = new URL(request.url)
    const headers = new Headers()
    // Keep browser origin and session cookies. Never forward a client-provided proxy address.
    for (const key of [
      'accept',
      'authorization',
      'content-type',
      'cookie',
      'origin',
      'referer',
      'user-agent',
    ]) {
      const value = request.headers.get(key)
      if (value) headers.set(key, value)
    }
    for (const [key, value] of request.headers) {
      if (key.startsWith('sec-fetch-')) headers.set(key, value)
    }
    const ip = server.requestIP(request)?.address
    if (ip) headers.set(CLIENT_IP_HEADER, ip)
    try {
      return await fetch(`${api.origin}${pathname}${search}`, {
        method: request.method,
        headers,
        body: request.body,
        redirect: 'manual',
        signal: request.signal,
      })
    } catch {
      return Response.json({ message: 'Нет связи с сервером.' }, { status: 502 })
    }
  }
  return { '/api': proxy, '/api/*': proxy }
}
