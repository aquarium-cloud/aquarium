import { expect, test } from 'bun:test'
import { apiRoutes } from '../../web'
import { CLIENT_IP_HEADER } from '../../shared/brand'

test('Для API разрешён только адрес HTTP(S) без пути и учётных данных', () => {
  for (const value of ['file:///tmp', 'http://user:pass@localhost', 'https://example.com/api']) {
    expect(() => apiRoutes(value)).toThrow('API_URL')
  }
})

test('Прокси сохраняет метод, параметры, Origin и cookie и подставляет адрес соединения', async () => {
  using api = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(request) {
      const { pathname, search } = new URL(request.url)
      const headers = new Headers()
      headers.append('Set-Cookie', 'demo=test; HttpOnly')
      headers.append('Set-Cookie', 'session=test; HttpOnly')
      return Response.json(
        {
          method: request.method,
          path: pathname + search,
          body: await request.json(),
          origin: request.headers.get('origin'),
          cookie: request.headers.get('cookie'),
          ip: request.headers.get(CLIENT_IP_HEADER),
          forwarded: request.headers.get('x-forwarded-for'),
        },
        { headers },
      )
    },
  })
  using web = Bun.serve({ hostname: '127.0.0.1', port: 0, routes: apiRoutes(api.url.origin) })
  const path = '/api/demo?name=a%26b'
  const response = await fetch(web.url.origin + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: web.url.origin,
      cookie: 'demo=example',
      [CLIENT_IP_HEADER]: '192.0.2.1',
      'x-forwarded-for': '192.0.2.2',
    },
    body: JSON.stringify({ test: true }),
  })
  expect(response.headers.getSetCookie()).toEqual(['demo=test; HttpOnly', 'session=test; HttpOnly'])
  expect(await response.json()).toEqual({
    method: 'POST',
    path,
    body: { test: true },
    origin: web.url.origin,
    cookie: 'demo=example',
    ip: '127.0.0.1',
    forwarded: null,
  })
})

test('Прокси возвращает перенаправление API браузеру', async () => {
  using api = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: () => Response.redirect('https://example.invalid/login', 302),
  })
  using web = Bun.serve({ hostname: '127.0.0.1', port: 0, routes: apiRoutes(api.url.origin) })
  const response = await fetch(new URL('/api/auth/redirect', web.url), { redirect: 'manual' })
  expect(response.status).toBe(302)
  expect(response.headers.get('location')).toBe('https://example.invalid/login')
})
