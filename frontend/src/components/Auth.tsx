import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useLoaderData, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { errorText, request, RequestError } from '@/api'
import { ThemeToggle } from './Shell'
import { Brand, PasswordInput, usePageTitle } from './UI'
import { Wave } from './Wave'

export async function recoveryOptions() {
  const options = await request<{ delivery: 'disabled' | 'local' | 'email' }>('recovery').catch(() => null)
  return options?.delivery ?? 'disabled'
}

// Centered Sign-Up Card, shared by sign-in, registration and password recovery.
function AuthLayout({ title, footer, children }: { title: string; footer?: ReactNode; children: ReactNode }) {
  usePageTitle(title)
  return (
    <main className="auth-page">
      <Wave cell={40} />
      <div className="auth-body panel mesh">
        <header className="flex items-center justify-between">
          <Brand />
          <ThemeToggle />
        </header>
        <h1>{title}</h1>
        {children}
        <footer className="auth-footer">
          {footer ?? (
            <Link to="/login" className="back">
              <ArrowLeft />
              Вернуться ко входу
            </Link>
          )}
        </footer>
      </div>
    </main>
  )
}

function EmailField({ email, onChange }: { email?: string; onChange?: (value: string) => void }) {
  return (
    <label className="field">
      Электронная почта
      <input
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={email}
        onChange={(e) => onChange?.(e.target.value)}
        maxLength={254}
        placeholder="you@example.com"
      />
    </label>
  )
}

export function Register() {
  const token = useLocation().hash.slice(1)
  if (!/^[\w-]{43}$/.test(token))
    return <EnterInvitation message={token ? 'Проверьте ссылку или код приглашения.' : ''} />
  return <CheckInvitation key={token} token={token} />
}

function CheckInvitation({ token }: { token: string }) {
  const [grant, setGrant] = useState<{ owner: boolean }>()
  const [error, setError] = useState('')
  useEffect(() => {
    request<{ owner: boolean }>('invitation', { token })
      .then(setGrant)
      .catch((e) => setError(errorText(e)))
  }, [token])
  if (error) return <EnterInvitation message={error} />
  if (!grant)
    return (
      <main className="center-screen" role="status">
        Проверяем приглашение…
      </main>
    )
  return <Auth token={token} owner={grant.owner} />
}

export function Auth({ token, owner }: { token?: string; owner?: boolean }) {
  const recovery = useLoaderData<typeof recoveryOptions>()
  const register = !!token
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = register ? 'Создать аккаунт' : 'Вход в аккаунт'
  return (
    <AuthLayout
      title={title}
      footer={
        <p className="muted">
          {register ? 'Уже есть аккаунт?' : 'Есть приглашение?'}{' '}
          <Link className="inline-link" to={register ? '/login' : '/register'}>
            {register ? 'Войти' : 'Ввести код'}
          </Link>
        </p>
      }
    >
      <form
        className="auth-form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const form = new FormData(e.currentTarget)
          const name = String(form.get('name') ?? '').trim()
          if (register && !name) {
            setError('Введите имя.')
            return
          }
          setBusy(true)
          setError('')
          try {
            const credentials = { email: String(form.get('email')).trim(), password: form.get('password') }
            if (register) await request('register', { ...credentials, name, token })
            try {
              await request('auth/sign-in/email', {
                ...credentials,
                rememberMe: register || form.has('remember'),
              })
            } catch (e) {
              if (!register) throw e
              window.location.replace('/login')
              return
            }
            localStorage.removeItem('project')
            window.location.replace('/')
          } catch (e) {
            setError(errorText(e))
            setBusy(false)
          }
        }}
      >
        {register && (
          <>
            <p className="muted text-sm">
              {owner
                ? 'Вы создаёте аккаунт владельца. Укажите свою почту для входа в панель.'
                : 'Укажите почту, для которой создано приглашение.'}
            </p>
            <label className="field">
              Имя
              <input name="name" required maxLength={60} placeholder="Ваше имя" autoComplete="name" />
            </label>
          </>
        )}
        <EmailField onChange={setEmail} />
        <PasswordInput
          label="Пароль"
          name="password"
          placeholder={register ? 'Минимум 8 символов' : 'Введите пароль'}
          autoComplete={register ? 'new-password' : 'current-password'}
        />
        {!register && (
          <div className="auth-options">
            <label className="check">
              <input name="remember" type="checkbox" defaultChecked />
              Запомнить меня
            </label>
            {recovery !== 'disabled' && (
              <Link className="inline-link" to="/forgot-password" state={{ email }}>
                Забыли пароль?
              </Link>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Подождите…' : register ? 'Создать аккаунт' : 'Войти'}
        </button>
      </form>
    </AuthLayout>
  )
}

function EnterInvitation({ message }: { message: string }) {
  const navigate = useNavigate()
  const [error, setError] = useState(message)
  return (
    <AuthLayout title="Приглашение">
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault()
          const input = String(new FormData(event.currentTarget).get('code')).trim()
          const code = input.slice(input.lastIndexOf('#') + 1)
          if (!/^[\w-]{43}$/.test(code)) {
            setError('Проверьте ссылку или код приглашения.')
            return
          }
          if (location.hash === `#${code}`) location.reload()
          else navigate(`/register#${code}`, { replace: true })
        }}
      >
        <p className="muted">Попросите владельца LuL Host прислать личную ссылку. Она действует семь дней.</p>
        <label className="field">
          Ссылка или код приглашения
          <input name="code" required autoComplete="off" spellCheck={false} onChange={() => setError('')} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary">Продолжить</button>
      </form>
    </AuthLayout>
  )
}

// Request and confirmation states from cnippet.dev's Forgot Password Form.
export function ForgotPassword() {
  const delivery = useLoaderData<typeof recoveryOptions>()
  const { state } = useLocation()
  const [sent, setSent] = useState(false)
  const [email, setEmail] = useState<string>(state?.email ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (delivery === 'disabled') return <Navigate to="/login" replace />
  return (
    <AuthLayout title={sent ? 'Проверьте почту' : 'Сброс пароля'}>
      {sent ? (
        <div className="auth-form">
          <p role="status">
            {delivery === 'local' ? (
              <>
                Если аккаунт существует, письмо со ссылкой сохранено на сервере в <code>data/mail/</code>.
              </>
            ) : (
              <>
                Если аккаунт существует, ссылка для сброса пароля придёт на <strong>{email}</strong>.
              </>
            )}
          </p>
          <button className="btn outline" onClick={() => setSent(false)}>
            Изменить адрес
          </button>
        </div>
      ) : (
        <form
          className="auth-form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const address = String(new FormData(e.currentTarget).get('email')).trim()
            setBusy(true)
            setError('')
            try {
              await request('auth/request-password-reset', { email: address })
              setEmail(address)
              setSent(true)
            } catch (e) {
              setError(errorText(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          <EmailField email={email} />
          {error && <p role="alert">{error}</p>}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Отправляем…' : 'Отправить ссылку'}
          </button>
        </form>
      )}
    </AuthLayout>
  )
}

// Separate reveal controls for both fields, based on New Password Form.
export function ResetPassword() {
  const token = useLocation().hash.slice(1)
  const navigate = useNavigate()
  const [expired, setExpired] = useState(!token)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <AuthLayout title="Новый пароль">
      {expired ? (
        <div className="auth-form">
          <p role="alert">Ссылка недействительна или уже использована.</p>
          <Link to="/forgot-password" className="btn primary" replace>
            Запросить новую ссылку
          </Link>
        </div>
      ) : (
        <form
          className="auth-form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const form = new FormData(e.currentTarget)
            const password = form.get('password')
            if (password !== form.get('confirm')) {
              setError('Пароли не совпадают.')
              return
            }
            setBusy(true)
            setError('')
            try {
              await request('auth/reset-password', { token, newPassword: password })
              localStorage.removeItem('project')
              toast.success('Пароль изменён')
              navigate('/login', { replace: true })
            } catch (e) {
              if (e instanceof RequestError && e.code === 'INVALID_TOKEN') setExpired(true)
              else setError(errorText(e))
              setBusy(false)
            }
          }}
        >
          <PasswordInput
            label="Новый пароль"
            name="password"
            placeholder="Минимум 8 символов"
            autoComplete="new-password"
          />
          <PasswordInput label="Повторите пароль" name="confirm" autoComplete="new-password" />
          {error && <p role="alert">{error}</p>}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Сохраняем…' : 'Сохранить пароль'}
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
