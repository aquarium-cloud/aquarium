import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Command, Workspace } from '../shared/cloud'

const authErrors: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Неверная почта или пароль.',
  INVALID_PASSWORD: 'Текущий пароль неверный.',
  INVALID_TOKEN: 'Ссылка недействительна или уже использована.',
  RESET_PASSWORD_DISABLED: 'Восстановление пароля недоступно.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Аккаунт с этой почтой уже есть. Войдите в него.',
  USER_ALREADY_EXISTS: 'Аккаунт с этой почтой уже есть. Войдите в него.',
  INVALID_EMAIL: 'Проверьте адрес электронной почты.',
  PASSWORD_TOO_SHORT: 'Нужно минимум 8 символов.',
  PASSWORD_TOO_LONG: 'Пароль не должен быть длиннее 128 символов.',
}

export class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

export async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    '/api/' + path,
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
  if (!res.ok || !data) {
    const message =
      res.status === 429
        ? 'Слишком много попыток. Попробуйте через минуту.'
        : path.startsWith('auth/')
          ? authErrors[data?.code]
          : data?.message
    throw new RequestError(
      res.status,
      message || 'Не удалось выполнить запрос. Попробуйте ещё раз.',
      data?.code,
    )
  }
  return data
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Произошла ошибка. Попробуйте ещё раз.'
}

export async function logout() {
  try {
    await request('auth/sign-out', {})
    localStorage.removeItem('project')
    window.location.replace('/login')
  } catch (error) {
    toast.error(errorText(error))
  }
}

type CloudContext = Workspace & {
  perform: (command: Command) => Promise<Workspace>
  selectProject: (id: string) => Promise<void>
  refresh: () => Promise<void>
}
const Context = createContext<CloudContext | null>(null)
export function useCloud() {
  const context = useContext(Context)
  if (!context) throw new Error('Missing workspace')
  return context
}

export function CloudProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace>()
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const version = useRef(0)

  const update = useCallback(
    async (promise: Promise<Workspace>) => {
      const ticket = ++version.current
      try {
        const next = await promise
        if (ticket === version.current) {
          localStorage.setItem('project', next.project.id)
          setWorkspace(next)
        }
        return next
      } catch (e) {
        if (e instanceof RequestError && e.status === 401) navigate('/login', { replace: true })
        throw e
      }
    },
    [navigate],
  )

  useEffect(() => {
    const id = localStorage.getItem('project')
    async function init() {
      if (!id && location.pathname === '/') return request<Workspace>('demo', {})
      try {
        return await request<Workspace>('workspace' + (id ? `?project=${encodeURIComponent(id)}` : ''))
      } catch (e) {
        if (e instanceof RequestError && e.status === 404 && id) return request<Workspace>('workspace')
        throw e
      }
    }
    update(init()).catch((e) => setError(errorText(e)))
  }, [update])

  const projectId = workspace?.project.id
  const refresh = useCallback(async () => {
    if (projectId) await update(request<Workspace>(`workspace?project=${projectId}`))
  }, [projectId, update])

  useEffect(() => {
    if (!projectId) return
    // Reconcile overdue charges when this tab is visible.
    const sync = () => {
      if (document.visibilityState === 'visible') refresh().catch((e) => toast.error(errorText(e)))
    }
    const timer = setInterval(sync, 60_000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [projectId, refresh])

  if (error)
    return (
      <div className="center-screen">
        <p role="alert">{error}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Повторить
        </button>
      </div>
    )
  if (!workspace)
    return (
      <div className="center-screen" role="status">
        <span className="loader" />
        Загружаем проект…
      </div>
    )
  async function selectProject(id: string) {
    try {
      await update(request<Workspace>(`workspace?project=${id}`))
      navigate('/')
    } catch (e) {
      toast.error(errorText(e))
    }
  }
  const perform = (command: Command) => update(request<Workspace>(`projects/${projectId}`, command))
  return (
    <Context.Provider value={{ ...workspace, perform, refresh, selectProject }}>{children}</Context.Provider>
  )
}
