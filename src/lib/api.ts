export class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    `/api/${path}`,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  ).catch(() => {
    throw new Error('Нет связи с сервером. Проверьте подключение.')
  })
  const data = await res.json().catch(() => null)
  if (res.status === 401 && path !== 'auth/sign-in/email') location.replace('/login')
  if (!res.ok || !data) throw new RequestError(res.status, data?.message || 'Не удалось выполнить запрос.')
  return data
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Произошла ошибка.'
}
export async function logout() {
  await request('auth/sign-out', {})
  localStorage.removeItem('project')
  location.replace('/login')
}
